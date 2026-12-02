import { formatCurrency } from '../services/dataProcessor.js';

const PALETTE = {
  primary: '#5865e8',
  emerald: '#27a988',
  amber: '#d99b34',
  sky: '#3597d2',
  rose: '#e15b78',
  violet: '#8b5cf6',
  grid: '#edf0f6',
  text: '#64748b'
};

/** Owns the three Chart.js instances with unified NEXO styling. */
export class ChartsManager {
  constructor() { this.instances = new Map(); }

  /** Destroys a prior chart on the same canvas before creating its replacement. */
  draw(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !window.Chart) return;
    this.instances.get(canvasId)?.destroy();
    this.instances.set(canvasId, new window.Chart(canvas, config));
  }

  /** Renders the monthly revenue bar chart. */
  renderMonthly(items) {
    this.draw('monthly-chart', {
      type: 'bar',
      data: {
        labels: items.map((x) => x.label),
        datasets: [{
          label: 'Ingresos mensuales',
          data: items.map((x) => x.total),
          backgroundColor: PALETTE.primary,
          hoverBackgroundColor: '#4653d6',
          borderRadius: 7,
          maxBarThickness: 40
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#171b31',
            padding: 10,
            callbacks: { label: (ctx) => ` Ingresos: ${formatCurrency(ctx.raw)}` }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: PALETTE.text } },
          y: {
            beginAtZero: true,
            grid: { color: PALETTE.grid },
            ticks: { color: PALETTE.text, callback: (v) => `$${Number(v).toLocaleString('es-MX')}` }
          }
        }
      }
    });
  }

  /** Renders the category distribution doughnut chart. */
  renderCategories(items) {
    this.draw('category-chart', {
      type: 'doughnut',
      data: {
        labels: items.map((x) => x.label),
        datasets: [{
          data: items.map((x) => x.value),
          backgroundColor: [PALETTE.primary, PALETTE.emerald, PALETTE.amber, PALETTE.sky, PALETTE.rose, PALETTE.violet],
          borderWidth: 3,
          borderColor: '#ffffff',
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, padding: 16, color: PALETTE.text } },
          tooltip: {
            backgroundColor: '#171b31',
            padding: 10,
            callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.raw} producto(s)` }
          }
        }
      }
    });
  }

  /** Renders the horizontal top-five units sold chart. */
  renderTopProducts(items) {
    this.draw('top-products-chart', {
      type: 'bar',
      data: {
        labels: items.map((x) => x.label),
        datasets: [{
          label: 'Unidades vendidas',
          data: items.map((x) => x.value),
          backgroundColor: [PALETTE.emerald, '#34b896', '#52c7a8', '#76d5bc', '#9ce3d0'],
          borderRadius: 6,
          barThickness: 22
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#171b31',
            padding: 10,
            callbacks: { label: (ctx) => ` Vendidas: ${ctx.raw} unidades` }
          }
        },
        scales: {
          x: { beginAtZero: true, grid: { color: PALETTE.grid }, ticks: { precision: 0, color: PALETTE.text } },
          y: { grid: { display: false }, ticks: { color: PALETTE.text } }
        }
      }
    });
  }

  /** Updates all charts using freshly processed Supabase data. */
  render(data) {
    this.renderMonthly(data.monthly);
    this.renderCategories(data.categories);
    this.renderTopProducts(data.topProducts);
  }
}