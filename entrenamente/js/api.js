/**
 * api.js — Único punto de comunicación con el backend (Google Apps Script).
 */

const API = (() => {
  // ⚠️ Reemplaza esta URL por la de tu implementación de Apps Script
  // (Implementar > Nueva implementación > Aplicación web > copiar URL /exec)
  const API_URL = 'https://script.google.com/macros/s/AKfycbwtbOvZ7naNWzS1V1KyR0Z0mDajkMkuNIM5VmWUZqsoRqbf45iSYNMnUYGOIAnHDle2TQ/exec';

  const cacheLocal = new Map();
  const TTL_CACHE_MS = 20000;
  const ACCIONES_CACHEABLES = new Set(['listarCursos', 'listarEvaluaciones', 'listarPreguntas', 'obtenerConfiguracion']);

  function claveCache(accion, params) { return accion + '::' + JSON.stringify(params || {}); }

  async function llamar(accion, params = {}, opciones = {}) {
    const usarCache = ACCIONES_CACHEABLES.has(accion) && !opciones.sinCache;
    const clave = claveCache(accion, params);

    if (usarCache && cacheLocal.has(clave)) {
      const entrada = cacheLocal.get(clave);
      if (Date.now() - entrada.momento < TTL_CACHE_MS) return entrada.valor;
      cacheLocal.delete(clave);
    }

    let respuesta;
    try {
      respuesta = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: accion, ...params })
      });
    } catch (err) {
      throw new Error('No se pudo conectar con el servidor. Revisa tu conexión.');
    }

    const json = await respuesta.json();
    if (!json.ok) throw new Error(json.error || 'Error desconocido en el servidor');

    if (usarCache) cacheLocal.set(clave, { valor: json.data, momento: Date.now() });
    return json.data;
  }

  function invalidarCache(prefijoAccion) {
    if (!prefijoAccion) { cacheLocal.clear(); return; }
    [...cacheLocal.keys()].forEach(k => { if (k.startsWith(prefijoAccion)) cacheLocal.delete(k); });
  }

  return { llamar, invalidarCache, API_URL };
})();
