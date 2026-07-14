/**
 * quiz.js — Flujo de práctica inspirado en la dinámica de un juego de
 * preguntas y respuestas: una pregunta a la vez con temporizador,
 * revelado INMEDIATO de si la respuesta fue correcta (como en un
 * juego de trivia), avance automático y mascota + confeti como
 * celebración. Solo 1 intento por defecto (el docente puede
 * habilitar más desde su panel).
 */

const QUIZ = (() => {
  const SEGUNDOS_POR_PREGUNTA = 60;
  let estado = null;
  let temporizadorId = null;

  async function iniciar(idEvaluacion, codigo, contenedor) {
    SONIDO.desbloquear();
    UI.mostrarCargando(contenedor);
    try {
      const data = await API.llamar('obtenerEvaluacionParaEstudiante', { idEvaluacion, codigo }, { sinCache: true });
      estado = { evaluacion: data.evaluacion, preguntas: data.preguntas, indice: 0, respuestas: {}, codigo, respondida: false };

      if (!estado.preguntas.length) {
        contenedor.innerHTML = `<div class="card" style="text-align:center;">
          ${MASCOTA.render('feliz', 90)}
          <p style="margin-top:0.75rem;">Esta evaluación todavía no tiene preguntas. Pregúntale a tu profesor(a) 🙂</p>
          <button class="btn btn-primario" id="btn-volver-vacio" style="margin-top:1rem;">Volver</button></div>`;
        contenedor.querySelector('#btn-volver-vacio').addEventListener('click', () => APP.irASeccion('inicio'));
        return;
      }
      renderPregunta(contenedor);
    } catch (err) {
      contenedor.innerHTML = `<div class="card" style="text-align:center;">
        ${MASCOTA.render('animo', 90)}
        <p style="margin-top:0.75rem;">${err.message}</p>
        <button class="btn btn-primario" id="btn-volver-error" style="margin-top:1rem;">Volver</button></div>`;
      contenedor.querySelector('#btn-volver-error').addEventListener('click', () => APP.irASeccion('inicio'));
    }
  }

  function detenerTemporizador() {
    if (temporizadorId) { clearTimeout(temporizadorId); temporizadorId = null; }
    SONIDO.detenerCuentaRegresiva();
  }

  function renderPregunta(contenedor) {
    detenerTemporizador();
    const { preguntas, indice, respuestas, evaluacion } = estado;
    const p = preguntas[indice];
    const letras = ['A', 'B', 'C', 'D'];
    const opcionesConImagen = letras.some(l => p.opciones[l] && p.opciones[l].imagen);
    estado.respondida = false;

    contenedor.innerHTML = `
      <div class="card pregunta-evaluacion jugando" id="tarjeta-pregunta">
        <div class="temporizador-barra"><div class="temporizador-barra__relleno" id="barra-tiempo"></div></div>
        <div class="evaluacion-progreso-puntos">
          ${preguntas.map((_, i) => `<span class="${i === indice ? 'actual' : (respuestas[preguntas[i].idPregunta] !== undefined ? 'respondida' : '')}"></span>`).join('')}
        </div>
        <p class="num">Pregunta ${indice + 1} de ${preguntas.length} · ${evaluacion['Título'] || 'Práctica'}</p>
        ${p.pregunta ? `<h3>${p.pregunta}</h3>` : ''}
        ${p.imagenPregunta ? `<div class="imagen-pregunta"><img src="${p.imagenPregunta}" alt="Imagen de la pregunta"></div>` : ''}
        <div class="opciones-evaluacion ${opcionesConImagen ? '' : 'una-columna'}" id="opciones-contenedor">
          ${letras.filter(l => p.opciones[l] && (p.opciones[l].texto || p.opciones[l].imagen)).map(l => `
            <button class="opcion-evaluacion" data-letra="${l}">
              <span class="letra">${l}</span>
              ${p.opciones[l].imagen ? `<img src="${p.opciones[l].imagen}" alt="Opción ${l}">` : ''}
              ${p.opciones[l].texto ? `<span>${p.opciones[l].texto}</span>` : ''}
            </button>`).join('')}
        </div>
        <div class="evaluacion-nav" id="zona-nav" style="justify-content:center;"></div>
      </div>`;

    contenedor.querySelectorAll('.opcion-evaluacion').forEach(btn => {
      btn.addEventListener('click', () => manejarRespuesta(contenedor, btn.dataset.letra));
    });

    iniciarTemporizador(contenedor);
  }

  function iniciarTemporizador(contenedor) {
    const relleno = document.getElementById('barra-tiempo');

    // 1) Sin transición, se fija el ancho al 100%.
    relleno.style.transition = 'none';
    relleno.style.width = '100%';

    // 2) Se fuerza un reflow síncrono para que el navegador "confirme"
    //    ese 100% antes de animar (si no, a veces el navegador agrupa
    //    ambos cambios de estilo y la barra nunca se ve animarse).
    void relleno.offsetWidth;

    // 3) Recién ahora se define la transición Y el ancho final juntos
    //    (fijar solo transition-duration por separado, dejando la
    //    propiedad "transition" en "none", era el bug: nada transicionaba).
    relleno.style.transition = `width ${SEGUNDOS_POR_PREGUNTA}s linear`;
    relleno.style.width = '0%';
    relleno.style.background = 'linear-gradient(90deg, var(--lime), var(--gold), var(--pink))';

    SONIDO.iniciarCuentaRegresiva(SEGUNDOS_POR_PREGUNTA);

    temporizadorId = setTimeout(() => {
      if (!estado.respondida) {
        SONIDO.sonidoTiempoAgotado();
        manejarRespuesta(contenedor, null); // se acabó el tiempo
      }
    }, SEGUNDOS_POR_PREGUNTA * 1000);
  }

  async function manejarRespuesta(contenedor, letra) {
    if (estado.respondida) return;
    estado.respondida = true;
    detenerTemporizador();

    const p = estado.preguntas[estado.indice];
    estado.respuestas[p.idPregunta] = letra;

    const botones = contenedor.querySelectorAll('.opcion-evaluacion');
    botones.forEach(b => b.disabled = true);

    let correcta = false, respuestaCorrecta = null;
    try {
      const revision = await API.llamar('revisarRespuesta', { idPregunta: p.idPregunta, respuesta: letra });
      correcta = revision.correcta; respuestaCorrecta = revision.respuestaCorrecta;
    } catch (err) { /* si falla la revisión, seguimos sin bloquear el juego */ }

    botones.forEach(b => {
      if (b.dataset.letra === respuestaCorrecta) b.classList.add('correcta');
      else if (b.dataset.letra === letra) b.classList.add('incorrecta');
      else b.classList.add('atenuada');
    });

    if (correcta) {
      MASCOTA.confeti(document.getElementById('tarjeta-pregunta'), 14);
      SONIDO.sonidoAcierto();
    } else if (letra) {
      SONIDO.sonidoError();
    }
    UI.toast(correcta ? '¡Correcto! 🎉' : (letra ? '¡Casi! Sigue intentando 💪' : '¡Se acabó el tiempo! ⏱️'), correcta ? 'exito' : 'info');

    const zonaNav = document.getElementById('zona-nav');
    const esUltima = estado.indice === estado.preguntas.length - 1;
    zonaNav.innerHTML = `<button class="btn btn-primario" id="btn-siguiente-pregunta">
      ${esUltima ? '¡Ver mi resultado! <i class="fa-solid fa-flag-checkered"></i>' : 'Siguiente pregunta <i class="fa-solid fa-arrow-right"></i>'}
    </button>`;
    document.getElementById('btn-siguiente-pregunta').addEventListener('click', () => {
      if (esUltima) finalizar(contenedor);
      else { estado.indice++; renderPregunta(contenedor); }
    });

    // Avance automático (como en un juego); el botón también sirve por si el niño quiere leer con calma.
    setTimeout(() => {
      const boton = document.getElementById('btn-siguiente-pregunta');
      if (boton) boton.click();
    }, 1800);
  }

  async function finalizar(contenedor) {
    UI.mostrarCargando(contenedor);
    try {
      const resultado = await API.llamar('enviarEvaluacion', {
        codigo: estado.codigo,
        idEvaluacion: estado.evaluacion['ID Evaluación'],
        respuestas: estado.respuestas
      });
      const puntajeMaximo = 45;
      const estadoMascota = MASCOTA.estadoSegunNota(resultado.nota, resultado.puntajeMaximo);
      const porcentajeLogrado = (resultado.nota / resultado.puntajeMaximo) * 100;
      contenedor.innerHTML = `
        <div class="card resultado-evaluacion" id="tarjeta-resultado">
          <div class="medalla-grande medalla ${LOGROS.nivelMedalla(resultado.nota, resultado.puntajeMaximo).clase}"><span>${LOGROS.nivelMedalla(resultado.nota, resultado.puntajeMaximo).texto}</span></div>
          <div style="margin:0.5rem 0;">${MASCOTA.render(estadoMascota, 100)}</div>
          <p class="text-muted" style="font-weight:700;">${porcentajeLogrado >= 75 ? '¡Lo lograste!' : '¡Sigue practicando, vas muy bien!'}</p>
          <div class="nota-grande">${resultado.nota}<span style="font-size:1.4rem;color:var(--muted);">/${puntajeMaximo}</span></div>
          <p style="margin-top:0.5rem;font-weight:700;">${resultado.correctas} de ${resultado.total} respuestas correctas</p>
          <p class="text-muted" style="font-size:0.85rem;margin-top:0.4rem;">
            ${resultado.intentosRestantes > 0 ? `Te queda${resultado.intentosRestantes === 1 ? '' : 'n'} ${resultado.intentosRestantes} intento(s) más.` : 'Usaste tu intento. Si quieres repetir, pide a tu profesor(a) que te habilite otro.'}
          </p>
          <div class="flex gap-2" style="justify-content:center;margin-top:1.5rem;">
            <button class="btn btn-primario" id="btn-volver-dashboard">Volver al inicio</button>
          </div>
        </div>`;
      contenedor.querySelector('#btn-volver-dashboard').addEventListener('click', () => APP.irASeccion('inicio'));
      if (porcentajeLogrado >= 75) MASCOTA.confeti(document.getElementById('tarjeta-resultado'), 26);
      UI.toast('¡Tu resultado quedó guardado! 🎉', 'exito');
    } catch (err) {
      UI.toast(err.message, 'error');
      APP.irASeccion('inicio');
    }
  }

  return { iniciar };
})();
