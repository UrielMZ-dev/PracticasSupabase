import { formatCurrency } from '../services/dataProcessor.js';

/** Owns the three Chart.js instances and safely replaces them on refresh. */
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
    this.draw('monthly-chart', { type: 'bar', data: { labels: items.map((x) => x.label), datasets: [{ label: 'Ingresos', data: items.map((x) => x.total), backgroundColor: '#5b67e8', borderRadius: 6, maxBarThickness: 38 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => formatCurrency(context.raw) } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: '#edf0f6' }, ticks: { callback: (value) => `$${Number(value).toLocaleString('es-MX')}` } } } } });
  }

  /** Renders the category distribution doughnut chart. */
  renderCategories(items) {
    this.draw('category-chart', { type: 'doughnut', data: { labels: items.map((x) => x.label), datasets: [{ data: items.map((x) => x.value), backgroundColor: ['#5b67e8', '#32b5a1', '#f2a541', '#e56d83', '#53a4e8', '#9470d3'], borderWidth: 3, borderColor: '#fff', hoverOffset: 7 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 18 } } } } });
  }

  /** Renders the horizontal top-five units sold chart. */
  renderTopProducts(items) {
    this.draw('top-products-chart', { type: 'bar', data: { labels: items.map((x) => x.label), datasets: [{ label: 'Unidades', data: items.map((x) => x.value), backgroundColor: ['#5b67e8', '#7580ed', '#8d97f0', '#a7aff4', '#c0c6f7'], borderRadius: 5, barThickness: 22 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, grid: { color: '#edf0f6' }, ticks: { precision: 0 } }, y: { grid: { display: false } } } } });
  }

  /** Updates all charts using freshly processed Supabase data. */
  render(data) { this.renderMonthly(data.monthly); this.renderCategories(data.categories); this.renderTopProducts(data.topProducts); }
}
