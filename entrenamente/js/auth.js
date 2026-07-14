/**
 * auth.js — Login de estudiante (código / QR, sin usuario ni
 * contraseña) y login de administrador (docente).
 */

const AUTH = (() => {
  const CLAVE_SESION = 'entrenamente_sesion';
  let lectorQR = null;

  function guardarSesion(sesion) { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); }
  function obtenerSesion() { try { return JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch (e) { return null; } }
  function cerrarSesion() { localStorage.removeItem(CLAVE_SESION); location.reload(); }

  async function ingresarConCodigo(codigo) {
    const estudiante = await API.llamar('loginEstudiante', { codigo: codigo.trim().toUpperCase() });
    guardarSesion({ rol: 'estudiante', datos: estudiante });
    return estudiante;
  }

  async function ingresarComoAdmin(password) {
    const resultado = await API.llamar('loginAdmin', { password });
    guardarSesion({ rol: 'admin', datos: resultado });
    return resultado;
  }

  async function iniciarLectorQR(contenedorId, alDetectar) {
    detenerLectorQR();
    lectorQR = new Html5Qrcode(contenedorId);
    const config = { fps: 10, qrbox: { width: 220, height: 220 } };
    await lectorQR.start(
      { facingMode: 'environment' }, config,
      (texto) => { alDetectar(texto); detenerLectorQR(); },
      () => {}
    );
  }

  function detenerLectorQR() {
    if (lectorQR) { lectorQR.stop().catch(() => {}); lectorQR = null; }
  }

  return { guardarSesion, obtenerSesion, cerrarSesion, ingresarConCodigo, ingresarComoAdmin, iniciarLectorQR, detenerLectorQR };
})();

/**
 * LOGIN — conecta los elementos del HTML de la pantalla de acceso.
 */
const LOGIN = (() => {
  function mostrarError(msg) { document.getElementById('login-error').textContent = msg || ''; }

  async function manejarIngresoCodigo(e) {
    e.preventDefault();
    mostrarError('');
    const input = document.getElementById('input-codigo');
    if (!input.value.trim()) return mostrarError('Escribe tu código de acceso');
    const btn = document.getElementById('btn-ingresar-codigo');
    btn.disabled = true;
    try {
      await AUTH.ingresarConCodigo(input.value);
      location.reload();
    } catch (err) {
      mostrarError(err.message);
      btn.disabled = false;
    }
  }

  function abrirEscanerQR() {
    const cont = document.getElementById('qr-contenedor');
    cont.classList.remove('hidden');
    document.getElementById('btn-escanear-qr').classList.add('hidden');
    AUTH.iniciarLectorQR('lector-qr', async (texto) => {
      try {
        await AUTH.ingresarConCodigo(texto);
        location.reload();
      } catch (err) {
        mostrarError(err.message);
        cont.classList.add('hidden');
        document.getElementById('btn-escanear-qr').classList.remove('hidden');
      }
    });
  }

  function abrirLoginAdmin() {
    UI.abrirModal(`
      <h3 style="margin-bottom:1rem;">Acceso del docente</h3>
      <div class="campo"><label>Contraseña de administrador</label><input type="password" id="input-admin-pass" placeholder="••••••••"></div>
      <p class="login-error" id="admin-login-error"></p>
      <div class="flex gap-2 justify-between">
        <button class="btn btn-fantasma" id="btn-cancelar-admin">Cancelar</button>
        <button class="btn btn-primario" id="btn-confirmar-admin">Ingresar</button>
      </div>`);
    document.getElementById('btn-cancelar-admin').addEventListener('click', UI.cerrarModal);
    document.getElementById('btn-confirmar-admin').addEventListener('click', async () => {
      const pass = document.getElementById('input-admin-pass').value;
      try { await AUTH.ingresarComoAdmin(pass); location.reload(); }
      catch (err) { document.getElementById('admin-login-error').textContent = err.message; }
    });
  }

  function configurar() {
    document.getElementById('form-codigo').addEventListener('submit', manejarIngresoCodigo);
    document.getElementById('btn-escanear-qr').addEventListener('click', abrirEscanerQR);
    document.getElementById('btn-acceso-docente').addEventListener('click', abrirLoginAdmin);
    const contMascota = document.getElementById('login-mascota');
    if (contMascota) contMascota.innerHTML = MASCOTA.render('feliz', 84);
  }

  return { configurar };
})();
