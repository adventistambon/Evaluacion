/**
 * app.js — Arranque de la aplicación, utilidades de UI compartidas
 * (toasts, loader, modales) y enrutador simple entre secciones.
 */

const UI = (() => {
  function toast(mensaje, tipo = 'info', icono) {
    const cont = document.getElementById('toast-contenedor');
    const el = document.createElement('div');
    el.className = `toast ${tipo}`;
    const iconos = { exito: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
    el.innerHTML = `<i class="fa-solid ${icono || iconos[tipo] || iconos.info}"></i><span>${mensaje}</span>`;
    cont.appendChild(el);
    setTimeout(() => { el.classList.add('saliendo'); setTimeout(() => el.remove(), 220); }, 3600);
  }

  function mostrarCargando(contenedor) {
    contenedor.innerHTML = `<div class="flex items-center justify-between" style="justify-content:center;padding:3rem 0;"><div class="medalla-loader"></div></div>`;
  }

  function abrirModal(htmlInterno) {
    cerrarModal();
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    fondo.id = 'modal-activo';
    fondo.innerHTML = `<div class="modal">${htmlInterno}</div>`;
    fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrarModal(); });
    document.body.appendChild(fondo);
    return fondo;
  }

  function cerrarModal() {
    const existente = document.getElementById('modal-activo');
    if (existente) existente.remove();
  }

  return { toast, mostrarCargando, abrirModal, cerrarModal };
})();

const APP = (() => {
  let sesionActiva = null;

  function irASeccion(nombre, payload) {
    document.querySelectorAll('.sidebar-nav button').forEach(b => b.classList.toggle('activo', b.dataset.seccion === nombre));
    document.getElementById('sidebar')?.classList.remove('abierta');

    if (sesionActiva.rol === 'admin') ADMIN.renderSeccion(nombre, payload);
    else ESTUDIANTE.renderSeccion(nombre, payload);
  }

  function cerrarSesionUI() {
    UI.abrirModal(`
      <h3 style="margin-bottom:0.75rem;">¿Salir de la práctica?</h3>
      <p class="text-muted" style="margin-bottom:1.5rem;">Volverás a la pantalla de acceso.</p>
      <div class="flex gap-2 justify-between">
        <button class="btn btn-fantasma" id="btn-cancelar-salida">Cancelar</button>
        <button class="btn btn-peligro" id="btn-confirmar-salida">Salir</button>
      </div>`);
    document.getElementById('btn-cancelar-salida').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-confirmar-salida').addEventListener('click', AUTH.cerrarSesion);
  }

  async function iniciar() {
    const sesion = AUTH.obtenerSesion();
    const pantallaLogin = document.getElementById('pantalla-login');
    const shell = document.getElementById('app-shell');
    const loader = document.getElementById('loader-global');

    if (!sesion) {
      pantallaLogin.classList.remove('hidden');
      shell.classList.add('hidden');
      loader.classList.add('oculto');
      return;
    }

    sesionActiva = sesion;
    pantallaLogin.classList.add('hidden');
    shell.classList.remove('hidden');

    if (sesion.rol === 'admin') await ADMIN.iniciar();
    else await ESTUDIANTE.iniciar(sesion.datos);

    loader.classList.add('oculto');

    document.getElementById('btn-cerrar-sesion').addEventListener('click', cerrarSesionUI);
    document.getElementById('btn-menu-movil').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('abierta');
    });
  }

  return { iniciar, irASeccion, get sesionActiva() { return sesionActiva; } };
})();

document.addEventListener('DOMContentLoaded', () => {
  APP.iniciar();
  LOGIN.configurar();
});
