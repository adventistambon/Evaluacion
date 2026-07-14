/**
 * ENTRENAMENTE — BACKEND (Google Apps Script)
 * ------------------------------------------------
 * Versión simplificada: los estudiantes SOLO practican evaluaciones
 * (no hay clases, videos ni documentos). Cada curso (4to, 5to, 6to
 * de Primaria) tiene su propia hoja de Google Sheets con el listado
 * de estudiantes y sus notas de práctica.
 *
 * DESPLIEGUE (ver también el mensaje final con instrucciones):
 *  1. Crea un Google Sheet nuevo. Extensiones > Apps Script.
 *  2. Pega este código en Code.gs.
 *  3. Ejecuta `configurarProyecto` una vez (autoriza permisos).
 *  4. Implementar > Nueva implementación > Aplicación web
 *     (Ejecutar como: Yo · Acceso: Cualquier usuario).
 *  5. Copia la URL /exec y pégala en js/api.js (API_URL).
 */

// ============================================================
// CONFIGURACIÓN GLOBAL
// ============================================================

const SPREADSHEET_ID = ''; // vacío = usa la hoja activa donde corre el script
const DRIVE_FOLDER_ID = ''; // vacío = crea/usa "EntrenaMente_Imagenes" automáticamente
const ADMIN_PASSWORD = '01123581321';

const MAX_EVALUACIONES = 10;
const PUNTAJE_MAXIMO_EVALUACION = 45; // cada evaluación de práctica vale como máximo 45 puntos

// Los 3 cursos fijos. La clave es el nombre real de la pestaña en Sheets;
// el valor es la etiqueta visible en la interfaz.
const CURSOS = {
  CUARTO: '4to de Primaria',
  QUINTO: '5to de Primaria',
  SEXTO: '6to de Primaria'
};

const HOJA_EVALUACIONES = 'EVALUACIONES';
const HOJA_PREGUNTAS = 'PREGUNTAS';
const HOJA_INTENTOS = 'INTENTOS';

// Encabezados de cada hoja de curso (idénticos en las 3).
const ENCABEZADOS_CURSO = [
  'ID', 'Código', 'Nombre y Apellido', 'Curso', 'Paralelo', 'Trimestre',
  ...Array.from({ length: MAX_EVALUACIONES }, (_, i) => 'Evaluación' + (i + 1)),
  'Promedio'
];

const ENCABEZADOS_EVALUACIONES = ['ID Evaluación', 'Curso', 'Trimestre', 'Número', 'Título', 'Activo', 'Intentos Permitidos'];
const ENCABEZADOS_PREGUNTAS = [
  'ID Pregunta', 'ID Evaluación', 'Pregunta', 'Imagen Pregunta',
  'Opción A', 'Imagen A', 'Opción B', 'Imagen B',
  'Opción C', 'Imagen C', 'Opción D', 'Imagen D',
  'Respuesta Correcta'
];
// Registra cuántas veces cada estudiante ya intentó cada evaluación,
// para poder limitar a 1 intento por defecto (el docente puede habilitarlos).
const ENCABEZADOS_INTENTOS = ['Código', 'ID Evaluación', 'Intentos Usados'];

const CACHE = CacheService.getScriptCache();
const CACHE_TTL = 60;

// ============================================================
// ENTRADA: doGet / doPost
// ============================================================

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  try {
    const params = (e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : e.parameter;
    const action = params.action;
    if (!action) return jsonOut({ ok: false, error: 'Falta el parámetro action' });

    ensureDatabaseStructure();

    const handlers = {
      // --- Autenticación ---
      loginEstudiante: () => loginEstudiante(params.codigo),
      loginAdmin: () => loginAdmin(params.password),

      // --- Cursos (fijos) ---
      listarCursos: () => listarCursosDisponibles(),

      // --- Estudiantes ---
      listarEstudiantes: () => listarEstudiantes(params),
      guardarEstudiante: () => guardarEstudiante(params.estudiante),
      eliminarEstudiante: () => eliminarEstudianteDeCurso(params.curso, params.id),
      importarEstudiantesCSV: () => importarEstudiantesCSV(params.curso, params.filas),

      // --- Evaluaciones (banco de preguntas) ---
      listarEvaluaciones: () => listarEvaluaciones(params.curso, params.trimestre),
      guardarEvaluacion: () => guardarEvaluacion(params.evaluacion),
      eliminarEvaluacion: () => { eliminarFila(HOJA_EVALUACIONES, 'ID Evaluación', params.id); return { eliminado: true }; },

      // --- Preguntas ---
      listarPreguntas: () => listarPreguntas(params.idEvaluacion),
      guardarPregunta: () => guardarPregunta(params.pregunta),
      eliminarPregunta: () => { eliminarFila(HOJA_PREGUNTAS, 'ID Pregunta', params.id); return { eliminado: true }; },
      subirImagen: () => subirImagenDrive(params.nombre, params.tipo, params.base64),

      // --- Práctica del estudiante ---
      obtenerEvaluacionParaEstudiante: () => obtenerEvaluacionParaEstudiante(params.idEvaluacion, params.codigo),
      revisarRespuesta: () => revisarRespuesta(params.idPregunta, params.respuesta),
      enviarEvaluacion: () => enviarEvaluacion(params.codigo, params.idEvaluacion, params.respuestas),

      // --- Control de intentos (el docente puede habilitarlos) ---
      listarIntentosEvaluacion: () => listarIntentosEvaluacion(params.idEvaluacion),
      reiniciarIntentoEstudiante: () => reiniciarIntentoEstudiante(params.codigo, params.idEvaluacion),
      reiniciarIntentosEvaluacion: () => reiniciarIntentosEvaluacion(params.idEvaluacion),

      // --- Reportes ---
      obtenerEstadisticas: () => obtenerEstadisticas(params.curso, params.trimestre),

      // --- Configuración de la academia ---
      obtenerConfiguracion: () => obtenerConfiguracion(),
      guardarConfiguracion: () => guardarConfiguracion(params.config)
    };

    const fn = handlers[action];
    if (!fn) return jsonOut({ ok: false, error: 'Acción no reconocida: ' + action });

    return jsonOut({ ok: true, data: fn() });
  } catch (err) {
    return jsonOut({ ok: false, error: err.message, stack: err.stack });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// UTILIDADES DE HOJA DE CÁLCULO
// ============================================================

function getSS() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet(name, encabezados) {
  const ss = getSS();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(encabezados);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSheetCurso(curso) { return getSheet(curso, ENCABEZADOS_CURSO); }

function ensureDatabaseStructure() {
  if (CACHE.get('db_ready')) return;
  Object.keys(CURSOS).forEach(clave => getSheetCurso(clave));
  getSheet(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  getSheet(HOJA_PREGUNTAS, ENCABEZADOS_PREGUNTAS);
  getSheet(HOJA_INTENTOS, ENCABEZADOS_INTENTOS);
  CACHE.put('db_ready', '1', CACHE_TTL * 10);
}

function configurarProyecto() {
  ensureDatabaseStructure();
  getOrCreateDriveFolder();
  Logger.log('Estructura creada: hojas ' + Object.keys(CURSOS).join(', ') + ', ' + HOJA_EVALUACIONES + ', ' + HOJA_PREGUNTAS);
}

function sheetToObjects(sheetName, encabezadosPorDefecto) {
  const sheet = getSheet(sheetName, encabezadosPorDefecto || []);
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1)
    .filter(row => row.some(c => c !== '' && c !== null))
    .map((row, idx) => {
      const obj = {};
      headers.forEach((h, i) => obj[h] = row[i]);
      obj.__row = idx + 2;
      return obj;
    });
}

function findRowByValue(sheetName, columnName, value, encabezados) {
  const sheet = getSheet(sheetName, encabezados || []);
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const col = headers.indexOf(columnName);
  if (col === -1) return -1;
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][col]) === String(value)) return r + 1;
  }
  return -1;
}

function eliminarFila(sheetName, columnName, value) {
  const sheet = getSheet(sheetName);
  const fila = findRowByValue(sheetName, columnName, value);
  if (fila === -1) throw new Error('Registro no encontrado para eliminar');
  sheet.deleteRow(fila);
}

// ============================================================
// AUTENTICACIÓN
// ============================================================

// Busca el código del estudiante en las 3 hojas de curso (no sabemos
// a priori en cuál curso está, así que se revisan las 3).
function buscarEstudiantePorCodigo(codigo) {
  for (const clave of Object.keys(CURSOS)) {
    const estudiantes = sheetToObjects(clave, ENCABEZADOS_CURSO);
    const coincidencias = estudiantes.filter(e => String(e['Código']).trim() === String(codigo).trim());
    if (coincidencias.length) {
      // Si existen varias filas (una por trimestre), se usa la del trimestre más alto.
      const masReciente = coincidencias.sort((a, b) => Number(b['Trimestre'] || 0) - Number(a['Trimestre'] || 0))[0];
      return { hoja: clave, estudiante: masReciente };
    }
  }
  return null;
}

function loginEstudiante(codigo) {
  if (!codigo) throw new Error('Código requerido');
  const resultado = buscarEstudiantePorCodigo(codigo);
  if (!resultado) throw new Error('Código no válido. Pide tu código a tu profesor(a).');
  const est = { ...resultado.estudiante };
  delete est.__row;
  return est;
}

function loginAdmin(password) {
  if (password !== ADMIN_PASSWORD) throw new Error('Contraseña incorrecta');
  return { rol: 'admin', token: Utilities.getUuid() };
}

function listarCursosDisponibles() {
  return Object.keys(CURSOS).map(clave => ({ clave, nombre: CURSOS[clave] }));
}

// ============================================================
// ESTUDIANTES (una hoja por curso)
// ============================================================

function listarEstudiantes(params) {
  const curso = params.curso;
  if (!curso || !CURSOS[curso]) throw new Error('Curso inválido');
  let lista = sheetToObjects(curso, ENCABEZADOS_CURSO);

  if (params.trimestre) lista = lista.filter(e => String(e['Trimestre']) === String(params.trimestre));
  if (params.paralelo) lista = lista.filter(e => e['Paralelo'] === params.paralelo);
  if (params.busqueda) {
    const q = String(params.busqueda).toLowerCase();
    lista = lista.filter(e =>
      String(e['Código']).toLowerCase().includes(q) ||
      String(e['Nombre y Apellido']).toLowerCase().includes(q)
    );
  }

  const total = lista.length;
  const pagina = parseInt(params.pagina || 1, 10);
  const porPagina = parseInt(params.porPagina || 12, 10);
  const inicio = (pagina - 1) * porPagina;
  const datosPagina = lista.slice(inicio, inicio + porPagina).map(e => { delete e.__row; return e; });

  return { total, pagina, porPagina, estudiantes: datosPagina };
}

// Crea o edita un estudiante dentro de la hoja de SU curso.
function guardarEstudiante(est) {
  if (!CURSOS[est.hoja]) throw new Error('Curso inválido');
  const sheet = getSheetCurso(est.hoja);
  const fila = est.id ? findRowByValue(est.hoja, 'ID', est.id, ENCABEZADOS_CURSO) : -1;

  const base = fila === -1
    ? ENCABEZADOS_CURSO.map(() => '')
    : sheet.getRange(fila, 1, 1, ENCABEZADOS_CURSO.length).getValues()[0];

  const valores = [...base];
  valores[0] = est.id || ('EST-' + Date.now());
  valores[1] = est.codigo;
  valores[2] = est.nombre;
  valores[3] = CURSOS[est.hoja];
  valores[4] = est.paralelo || '';
  valores[5] = est.trimestre || 1;

  if (fila === -1) {
    // Fila nueva: las 10 columnas de evaluaciones y el promedio quedan vacías.
    sheet.appendRow(valores);
  } else {
    sheet.getRange(fila, 1, 1, valores.length).setValues([valores]);
  }
  return { guardado: true };
}

function eliminarEstudianteDeCurso(curso, id) {
  if (!CURSOS[curso]) throw new Error('Curso inválido');
  eliminarFila(curso, 'ID', id);
  return { eliminado: true };
}

// Importación CSV: columnas esperadas Código, Nombre y Apellido, Paralelo, Trimestre
function importarEstudiantesCSV(curso, filas) {
  if (!CURSOS[curso]) throw new Error('Curso inválido');
  if (!filas || !filas.length) throw new Error('No hay filas para importar');
  const sheet = getSheetCurso(curso);
  filas.forEach(f => {
    const valores = ENCABEZADOS_CURSO.map(h => {
      if (h === 'ID') return 'EST-' + Utilities.getUuid().slice(0, 8);
      if (h === 'Curso') return CURSOS[curso];
      return f[h] || '';
    });
    sheet.appendRow(valores);
  });
  return { importados: filas.length };
}

// ============================================================
// EVALUACIONES (banco, no contenido de clases)
// ============================================================

function listarEvaluaciones(curso, trimestre) {
  let lista = sheetToObjects(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  if (curso) lista = lista.filter(e => e['Curso'] === curso);
  if (trimestre) lista = lista.filter(e => String(e['Trimestre']) === String(trimestre));
  lista.forEach(e => delete e.__row);
  return lista.sort((a, b) => (a['Número'] || 0) - (b['Número'] || 0));
}

function guardarEvaluacion(ev) {
  const sheet = getSheet(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  const fila = findRowByValue(HOJA_EVALUACIONES, 'ID Evaluación', ev.idEvaluacion, ENCABEZADOS_EVALUACIONES);
  const valores = [ev.idEvaluacion, ev.curso, ev.trimestre, ev.numero, ev.titulo, ev.activo !== false, ev.intentosPermitidos || 1];
  if (fila === -1) sheet.appendRow(valores);
  else sheet.getRange(fila, 1, 1, valores.length).setValues([valores]);
  return { guardado: true };
}

// ============================================================
// PREGUNTAS (con imágenes en pregunta y opciones)
// ============================================================

function listarPreguntas(idEvaluacion) {
  let lista = sheetToObjects(HOJA_PREGUNTAS, ENCABEZADOS_PREGUNTAS);
  if (idEvaluacion) lista = lista.filter(p => p['ID Evaluación'] === idEvaluacion);
  lista.forEach(p => delete p.__row);
  return lista;
}

function guardarPregunta(p) {
  const sheet = getSheet(HOJA_PREGUNTAS, ENCABEZADOS_PREGUNTAS);
  const fila = findRowByValue(HOJA_PREGUNTAS, 'ID Pregunta', p.idPregunta, ENCABEZADOS_PREGUNTAS);
  const valores = [
    p.idPregunta, p.idEvaluacion, p.pregunta || '', p.imagenPregunta || '',
    p.opcionA || '', p.imagenA || '', p.opcionB || '', p.imagenB || '',
    p.opcionC || '', p.imagenC || '', p.opcionD || '', p.imagenD || '',
    p.respuestaCorrecta
  ];
  if (fila === -1) sheet.appendRow(valores);
  else sheet.getRange(fila, 1, 1, valores.length).setValues([valores]);
  return { guardado: true };
}

// Sube una imagen (base64, desde archivo local del docente) a Drive.
function subirImagenDrive(nombre, tipo, base64) {
  const folder = getOrCreateDriveFolder();
  const bytes = Utilities.base64Decode(base64.split(',').pop());
  const blob = Utilities.newBlob(bytes, tipo, nombre);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  // OJO: 'uc?export=view' a veces muestra una página intermedia de Google
  // en vez de la imagen. El formato "thumbnail" es el que Google garantiza
  // que funciona embebido en una etiqueta <img>.
  return { url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000', id: file.getId() };
}

function getOrCreateDriveFolder() {
  if (DRIVE_FOLDER_ID) return DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const nombre = 'EntrenaMente_Imagenes';
  const carpetas = DriveApp.getFoldersByName(nombre);
  if (carpetas.hasNext()) return carpetas.next();
  return DriveApp.createFolder(nombre);
}

// ============================================================
// CONTROL DE INTENTOS (por defecto 1, el docente puede habilitar más)
// ============================================================

function obtenerIntentosUsados(codigo, idEvaluacion) {
  const fila = sheetToObjects(HOJA_INTENTOS, ENCABEZADOS_INTENTOS)
    .find(i => String(i['Código']) === String(codigo) && i['ID Evaluación'] === idEvaluacion);
  return fila ? Number(fila['Intentos Usados'] || 0) : 0;
}

function incrementarIntento(codigo, idEvaluacion) {
  const sheet = getSheet(HOJA_INTENTOS, ENCABEZADOS_INTENTOS);
  const filas = sheetToObjects(HOJA_INTENTOS, ENCABEZADOS_INTENTOS);
  const fila = filas.find(i => String(i['Código']) === String(codigo) && i['ID Evaluación'] === idEvaluacion);
  if (fila) {
    sheet.getRange(fila.__row, ENCABEZADOS_INTENTOS.indexOf('Intentos Usados') + 1).setValue(Number(fila['Intentos Usados'] || 0) + 1);
  } else {
    sheet.appendRow([codigo, idEvaluacion, 1]);
  }
}

// El docente "habilita" un intento extra para UN estudiante puntual,
// simplemente reiniciando su contador de intentos para esa evaluación.
function reiniciarIntentoEstudiante(codigo, idEvaluacion) {
  const sheet = getSheet(HOJA_INTENTOS, ENCABEZADOS_INTENTOS);
  const fila = findRowByValue(HOJA_INTENTOS, 'ID Evaluación', idEvaluacion, ENCABEZADOS_INTENTOS);
  const filas = sheetToObjects(HOJA_INTENTOS, ENCABEZADOS_INTENTOS)
    .filter(i => String(i['Código']) === String(codigo) && i['ID Evaluación'] === idEvaluacion);
  filas.forEach(f => sheet.deleteRow(f.__row));
  return { reiniciado: true };
}

// El docente reinicia los intentos de TODOS los estudiantes para una
// evaluación (por ejemplo, para permitir que todo el curso la repita).
function reiniciarIntentosEvaluacion(idEvaluacion) {
  const sheet = getSheet(HOJA_INTENTOS, ENCABEZADOS_INTENTOS);
  const values = sheet.getDataRange().getValues();
  const colEval = values[0].indexOf('ID Evaluación');
  for (let r = values.length - 1; r >= 1; r--) {
    if (values[r][colEval] === idEvaluacion) sheet.deleteRow(r + 1);
  }
  return { reiniciado: true };
}

// Lista, para una evaluación, qué estudiantes ya la intentaron y cuántas
// veces, para que el docente vea a quién habilitarle un intento extra.
function listarIntentosEvaluacion(idEvaluacion) {
  const evaluaciones = sheetToObjects(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  const evaluacion = evaluaciones.find(e => e['ID Evaluación'] === idEvaluacion);
  if (!evaluacion) throw new Error('Evaluación no encontrada');

  const intentos = sheetToObjects(HOJA_INTENTOS, ENCABEZADOS_INTENTOS).filter(i => i['ID Evaluación'] === idEvaluacion);
  const claveCurso = Object.keys(CURSOS).find(k => CURSOS[k] === evaluacion['Curso']);
  const estudiantes = claveCurso ? sheetToObjects(claveCurso, ENCABEZADOS_CURSO) : [];

  return intentos.map(i => {
    const est = estudiantes.find(e => String(e['Código']) === String(i['Código']));
    return {
      codigo: i['Código'],
      nombre: est ? est['Nombre y Apellido'] : '(desconocido)',
      intentosUsados: Number(i['Intentos Usados'] || 0),
      intentosPermitidos: Number(evaluacion['Intentos Permitidos'] || 1)
    };
  });
}

// ============================================================
// PRÁCTICA: rendir evaluación y calificar
// ============================================================

// Devuelve la evaluación SIN la respuesta correcta. Antes de entregarla,
// verifica que al estudiante todavía le quede al menos un intento.
function obtenerEvaluacionParaEstudiante(idEvaluacion, codigo) {
  const evaluaciones = sheetToObjects(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  const evaluacion = evaluaciones.find(e => e['ID Evaluación'] === idEvaluacion);
  if (!evaluacion) throw new Error('Evaluación no encontrada');
  if (!evaluacion['Activo']) throw new Error('Esta evaluación no está disponible por ahora');

  if (codigo) {
    const usados = obtenerIntentosUsados(codigo, idEvaluacion);
    const permitidos = Number(evaluacion['Intentos Permitidos'] || 1);
    if (usados >= permitidos) {
      throw new Error('Ya usaste tu intento en esta práctica. Pide a tu profesor(a) que te habilite uno más.');
    }
  }

  const preguntas = listarPreguntas(idEvaluacion).map(p => ({
    idPregunta: p['ID Pregunta'],
    pregunta: p['Pregunta'],
    imagenPregunta: p['Imagen Pregunta'],
    opciones: {
      A: { texto: p['Opción A'], imagen: p['Imagen A'] },
      B: { texto: p['Opción B'], imagen: p['Imagen B'] },
      C: { texto: p['Opción C'], imagen: p['Imagen C'] },
      D: { texto: p['Opción D'], imagen: p['Imagen D'] }
    }
  }));

  return { evaluacion, preguntas };
}

// Revisión inmediata de UNA respuesta (estilo juego de trivia): confirma
// si fue correcta y cuál era la opción correcta, sin calificar todavía
// la evaluación completa (eso ocurre al final, en enviarEvaluacion).
function revisarRespuesta(idPregunta, respuesta) {
  const pregunta = sheetToObjects(HOJA_PREGUNTAS, ENCABEZADOS_PREGUNTAS).find(p => p['ID Pregunta'] === idPregunta);
  if (!pregunta) throw new Error('Pregunta no encontrada');
  const correcta = respuesta && String(respuesta).toUpperCase() === String(pregunta['Respuesta Correcta']).toUpperCase();
  return { correcta, respuestaCorrecta: pregunta['Respuesta Correcta'] };
}

// Califica en el servidor y guarda el puntaje en la columna
// "EvaluaciónN" que corresponde, dentro de la fila del estudiante
// para ESE trimestre. Luego recalcula el Promedio de esa fila.
function enviarEvaluacion(codigo, idEvaluacion, respuestas) {
  const evaluaciones = sheetToObjects(HOJA_EVALUACIONES, ENCABEZADOS_EVALUACIONES);
  const evaluacion = evaluaciones.find(e => e['ID Evaluación'] === idEvaluacion);
  if (!evaluacion) throw new Error('Evaluación no encontrada');

  const usados = obtenerIntentosUsados(codigo, idEvaluacion);
  const permitidos = Number(evaluacion['Intentos Permitidos'] || 1);
  if (usados >= permitidos) {
    throw new Error('Ya usaste tu intento en esta práctica. Pide a tu profesor(a) que te habilite uno más.');
  }

  const preguntas = sheetToObjects(HOJA_PREGUNTAS, ENCABEZADOS_PREGUNTAS).filter(p => p['ID Evaluación'] === idEvaluacion);
  if (!preguntas.length) throw new Error('Esta evaluación todavía no tiene preguntas');

  let correctas = 0;
  preguntas.forEach(p => {
    const r = respuestas[p['ID Pregunta']];
    if (r && String(r).toUpperCase() === String(p['Respuesta Correcta']).toUpperCase()) correctas++;
  });
  const nota = Math.round((correctas / preguntas.length) * PUNTAJE_MAXIMO_EVALUACION * 100) / 100;

  incrementarIntento(codigo, idEvaluacion);

  const resultado = buscarEstudiantePorCodigo(codigo);
  if (!resultado) throw new Error('Estudiante no encontrado');

  const sheet = getSheetCurso(resultado.hoja);
  // Busca (o crea) la fila del estudiante PARA el trimestre de esta evaluación.
  const filas = sheetToObjects(resultado.hoja, ENCABEZADOS_CURSO);
  let filaEstudiante = filas.find(f => String(f['Código']) === String(codigo) && String(f['Trimestre']) === String(evaluacion['Trimestre']));

  if (!filaEstudiante) {
    // Primera evaluación de este trimestre para el estudiante: se clona su
    // fila más reciente (para no perder nombre/paralelo) con el nuevo trimestre.
    const base = filas.find(f => String(f['Código']) === String(codigo));
    if (!base) throw new Error('Estudiante no encontrado en su curso');
    const nuevaFila = ENCABEZADOS_CURSO.map(h => {
      if (h === 'ID') return 'EST-' + Utilities.getUuid().slice(0, 8);
      if (h === 'Trimestre') return evaluacion['Trimestre'];
      if (h.startsWith('Evaluación') || h === 'Promedio') return '';
      return base[h];
    });
    sheet.appendRow(nuevaFila);
    filaEstudiante = ENCABEZADOS_CURSO.reduce((o, h, i) => { o[h] = nuevaFila[i]; return o; }, {});
    filaEstudiante.__row = sheet.getLastRow();
  }

  const columna = 'Evaluación' + evaluacion['Número'];
  const colIndex = ENCABEZADOS_CURSO.indexOf(columna) + 1;
  const filaReal = filaEstudiante.__row || findRowByValue(resultado.hoja, 'ID', filaEstudiante['ID'], ENCABEZADOS_CURSO);
  sheet.getRange(filaReal, colIndex).setValue(nota);

  actualizarPromedioFila(resultado.hoja, filaReal);

  return { nota, correctas, total: preguntas.length, puntajeMaximo: PUNTAJE_MAXIMO_EVALUACION, intentosRestantes: Math.max(permitidos - (usados + 1), 0) };
}

function actualizarPromedioFila(hoja, fila) {
  const sheet = getSheetCurso(hoja);
  const valores = sheet.getRange(fila, 1, 1, ENCABEZADOS_CURSO.length).getValues()[0];
  const notas = [];
  for (let i = 1; i <= MAX_EVALUACIONES; i++) {
    const v = valores[ENCABEZADOS_CURSO.indexOf('Evaluación' + i)];
    if (v !== '' && v !== null && !isNaN(v)) notas.push(Number(v));
  }
  const promedio = notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 100) / 100 : '';
  sheet.getRange(fila, ENCABEZADOS_CURSO.indexOf('Promedio') + 1).setValue(promedio);
}

// ============================================================
// ESTADÍSTICAS
// ============================================================

function obtenerEstadisticas(curso, trimestre) {
  const cursosAConsultar = curso ? [curso] : Object.keys(CURSOS);
  let estudiantes = [];
  cursosAConsultar.forEach(c => { estudiantes = estudiantes.concat(sheetToObjects(c, ENCABEZADOS_CURSO)); });
  if (trimestre) estudiantes = estudiantes.filter(e => String(e['Trimestre']) === String(trimestre));

  const conPromedio = estudiantes.filter(e => e['Promedio'] !== '' && e['Promedio'] !== null);
  const promedioGeneral = conPromedio.length
    ? Math.round((conPromedio.reduce((s, e) => s + Number(e['Promedio']), 0) / conPromedio.length) * 100) / 100
    : 0;

  const porCurso = {};
  Object.keys(CURSOS).forEach(clave => {
    const delCurso = estudiantes.filter(e => e['Curso'] === CURSOS[clave]);
    const conNota = delCurso.filter(e => e['Promedio'] !== '' && e['Promedio'] !== null);
    porCurso[CURSOS[clave]] = conNota.length
      ? Math.round((conNota.reduce((s, e) => s + Number(e['Promedio']), 0) / conNota.length) * 100) / 100
      : 0;
  });

  return {
    totalEstudiantes: estudiantes.length,
    promedioGeneral,
    porCurso,
    evaluacionesCompletadas: estudiantes.reduce((s, e) => {
      for (let i = 1; i <= MAX_EVALUACIONES; i++) if (e['Evaluación' + i] !== '' && e['Evaluación' + i] !== null) s++;
      return s;
    }, 0)
  };
}

// ============================================================
// CONFIGURACIÓN DE LA ACADEMIA
// ============================================================

function obtenerConfiguracion() {
  const raw = PropertiesService.getScriptProperties().getProperty('config');
  return raw ? JSON.parse(raw) : {
    nombreAcademia: 'EntrenaMente',
    lema: 'Tu gimnasio de práctica para las evaluaciones',
    logoUrl: ''
  };
}

function guardarConfiguracion(config) {
  PropertiesService.getScriptProperties().setProperty('config', JSON.stringify(config));
  return { guardado: true };
}
