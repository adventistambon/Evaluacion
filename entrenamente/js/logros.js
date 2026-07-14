/**
 * logros.js — Traduce una nota (0-45, el puntaje máximo de una
 * evaluación) en una medalla visual (oro / plata / bronce /
 * pendiente), el motivo de firma de la app.
 */

const LOGROS = (() => {
  const NOTA_MAXIMA = 45;

  function nivelMedalla(nota, maximo = NOTA_MAXIMA) {
    if (nota === '' || nota === null || nota === undefined) return { clase: 'medalla-pendiente', texto: '—' };
    const porcentaje = (Number(nota) / maximo) * 100;
    if (porcentaje >= 90) return { clase: '', texto: '🥇' };
    if (porcentaje >= 75) return { clase: 'medalla-plata', texto: '🥈' };
    if (porcentaje >= 50) return { clase: 'medalla-bronce', texto: '🥉' };
    return { clase: 'medalla-pendiente', texto: '💪' };
  }

  function renderMedalla(nota, tamano = 'normal') {
    const { clase, texto } = nivelMedalla(nota);
    const claseTamano = tamano === 'sm' ? 'medalla-sm' : (tamano === 'lg' ? 'medalla-grande' : '');
    return `<div class="medalla ${clase} ${claseTamano}"><span>${texto}</span></div>`;
  }

  function renderAnillo(contenedor, porcentaje, tamano = 84) {
    const radio = (tamano / 2) - 8;
    const circunferencia = 2 * Math.PI * radio;
    const desfase = circunferencia * (1 - porcentaje / 100);
    contenedor.innerHTML = `
      <div class="anillo-progreso" style="width:${tamano}px;height:${tamano}px;">
        <svg width="${tamano}" height="${tamano}">
          <circle cx="${tamano/2}" cy="${tamano/2}" r="${radio}" fill="none" stroke="var(--purple-soft)" stroke-width="8"/>
          <circle cx="${tamano/2}" cy="${tamano/2}" r="${radio}" fill="none" stroke="var(--purple)"
            stroke-width="8" stroke-linecap="round"
            stroke-dasharray="${circunferencia}" stroke-dashoffset="${desfase}"
            style="transition: stroke-dashoffset 700ms cubic-bezier(.22,1,.36,1);"/>
        </svg>
        <span class="valor">${Math.round(porcentaje)}%</span>
      </div>`;
  }

  function renderBarra(contenedor, porcentaje, etiqueta) {
    contenedor.innerHTML = `
      <div class="flex justify-between items-center gap-1" style="margin-bottom:0.5rem;">
        <span class="text-muted" style="font-size:0.88rem;font-weight:700;">${etiqueta || 'Tu progreso'}</span>
        <strong>${Math.round(porcentaje)}%</strong>
      </div>
      <div class="barra-progreso"><div class="barra-progreso__relleno" style="width:${porcentaje}%"></div></div>`;
  }

  return { NOTA_MAXIMA, nivelMedalla, renderMedalla, renderAnillo, renderBarra };
})();
