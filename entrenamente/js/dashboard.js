/**
 * dashboard.js — Tarjetas resumen y gráficos (Chart.js) para el
 * "Inicio" del panel del docente.
 */

const REPORTES = (() => {
  let graficoCursos = null;

  function coloresTema() {
    const estilos = getComputedStyle(document.documentElement);
    return {
      purple: estilos.getPropertyValue('--purple').trim(),
      lime: estilos.getPropertyValue('--lime').trim(),
      orange: estilos.getPropertyValue('--orange').trim(),
      pink: estilos.getPropertyValue('--pink').trim(),
      muted: estilos.getPropertyValue('--muted').trim(),
      border: estilos.getPropertyValue('--border').trim()
    };
  }

  async function renderResumen(contenedorTarjetas, contenedorGraficos) {
    const stats = await API.llamar('obtenerEstadisticas', {}, { sinCache: true });
    const c = coloresTema();

    contenedorTarjetas.innerHTML = `
      <div class="card tarjeta-resumen">
        <div class="icono"><i class="fa-solid fa-child-reaching"></i></div>
        <div><div class="valor">${stats.totalEstudiantes}</div><div class="etiqueta">Estudiantes</div></div>
      </div>
      <div class="card tarjeta-resumen">
        <div class="icono"><i class="fa-solid fa-star"></i></div>
        <div><div class="valor">${stats.promedioGeneral}<span style="font-size:0.9rem;color:var(--muted);"> /45</span></div><div class="etiqueta">Promedio general</div></div>
      </div>
      <div class="card tarjeta-resumen">
        <div class="icono"><i class="fa-solid fa-dumbbell"></i></div>
        <div><div class="valor">${stats.evaluacionesCompletadas}</div><div class="etiqueta">Prácticas realizadas</div></div>
      </div>`;

    contenedorGraficos.innerHTML = `
      <div class="card">
        <h3 style="margin-bottom:1rem;font-size:1rem;">Promedio por curso</h3>
        <div class="contenedor-grafico"><canvas id="grafico-cursos"></canvas></div>
      </div>`;

    if (graficoCursos) graficoCursos.destroy();
    graficoCursos = new Chart(document.getElementById('grafico-cursos'), {
      type: 'bar',
      data: {
        labels: Object.keys(stats.porCurso),
        datasets: [{ data: Object.values(stats.porCurso), backgroundColor: [c.purple, c.lime, c.orange], borderRadius: 10 }]
      },
      options: {
      responsive: true,
      maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, max: 45, grid: { color: c.border }, ticks: { color: c.muted } },
          x: { grid: { display: false }, ticks: { color: c.muted, font: { weight: 500 } } }
        }
      }
    });
  }

  return { renderResumen };
})();
