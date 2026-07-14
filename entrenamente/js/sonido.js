/**
 * sonido.js — Efectos de sonido generados con Web Audio API (sin
 * archivos de audio externos, así que no pesan ni dependen de nada).
 * Incluye el "tic-tac" del temporizador, que se acelera y sube de
 * tono a medida que se acaba el tiempo, y pequeños efectos de
 * acierto / error / tiempo agotado.
 */

const SONIDO = (() => {
  let ctx = null;
  let idsProgramados = [];

  function obtenerContexto() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  // Debe llamarse dentro de un gesto del usuario (un clic) para que el
  // navegador permita reproducir audio después, aunque sea de forma asíncrona.
  function desbloquear() {
    try {
      const audioCtx = obtenerContexto();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* si el navegador bloquea audio, la app sigue funcionando igual */ }
  }

  function tono(frecuencia, duracionMs, volumen = 0.16, tipo = 'sine') {
    try {
      const audioCtx = obtenerContexto();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = tipo;
      osc.frequency.value = frecuencia;
      gain.gain.setValueAtTime(volumen, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duracionMs / 1000);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duracionMs / 1000);
    } catch (e) { /* audio no disponible: no interrumpe el juego */ }
  }

  // Tic-tac amigable que arranca lento y se va acelerando (y subiendo de
  // tono) a medida que se agota el tiempo de la pregunta, como una alerta
  // que aumenta la urgencia sin llegar a ser un sonido brusco.
  function iniciarCuentaRegresiva(segundosTotales) {
    detenerCuentaRegresiva();
    const inicio = Date.now();

    function programarSiguiente() {
      const transcurridos = (Date.now() - inicio) / 1000;
      const restantes = segundosTotales - transcurridos;
      if (restantes <= 0.15) return;

      const proporcionRestante = Math.max(restantes / segundosTotales, 0);
      // El intervalo entre tics baja de ~1s a ~0.2s cerca del final.
      const intervalo = 0.2 + proporcionRestante * 0.8;

      const id = setTimeout(() => {
        const frecuencia = 500 + (1 - proporcionRestante) * 280; // más agudo = más urgencia
        const volumen = 0.1 + (1 - proporcionRestante) * 0.08;
        tono(frecuencia, 85, volumen, 'triangle');
        programarSiguiente();
      }, intervalo * 1000);
      idsProgramados.push(id);
    }
    programarSiguiente();
  }

  function detenerCuentaRegresiva() {
    idsProgramados.forEach(id => clearTimeout(id));
    idsProgramados = [];
  }

  function sonidoAcierto() {
    tono(880, 150, 0.16, 'sine');
    setTimeout(() => tono(1180, 180, 0.14, 'sine'), 90);
  }

  function sonidoError() {
    tono(260, 220, 0.13, 'sawtooth');
  }

  function sonidoTiempoAgotado() {
    tono(320, 130, 0.15, 'square');
    setTimeout(() => tono(220, 220, 0.15, 'square'), 120);
  }

  return { desbloquear, iniciarCuentaRegresiva, detenerCuentaRegresiva, sonidoAcierto, sonidoError, sonidoTiempoAgotado };
})();
