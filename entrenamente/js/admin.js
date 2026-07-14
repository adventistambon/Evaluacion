/**
 * admin.js — Panel del docente: gestión de estudiantes (por curso),
 * evaluaciones de práctica con preguntas e imágenes (subidas desde
 * archivos locales), resultados/promedios y configuración.
 */

const ADMIN = (() => {
  const SECCIONES = [
    { id: 'inicio', icono: 'fa-house', texto: 'Inicio' },
    { id: 'estudiantes', icono: 'fa-child-reaching', texto: 'Estudiantes' },
    { id: 'evaluaciones', icono: 'fa-dumbbell', texto: 'Evaluaciones' },
    { id: 'resultados', icono: 'fa-ranking-star', texto: 'Resultados' },
    { id: 'configuracion', icono: 'fa-gear', texto: 'Configuración' }
  ];

  let cursos = []; // [{clave, nombre}]
  let cursoActivo = null; // clave, ej. 'CUARTO'
  let paginaEstudiantes = 1;

  async function iniciar() {
    renderSidebar();
    cursos = await API.llamar('listarCursos');
    cursoActivo = cursoActivo || cursos[0].clave;
    const cfg = await API.llamar('obtenerConfiguracion');
    document.getElementById('config-academia-nombre-sidebar').textContent = cfg.nombreAcademia;
    APP.irASeccion('inicio');
  }

  function renderSidebar() {
    document.getElementById('sidebar-nav').innerHTML = SECCIONES.map(s => `
      <button data-seccion="${s.id}"><i class="fa-solid ${s.icono}"></i> ${s.texto}</button>`).join('');
    document.querySelectorAll('.sidebar-nav button').forEach(b => b.addEventListener('click', () => APP.irASeccion(b.dataset.seccion)));
  }

  function renderSeccion(nombre) {
    const cont = document.getElementById('contenido');
    const acciones = {
      inicio: () => renderInicio(cont),
      estudiantes: () => renderEstudiantes(cont),
      evaluaciones: () => renderEvaluaciones(cont),
      resultados: () => renderResultados(cont),
      configuracion: () => renderConfiguracion(cont)
    };
    (acciones[nombre] || acciones.inicio)();
  }

  function selectorCursos(idSelect, seleccionado) {
    return `<select id="${idSelect}">${cursos.map(c => `<option value="${c.clave}" ${c.clave === seleccionado ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select>`;
  }

  // ================= INICIO =================
  async function renderInicio(cont) {
    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header"><h2>Panel general</h2></div>
        <div class="rejilla-resumen" id="tarjetas-resumen"></div>
        <div class="rejilla-graficos" id="rejilla-graficos"></div>
      </div>`;
    await REPORTES.renderResumen(document.getElementById('tarjetas-resumen'), document.getElementById('rejilla-graficos'));
  }

  // ================= ESTUDIANTES =================
  async function renderEstudiantes(cont, filtros = {}) {
    UI.mostrarCargando(cont);
    const params = { curso: cursoActivo, pagina: paginaEstudiantes, porPagina: 10, ...filtros };
    const resp = await API.llamar('listarEstudiantes', params, { sinCache: true });
    const totalPaginas = Math.max(1, Math.ceil(resp.total / resp.porPagina));

    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header">
          <h2>Estudiantes <span class="text-muted" style="font-size:0.9rem;">(${resp.total})</span></h2>
          <div class="flex gap-2">
            <button class="btn btn-secundario" id="btn-importar-csv"><i class="fa-solid fa-file-csv"></i> Importar CSV</button>
            <button class="btn btn-primario" id="btn-nuevo-estudiante"><i class="fa-solid fa-plus"></i> Nuevo estudiante</button>
          </div>
        </div>
        <div class="card">
          <div class="tabla-toolbar">
            ${selectorCursos('select-curso-estudiantes', cursoActivo)}
            <input type="text" id="input-busqueda" placeholder="Buscar por código o nombre..." value="${filtros.busqueda || ''}">
            <select id="select-trimestre">
              <option value="">Todos los trimestres</option>
              <option value="1" ${filtros.trimestre === '1' ? 'selected' : ''}>Trimestre 1</option>
              <option value="2" ${filtros.trimestre === '2' ? 'selected' : ''}>Trimestre 2</option>
              <option value="3" ${filtros.trimestre === '3' ? 'selected' : ''}>Trimestre 3</option>
            </select>
          </div>
          <div class="tabla-wrap">
            <table class="tabla-datos">
              <thead><tr><th>Código</th><th>Nombre</th><th>Paralelo</th><th>Trimestre</th><th>Promedio (sobre 45)</th><th></th></tr></thead>
              <tbody>
                ${resp.estudiantes.map(e => `
                  <tr>
                    <td class="codigo-mono">${e['Código']}</td>
                    <td>${e['Nombre y Apellido']}</td>
                    <td>${e['Paralelo'] || '—'}</td>
                    <td>${e['Trimestre'] || '—'}</td>
                    <td>${LOGROS.renderMedalla(e['Promedio'] === '' ? '' : Number(e['Promedio']), 'sm')} ${e['Promedio'] || '—'}${e['Promedio'] ? ' /' + LOGROS.NOTA_MAXIMA : ''}</td>
                    <td class="flex gap-1">
                      <button class="btn btn-icono btn-editar-est" data-id="${e['ID']}" title="Editar"><i class="fa-solid fa-pen"></i></button>
                      <button class="btn btn-icono btn-eliminar-est" data-id="${e['ID']}" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </td>
                  </tr>`).join('') || `<tr><td colspan="6" class="text-muted">Sin estudiantes en este curso todavía.</td></tr>`}
              </tbody>
            </table>
          </div>
          <div class="paginacion">
            <button class="btn btn-secundario" id="btn-pag-ant" ${paginaEstudiantes <= 1 ? 'disabled' : ''}>Anterior</button>
            <span>Página ${resp.pagina} de ${totalPaginas}</span>
            <button class="btn btn-secundario" id="btn-pag-sig" ${paginaEstudiantes >= totalPaginas ? 'disabled' : ''}>Siguiente</button>
          </div>
        </div>
      </div>`;

    document.getElementById('select-curso-estudiantes').addEventListener('change', (e) => {
      cursoActivo = e.target.value; paginaEstudiantes = 1; renderEstudiantes(cont);
    });
    const aplicarFiltros = () => {
      paginaEstudiantes = 1;
      renderEstudiantes(cont, { busqueda: document.getElementById('input-busqueda').value, trimestre: document.getElementById('select-trimestre').value });
    };
    document.getElementById('input-busqueda').addEventListener('keydown', e => { if (e.key === 'Enter') aplicarFiltros(); });
    document.getElementById('select-trimestre').addEventListener('change', aplicarFiltros);
    document.getElementById('btn-pag-ant').addEventListener('click', () => { paginaEstudiantes--; renderEstudiantes(cont, filtros); });
    document.getElementById('btn-pag-sig').addEventListener('click', () => { paginaEstudiantes++; renderEstudiantes(cont, filtros); });
    document.getElementById('btn-nuevo-estudiante').addEventListener('click', () => abrirFormularioEstudiante(null, cont));
    document.getElementById('btn-importar-csv').addEventListener('click', () => abrirImportarCSV(cont));

    cont.querySelectorAll('.btn-editar-est').forEach(b => b.addEventListener('click', () =>
      abrirFormularioEstudiante(resp.estudiantes.find(e => e['ID'] === b.dataset.id), cont)));
    cont.querySelectorAll('.btn-eliminar-est').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.llamar('eliminarEstudiante', { curso: cursoActivo, id: b.dataset.id });
        UI.toast('Estudiante eliminado', 'exito');
        renderEstudiantes(cont, filtros);
      } catch (err) { UI.toast(err.message, 'error'); }
    }));
  }

  function abrirFormularioEstudiante(estudiante, cont) {
    UI.abrirModal(`
      <h3 style="margin-bottom:1rem;">${estudiante ? 'Editar estudiante' : 'Nuevo estudiante'}</h3>
      <div class="campo"><label>Código de acceso</label><input id="e-codigo" value="${estudiante ? estudiante['Código'] : ''}" placeholder="Ej: 4B-015"></div>
      <div class="campo"><label>Nombre y apellido</label><input id="e-nombre" value="${estudiante ? estudiante['Nombre y Apellido'] : ''}"></div>
      <div class="campo"><label>Paralelo</label><input id="e-paralelo" value="${estudiante ? estudiante['Paralelo'] || '' : ''}" placeholder="A, B, C..."></div>
      <div class="campo"><label>Trimestre</label>
        <select id="e-trimestre"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select>
      </div>
      <div class="flex gap-2 justify-between">
        <button class="btn btn-fantasma" id="btn-cancelar-est">Cancelar</button>
        <button class="btn btn-primario" id="btn-guardar-est">Guardar</button>
      </div>`);
    if (estudiante) document.getElementById('e-trimestre').value = estudiante['Trimestre'] || '1';
    document.getElementById('btn-cancelar-est').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-guardar-est').addEventListener('click', async () => {
      const nuevo = {
        id: estudiante ? estudiante['ID'] : null,
        hoja: cursoActivo,
        codigo: document.getElementById('e-codigo').value.trim().toUpperCase(),
        nombre: document.getElementById('e-nombre').value,
        paralelo: document.getElementById('e-paralelo').value,
        trimestre: document.getElementById('e-trimestre').value
      };
      if (!nuevo.codigo || !nuevo.nombre) return UI.toast('Código y nombre son obligatorios', 'error');
      try {
        await API.llamar('guardarEstudiante', { estudiante: nuevo });
        UI.toast('Estudiante guardado', 'exito');
        UI.cerrarModal();
        renderEstudiantes(cont);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }

  function abrirImportarCSV(cont) {
    UI.abrirModal(`
      <h3 style="margin-bottom:0.5rem;">Importar estudiantes por CSV</h3>
      <p class="text-muted" style="margin-bottom:1rem;font-size:0.85rem;">
        Columnas esperadas: Código, Nombre y Apellido, Paralelo, Trimestre. Se importarán al curso <strong>${cursos.find(c => c.clave === cursoActivo).nombre}</strong>.
      </p>
      <div class="campo"><input type="file" id="input-csv" accept=".csv"></div>
      <div class="flex gap-2 justify-between">
        <button class="btn btn-fantasma" id="btn-cancelar-csv">Cancelar</button>
        <button class="btn btn-primario" id="btn-confirmar-csv">Importar</button>
      </div>`);
    document.getElementById('btn-cancelar-csv').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-confirmar-csv').addEventListener('click', async () => {
      const input = document.getElementById('input-csv');
      if (!input.files.length) return UI.toast('Selecciona un archivo CSV', 'error');
      const texto = await input.files[0].text();
      const filas = parsearCSV(texto);
      try {
        await API.llamar('importarEstudiantesCSV', { curso: cursoActivo, filas });
        UI.toast(`${filas.length} estudiantes importados`, 'exito');
        UI.cerrarModal();
        renderEstudiantes(cont);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }

  function parsearCSV(texto) {
    const [linea1, ...resto] = texto.trim().split('\n');
    const encabezados = linea1.split(',').map(h => h.trim());
    return resto.filter(Boolean).map(linea => {
      const valores = linea.split(',').map(v => v.trim());
      const obj = {};
      encabezados.forEach((h, i) => obj[h] = valores[i] || '');
      obj['Trimestre'] = obj['Trimestre'] || '1';
      return obj;
    });
  }

  // ================= EVALUACIONES =================
  async function renderEvaluaciones(cont, curso = cursoActivo, trimestre = '1') {
    UI.mostrarCargando(cont);
    cursoActivo = curso;
    const evaluaciones = await API.llamar('listarEvaluaciones', { curso: cursos.find(c => c.clave === curso).nombre, trimestre }, { sinCache: true });
    const porNumero = Object.fromEntries(evaluaciones.map(e => [String(e['Número']), e]));

    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header"><h2>Evaluaciones de práctica</h2></div>
        <div class="tabla-toolbar">
          ${selectorCursos('select-curso-eval', curso)}
          <select id="select-trimestre-eval">
            <option value="1" ${trimestre === '1' ? 'selected' : ''}>Trimestre 1</option>
            <option value="2" ${trimestre === '2' ? 'selected' : ''}>Trimestre 2</option>
            <option value="3" ${trimestre === '3' ? 'selected' : ''}>Trimestre 3</option>
          </select>
        </div>
        <div class="rejilla-evaluaciones">
          ${Array.from({ length: 10 }, (_, i) => i + 1).map(n => {
            const ev = porNumero[String(n)];
            return `
            <div class="card tarjeta-evaluacion" data-numero="${n}">
              <div class="medalla ${ev ? (ev['Activo'] ? '' : 'medalla-bronce') : 'medalla-pendiente'} medalla-sm"><span>${n}</span></div>
              <h3>${ev ? (ev['Título'] || 'Evaluación ' + n) : 'Evaluación ' + n}</h3>
              <p>${ev ? (ev['Activo'] ? 'Publicada ✓' : 'Oculta para estudiantes') : 'Sin crear todavía'}</p>
            </div>`;
          }).join('')}
        </div>
      </div>`;

    document.getElementById('select-curso-eval').addEventListener('change', (e) => renderEvaluaciones(cont, e.target.value, trimestre));
    document.getElementById('select-trimestre-eval').addEventListener('change', (e) => renderEvaluaciones(cont, curso, e.target.value));
    cont.querySelectorAll('.tarjeta-evaluacion').forEach(el => el.addEventListener('click', () =>
      abrirGestionEvaluacion(curso, trimestre, Number(el.dataset.numero), porNumero[el.dataset.numero])));
  }

  function abrirGestionEvaluacion(curso, trimestre, numero, evaluacion) {
    const idEvaluacion = evaluacion ? evaluacion['ID Evaluación'] : `EVL-${curso}-T${trimestre}-N${numero}`;
    UI.abrirModal(`
      <h3 style="margin-bottom:1rem;">Evaluación ${numero} · ${cursos.find(c => c.clave === curso).nombre} · Trimestre ${trimestre}</h3>
      <div class="campo"><label>Título</label><input id="ev-titulo" value="${evaluacion ? evaluacion['Título'] || '' : ''}" placeholder="Ej: Resistencia y velocidad"></div>
      <div class="campo">
        <label>Intentos permitidos por estudiante</label>
        <input type="number" min="1" id="ev-intentos" value="${evaluacion ? evaluacion['Intentos Permitidos'] || 1 : 1}">
      </div>
      <div class="campo flex items-center gap-1" style="flex-direction:row;">
        <input type="checkbox" id="ev-activo" ${!evaluacion || evaluacion['Activo'] ? 'checked' : ''} style="width:auto;">
        <label style="margin:0;">Visible para los estudiantes</label>
      </div>
      <div class="flex gap-2 justify-between" style="margin-bottom:1.25rem;">
        <button class="btn btn-fantasma" id="btn-cerrar-eval">Cerrar</button>
        <button class="btn btn-primario" id="btn-guardar-eval">Guardar datos</button>
      </div>
      <hr style="border:none;border-top:2px solid var(--border);margin-bottom:1.25rem;">
      <h4 style="margin-bottom:0.75rem;">Preguntas</h4>
      <div id="lista-preguntas" style="display:flex;flex-direction:column;gap:0.6rem;margin-bottom:1rem;"></div>
      <button class="btn btn-secundario" id="btn-agregar-pregunta"><i class="fa-solid fa-plus"></i> Agregar pregunta</button>
      ${evaluacion ? `
      <hr style="border:none;border-top:2px solid var(--border);margin:1.25rem 0;">
      <div class="flex items-center justify-between" style="margin-bottom:0.75rem;">
        <h4>Intentos de los estudiantes</h4>
        <button class="btn btn-secundario" id="btn-habilitar-todos" style="font-size:0.8rem;padding:0.5rem 0.9rem;">
          <i class="fa-solid fa-rotate"></i> Habilitar a todos
        </button>
      </div>
      <div id="lista-intentos" style="display:flex;flex-direction:column;gap:0.5rem;"></div>` : ''}
    `);

    document.getElementById('btn-cerrar-eval').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-guardar-eval').addEventListener('click', async () => {
      try {
        await API.llamar('guardarEvaluacion', {
          evaluacion: {
            idEvaluacion, curso: cursos.find(c => c.clave === curso).nombre, trimestre, numero,
            titulo: document.getElementById('ev-titulo').value,
            activo: document.getElementById('ev-activo').checked,
            intentosPermitidos: Number(document.getElementById('ev-intentos').value) || 1
          }
        });
        API.invalidarCache('listarEvaluaciones');
        UI.toast('Evaluación guardada', 'exito');
      } catch (err) { UI.toast(err.message, 'error'); }
    });
    document.getElementById('btn-agregar-pregunta').addEventListener('click', () => abrirFormularioPregunta(idEvaluacion, () => abrirGestionEvaluacion(curso, trimestre, numero, evaluacion)));

    if (evaluacion) {
      cargarListaIntentos(idEvaluacion);
      document.getElementById('btn-habilitar-todos').addEventListener('click', async () => {
        try {
          await API.llamar('reiniciarIntentosEvaluacion', { idEvaluacion });
          UI.toast('Se habilitó un nuevo intento para todo el curso 🎉', 'exito');
          cargarListaIntentos(idEvaluacion);
        } catch (err) { UI.toast(err.message, 'error'); }
      });
    }

    cargarListaPreguntas(idEvaluacion);
  }

  async function cargarListaIntentos(idEvaluacion) {
    const intentos = await API.llamar('listarIntentosEvaluacion', { idEvaluacion }, { sinCache: true });
    const cont = document.getElementById('lista-intentos');
    if (!cont) return;
    cont.innerHTML = intentos.map(i => `
      <div class="card flex items-center gap-2" style="padding:0.6rem 0.9rem;">
        <div style="flex:1;">
          <strong>${i.nombre}</strong>
          <p class="text-muted" style="font-size:0.78rem;">${i.intentosUsados} de ${i.intentosPermitidos} intento(s) usados</p>
        </div>
        ${i.intentosUsados >= i.intentosPermitidos
          ? `<button class="btn btn-secundario btn-habilitar-uno" data-codigo="${i.codigo}" style="font-size:0.8rem;"><i class="fa-solid fa-unlock"></i> Habilitar 1 más</button>`
          : `<span class="badge badge-activo">Le queda intento</span>`}
      </div>`).join('') || '<p class="text-muted" style="font-size:0.85rem;">Nadie ha practicado esta evaluación todavía.</p>';

    cont.querySelectorAll('.btn-habilitar-uno').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.llamar('reiniciarIntentoEstudiante', { codigo: b.dataset.codigo, idEvaluacion });
        UI.toast('¡Listo! Ya puede practicar de nuevo 💪', 'exito');
        cargarListaIntentos(idEvaluacion);
      } catch (err) { UI.toast(err.message, 'error'); }
    }));
  }

  async function cargarListaPreguntas(idEvaluacion) {
    const preguntas = await API.llamar('listarPreguntas', { idEvaluacion }, { sinCache: true });
    const lista = document.getElementById('lista-preguntas');
    if (!lista) return;
    lista.innerHTML = preguntas.map((p, i) => `
      <div class="card flex items-center gap-2" style="padding:0.7rem 0.9rem;">
        ${p['Imagen Pregunta'] ? `<img src="${p['Imagen Pregunta']}" class="vista-previa-imagen">` : ''}
        <div style="flex:1;"><strong>${i + 1}. ${p['Pregunta'] || '(pregunta con imagen)'}</strong><p class="text-muted" style="font-size:0.78rem;">Respuesta correcta: ${p['Respuesta Correcta']}</p></div>
        <button class="btn btn-icono btn-eliminar-pregunta" data-id="${p['ID Pregunta']}" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
      </div>`).join('') || '<p class="text-muted">Aún no hay preguntas.</p>';
    lista.querySelectorAll('.btn-eliminar-pregunta').forEach(b => b.addEventListener('click', async () => {
      try { await API.llamar('eliminarPregunta', { id: b.dataset.id }); cargarListaPreguntas(idEvaluacion); }
      catch (err) { UI.toast(err.message, 'error'); }
    }));
  }

  function abrirFormularioPregunta(idEvaluacion, alGuardarVolver) {
    UI.abrirModal(`
      <h3 style="margin-bottom:1rem;">Nueva pregunta</h3>
      <div class="campo"><label>Texto de la pregunta (opcional si usas imagen)</label><textarea id="pr-texto" rows="2"></textarea></div>
      <div class="campo"><label>Imagen de la pregunta (opcional, desde tu computadora)</label>
        <div class="subida-imagen"><input type="file" id="pr-imagen-file" accept="image/*"><img class="vista-previa-imagen hidden" id="pr-imagen-preview"></div>
        <input type="hidden" id="pr-imagen-url">
      </div>
      ${['A', 'B', 'C', 'D'].map(l => `
        <div class="campo">
          <label>Opción ${l} (texto y/o imagen)</label>
          <input id="pr-texto-${l}" placeholder="Texto de la opción ${l}">
          <div class="subida-imagen" style="margin-top:0.4rem;">
            <input type="file" id="pr-imagen-file-${l}" accept="image/*">
            <img class="vista-previa-imagen hidden" id="pr-imagen-preview-${l}">
          </div>
          <input type="hidden" id="pr-imagen-${l}">
        </div>`).join('')}
      <div class="campo"><label>Respuesta correcta</label>
        <select id="pr-correcta"><option>A</option><option>B</option><option>C</option><option>D</option></select>
      </div>
      <p class="text-muted" id="estado-subida-pregunta" style="font-size:0.8rem;margin-bottom:0.5rem;"></p>
      <div class="flex gap-2 justify-between">
        <button class="btn btn-fantasma" id="btn-cancelar-pregunta">Cancelar</button>
        <button class="btn btn-primario" id="btn-guardar-pregunta">Guardar</button>
      </div>`);

    conectarSubidaImagen('pr-imagen-file', 'pr-imagen-url', 'pr-imagen-preview');
    ['A', 'B', 'C', 'D'].forEach(l => conectarSubidaImagen(`pr-imagen-file-${l}`, `pr-imagen-${l}`, `pr-imagen-preview-${l}`));

    document.getElementById('btn-cancelar-pregunta').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-guardar-pregunta').addEventListener('click', async () => {
      const pregunta = {
        idPregunta: 'PRG-' + Date.now(),
        idEvaluacion,
        pregunta: document.getElementById('pr-texto').value,
        imagenPregunta: document.getElementById('pr-imagen-url').value,
        opcionA: document.getElementById('pr-texto-A').value, imagenA: document.getElementById('pr-imagen-A').value,
        opcionB: document.getElementById('pr-texto-B').value, imagenB: document.getElementById('pr-imagen-B').value,
        opcionC: document.getElementById('pr-texto-C').value, imagenC: document.getElementById('pr-imagen-C').value,
        opcionD: document.getElementById('pr-texto-D').value, imagenD: document.getElementById('pr-imagen-D').value,
        respuestaCorrecta: document.getElementById('pr-correcta').value
      };
      if (!pregunta.pregunta && !pregunta.imagenPregunta) return UI.toast('Agrega texto o una imagen para la pregunta', 'error');
      try {
        await API.llamar('guardarPregunta', { pregunta });
        UI.toast('Pregunta agregada', 'exito');
        UI.cerrarModal();
        alGuardarVolver();
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }

  // Sube una imagen local a Drive vía Apps Script (base64) y muestra vista previa.
  function conectarSubidaImagen(inputFileId, inputUrlId, previewId) {
    document.getElementById(inputFileId).addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const estado = document.getElementById('estado-subida-pregunta');
      if (estado) estado.textContent = `Subiendo ${file.name}...`;
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      try {
        const resultado = await API.llamar('subirImagen', { nombre: file.name, tipo: file.type, base64 });
        document.getElementById(inputUrlId).value = resultado.url;
        const preview = document.getElementById(previewId);
        preview.src = resultado.url;
        preview.classList.remove('hidden');
        if (estado) estado.textContent = `${file.name} subido ✓`;
      } catch (err) {
        if (estado) estado.textContent = 'Error al subir: ' + err.message;
      }
    });
  }

  // ================= RESULTADOS =================
  async function renderResultados(cont, curso = cursoActivo) {
    UI.mostrarCargando(cont);
    cursoActivo = curso;
    const resp = await API.llamar('listarEstudiantes', { curso, porPagina: 500 }, { sinCache: true });
    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header">
          <h2>Resultados</h2>
          <button class="btn btn-secundario" id="btn-exportar"><i class="fa-solid fa-file-arrow-down"></i> Exportar CSV</button>
        </div>
        <div class="tabla-toolbar">${selectorCursos('select-curso-resultados', curso)}</div>
        <div class="tabla-wrap card" style="padding:0;">
          <table class="tabla-datos">
            <thead><tr><th>Código</th><th>Nombre</th><th>Trimestre</th>${Array.from({ length: 10 }, (_, i) => `<th>E${i + 1}</th>`).join('')}<th>Promedio (sobre 45)</th></tr></thead>
            <tbody>
              ${resp.estudiantes.map(e => `
                <tr>
                  <td class="codigo-mono">${e['Código']}</td>
                  <td>${e['Nombre y Apellido']}</td>
                  <td>${e['Trimestre']}</td>
                  ${Array.from({ length: 10 }, (_, i) => `<td>${e['Evaluación' + (i + 1)] || '—'}</td>`).join('')}
                  <td><strong>${e['Promedio'] || '—'}</strong>${e['Promedio'] ? ` <span class="text-muted" style="font-weight:400;">/${45}</span>` : ''}</td>
                </tr>`).join('') || `<tr><td colspan="14" class="text-muted">Sin datos.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    document.getElementById('select-curso-resultados').addEventListener('change', (e) => renderResultados(cont, e.target.value));
    document.getElementById('btn-exportar').addEventListener('click', () => exportarCSV(resp.estudiantes));
  }

  function exportarCSV(estudiantes) {
    const encabezados = ['Código', 'Nombre y Apellido', 'Curso', 'Paralelo', 'Trimestre', ...Array.from({ length: 10 }, (_, i) => 'Evaluación' + (i + 1)), 'Promedio'];
    const filas = estudiantes.map(e => encabezados.map(h => `"${e[h] ?? ''}"`).join(','));
    const csv = [encabezados.join(','), ...filas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'resultados_entrenamente.csv';
    a.click();
  }

  // ================= CONFIGURACIÓN =================
  async function renderConfiguracion(cont) {
    UI.mostrarCargando(cont);
    const cfg = await API.llamar('obtenerConfiguracion', {}, { sinCache: true });
    cont.innerHTML = `
      <div class="seccion">
        <div class="contenido-header"><h2>Configuración</h2></div>
        <div class="card" style="max-width:480px;">
          <div class="campo"><label>Nombre de la academia / app</label><input id="cfg-nombre" value="${cfg.nombreAcademia}"></div>
          <div class="campo"><label>Lema o frase motivadora</label><input id="cfg-lema" value="${cfg.lema || ''}"></div>
          <div class="campo"><label>URL del logotipo (opcional)</label><input id="cfg-logo" value="${cfg.logoUrl || ''}"></div>
          <button class="btn btn-primario" id="btn-guardar-config">Guardar cambios</button>
        </div>
      </div>`;
    document.getElementById('btn-guardar-config').addEventListener('click', async () => {
      try {
        await API.llamar('guardarConfiguracion', {
          config: { nombreAcademia: document.getElementById('cfg-nombre').value, lema: document.getElementById('cfg-lema').value, logoUrl: document.getElementById('cfg-logo').value }
        });
        API.invalidarCache('obtenerConfiguracion');
        UI.toast('Configuración guardada', 'exito');
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }

  return { iniciar, renderSeccion };
})();
