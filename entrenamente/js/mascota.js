/**
 * mascota.js — "Chispa", la mascota de EntrenaMente. Es un personaje
 * propio (chispa/estrella redondeada con vincha deportiva), construido
 * con HTML/CSS, no una imagen ni un personaje de terceros.
 *
 * Estados disponibles: 'feliz' (por defecto), 'campeon' (celebración,
 * brazos arriba) y 'animo' (aliento, para cuando la nota es baja —
 * nunca se usa un estado "triste" para no desanimar a los niños).
 */

const MASCOTA = (() => {
  function render(estado = 'feliz', tamano = 96) {
    return `
      <div class="mascota mascota--${estado}" style="width:${tamano}px;height:${tamano}px;">
        <span class="mascota-punta arriba"></span>
        <span class="mascota-punta abajo"></span>
        <span class="mascota-punta izq"></span>
        <span class="mascota-punta der"></span>
        <div class="mascota-brazo mascota-brazo-izq"></div>
        <div class="mascota-brazo mascota-brazo-der"></div>
        <div class="mascota-cuerpo">
          <div class="mascota-cinta"><span>★</span></div>
          <div class="mascota-ojo mascota-ojo-izq"></div>
          <div class="mascota-ojo mascota-ojo-der"></div>
          <div class="mascota-mejilla mascota-mejilla-izq"></div>
          <div class="mascota-mejilla mascota-mejilla-der"></div>
          <div class="mascota-boca"></div>
        </div>
      </div>`;
  }

  // Lanza un pequeño estallido de confeti dentro de un contenedor con
  // position:relative (se usa al acertar una respuesta o al terminar
  // una práctica con buen resultado).
  function confeti(contenedor, cantidad = 16) {
    if (!contenedor) return;
    const colores = ['var(--purple)', 'var(--lime)', 'var(--pink)', 'var(--gold)', 'var(--orange)'];
    for (let i = 0; i < cantidad; i++) {
      const p = document.createElement('span');
      p.className = 'confeti-particula';
      p.style.left = (30 + Math.random() * 40) + '%';
      p.style.background = colores[i % colores.length];
      p.style.setProperty('--dx', (Math.random() * 220 - 110) + 'px');
      p.style.setProperty('--dur', (700 + Math.random() * 500) + 'ms');
      p.style.animationDelay = (Math.random() * 100) + 'ms';
      contenedor.appendChild(p);
      setTimeout(() => p.remove(), 1700);
    }
  }

  // Traduce una nota (0-45, el puntaje máximo de una evaluación) al
  // estado de ánimo más adecuado de Chispa.
  function estadoSegunNota(nota, maximo = 45) {
    if (nota === '' || nota === null || nota === undefined) return 'feliz';
    const porcentaje = (Number(nota) / maximo) * 100;
    if (porcentaje >= 75) return 'campeon';
    return 'animo';
  }

  return { render, confeti, estadoSegunNota };
})();
