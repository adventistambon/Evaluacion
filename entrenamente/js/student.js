/**
 * student.js — Panel del estudiante: bienvenida con su medalla,
 * lista de evaluaciones de práctica disponibles para su curso y
 * trimestre actual, y su historial de progreso.
 */

const ESTUDIANTE = (() => {
  let datos = null;

  const SECCIONES = [
    { id: 'inicio', icono: 'fa-house', texto: 'Inicio' },
    { id: 'evaluaciones', icono: 'fa-dumbbell', texto: 'Entrenar' },
    { id: 'progreso', icono: 'fa-chart-line', texto: 'Mi progreso' }
  ];

  async function iniciar(estudiante) {
    datos = estudiante;
    renderSidebar();
    const cfg = await API.llamar('obtenerConfiguracion');
    document.getElementById('config-academia-nombre-sidebar').textContent = cfg.nombreAcademia;
    APP.irASeccion('inicio');
  }

  function renderSidebar() {
    document.getElementById('sidebar-nav').innerHTML = SECCIONES.map(s => `
      <button data-seccion="${s.id}"><i class="fa-solid ${s.icono}"></i> ${s.texto}</button>`).join('');
    document.querySelectorAll('.sidebar-nav button').forEach(b => b.addEventListener('click', () => APP.irASeccion(b.dataset.seccion)));
  }

  function renderSeccion(nombre, payload) {
    const cont = document.getElementById('contenido');
    if (nombre === 'inicio') return renderInicio(cont);
    if (nombre === 'evaluaciones') return renderEvaluaciones(cont);
    if (nombre === 'practicar') return renderPracticar(cont, payload);
    if (nombre === 'progreso') return renderProgreso(cont);
  }

  function iniciales(nombreCompleto) {
    const partes = String(nombreCompleto || '?').trim().split(' ');
    return ((partes[0] || '?')[0] + (partes[1] ? partes[1][0] : '')).toUpperCase();
  }

  // Vuelve a pedir al backend la fila del estudiante (incluye sus notas)
  // y actualiza tanto la copia en memoria (`datos`) como la sesión
  // guardada, para que las pantallas siempre muestren la info más reciente.
  async function refrescarDatos() {
    try {
      const actualizado = await API.llamar('loginEstudiante', { codigo: datos['Código'] }, { sinCache: true });
      datos = actualizado;
      AUTH.guardarSesion({ rol: 'estudiante', datos });
    } catch (err) {
      // Si falla el refresco, seguimos mostrando los últimos datos conocidos.
    }
  }

  function notasDelEstudiante() {
    const notas = [];
    for (let i = 1; i <= 10; i++) {
      const v = datos['Evaluación' + i];
      if (v !== '' && v !== undefined && v !== null) notas.push({ numero: i, nota: Number(v) });
    }
    return notas;
  }

  // ---------------- INICIO ----------------
  async function renderInicio(cont) {
    UI.mostrarCargando(cont);
    await refrescarDatos();
    const evaluaciones = await API.llamar('listarEvaluaciones', { curso: datos['Curso'], trimestre: datos['Trimestre'] });
    const notas = notasDelEstudiante();
    const promedio = datos['Promedio'] || 0;
    const completadas = notas.length;
    const pendientes = Math.max(evaluaciones.filter(e => e['Activo']).length - completadas, 0);

    cont.innerHTML = `
      <div class="seccion">
        <div class="bienvenida-estudiante">
          ${MASCOTA.render(MASCOTA.estadoSegunNota(promedio), 84)}
          <div>
            <h2>¡Hola, ${datos['Nombre y Apellido'].split(' ')[2]} ${datos['Nombre y Apellido'].split(' ')[3]}! </h2>
            <p class="text-muted" style="font-weight:700;">${datos['Curso']} · Trimestre ${datos['Trimestre']}</p>
          </div>
        </div>

        <div class="rejilla-resumen">
          <div class="card tarjeta-resumen">
            <div class="icono"><i class="fa-solid fa-star"></i></div>
            <div><div class="valor">${promedio || '—'}<span style="font-size:0.9rem;color:var(--muted);"> /${LOGROS.NOTA_MAXIMA}</span></div><div class="etiqueta">Tu promedio</div></div>
          </div>
          <div class="card tarjeta-resumen">
            <div class="icono"><i class="fa-solid fa-check-double"></i></div>
            <div><div class="valor">${completadas}/10</div><div class="etiqueta">Evaluaciones hechas</div></div>
          </div>
          <div class="card tarjeta-resumen">
            <div class="icono"><i class="fa-solid fa-hourglass-half"></i></div>
            <div><div class="valor">${pendientes}</div><div class="etiqueta">Por completar</div></div>
          </div>
        </div>

        <div class="card">
          <div id="barra-progreso-general"></div>
          <button class="btn btn-primario" id="btn-ir-practicar" style="margin-top:1.25rem;">
            <i class="fa-solid fa-dumbbell"></i> ¡Vamos a entrenar!
          </button>
        </div>
      </div>`;

    LOGROS.renderBarra(document.getElementById('barra-progreso-general'), (completadas / 10) * 100, 'Evaluaciones completadas este trimestre');
    document.getElementById('btn-ir-practicar').addEventListener('click', () => APP.irASeccion('evaluaciones'));
  }

  // ---------------- EVALUACIONES DISPONIBLES ----------------
  async function renderEvaluaciones(cont) {
    UI.mostrarCargando(cont);
    await refrescarDatos();
    const evaluaciones = await API.llamar('listarEvaluaciones', { curso: datos['Curso'], trimestre: datos['Trimestre'] }, { sinCache: true });
    const notas = notasDelEstudiante();
    const notaPorNumero = Object.fromEntries(notas.map(n => [n.numero, n.nota]));

    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header"><h2>Cada punto impulsa tu crecimiento 🏆</h2></div>
        <div class="rejilla-evaluaciones">
          ${evaluaciones.filter(e => e['Activo']).map(e => `
            <div class="card tarjeta-evaluacion" data-id="${e['ID Evaluación']}">
              ${LOGROS.renderMedalla(notaPorNumero[e['Número']], 'sm')}
              <h3>${e['Título'] || 'Evaluación ' + e['Número']}</h3>
              <p>${notaPorNumero[e['Número']] !== undefined ? 'Nota: ' + notaPorNumero[e['Número']] + '/' + LOGROS.NOTA_MAXIMA : '¡Aún no la practicas!'}</p>
            </div>`).join('') || `<p class="text-muted">Tu profesor(a) todavía no publicó evaluaciones para este trimestre.</p>`}
        </div>
      </div>`;
    cont.querySelectorAll('.tarjeta-evaluacion').forEach(el => el.addEventListener('click', () => APP.irASeccion('practicar', el.dataset.id)));
  }

  function renderPracticar(cont, idEvaluacion) {
    cont.innerHTML = `<div class="seccion" id="contenedor-quiz"></div>`;
    QUIZ.iniciar(idEvaluacion, datos['Código'], document.getElementById('contenedor-quiz'));
  }

  // ---------------- MI PROGRESO ----------------
  async function renderProgreso(cont) {
    UI.mostrarCargando(cont);
    await refrescarDatos();
    const notas = notasDelEstudiante();
    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header"><h2>Mi progreso</h2></div>
        <div class="card" style="margin-bottom:1.25rem;">
          <div class="flex items-center gap-3">
            <div id="anillo-general"></div>
            <div><h3 style="font-size:1.1rem;">Promedio actual</h3><p class="text-muted" style="font-weight:700;">${datos['Promedio'] || 0} / ${LOGROS.NOTA_MAXIMA} · ${datos['Curso']} · Trimestre ${datos['Trimestre']}</p></div>
          </div>
        </div>
        <div class="tabla-wrap card" style="padding:0;">
          <table class="tabla-datos">
            <thead><tr><th>Evaluación</th><th>Nota</th><th>Medalla</th></tr></thead>
            <tbody>
              ${Array.from({ length: 10 }, (_, i) => i + 1).map(n => {
                const encontrada = notas.find(x => x.numero === n);
                return `<tr><td>Evaluación ${n}</td><td>${encontrada ? encontrada.nota : '—'}</td><td>${LOGROS.renderMedalla(encontrada ? encontrada.nota : '', 'sm')}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    LOGROS.renderAnillo(document.getElementById('anillo-general'), ((Number(datos['Promedio']) || 0) / LOGROS.NOTA_MAXIMA) * 100, 96);
  }

  return { iniciar, renderSeccion };
})();
