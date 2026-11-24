import { filterProducts, filterSalesByDate, formatCurrency, formatDate } from '../services/dataProcessor.js';

/** Controls navigation, tables, user filters and visible connection feedback. */
export class DomController {
  constructor(onRefresh) {
    this.onRefresh = onRefresh;
    this.data = { clients: [], products: [], sales: [] };
    this.filteredSales = null;
    this.bindEvents();
  }

  /** Connects navigation, refresh and filtering controls to their handlers. */
  bindEvents() {
    document.getElementById('main-nav').addEventListener('click', (event) => {
      const link = event.target.closest('[data-view]');
      if (link) { event.preventDefault(); this.navigate(link.dataset.view); }
    });
    document.getElementById('refresh-button').addEventListener('click', () => this.onRefresh());
    document.getElementById('product-search').addEventListener('input', () => this.renderProducts());
    document.getElementById('product-sort').addEventListener('change', () => this.renderProducts());
    document.getElementById('filter-sales').addEventListener('click', () => this.applySalesFilter());
    document.getElementById('clear-sales-filter').addEventListener('click', () => this.clearSalesFilter());
    window.addEventListener('hashchange', () => this.navigate(location.hash.slice(1) || 'dashboard', false));
  }

  /** Switches SPA sections and updates the title and active menu item. */
  navigate(view, updateHash = true) {
    const allowed = ['dashboard', 'productos', 'clientes', 'ventas'];
    if (!allowed.includes(view)) view = 'dashboard';
    document.querySelectorAll('.view').forEach((section) => section.classList.toggle('active', section.id === `view-${view}`));
    document.querySelectorAll('.nav-link').forEach((link) => link.classList.toggle('active', link.dataset.view === view));
    document.getElementById('page-title').textContent = ({ dashboard: 'Dashboard', productos: 'Productos', clientes: 'Clientes', ventas: 'Ventas' })[view];
    if (updateHash && location.hash !== `#${view}`) location.hash = view;
  }

  /** Replaces current view data and redraws every dependent table. */
  setData(data) {
    this.data = data;
    this.filteredSales = null;
    this.renderProducts(); this.renderClients(); this.renderSales(data.sales);
  }

  /** Safely creates text-only cells from product records. */
  renderProducts() {
    const rows = filterProducts(this.data.products, document.getElementById('product-search').value, document.getElementById('product-sort').value);
    document.getElementById('products-count').textContent = `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('products-body', rows, (item) => [item.id_producto, item.nombre, item.categoria || '—', formatCurrency(item.precio), Number(item.existencia ?? 0).toLocaleString('es-MX')]);
  }

  /** Safely creates text-only cells from client records. */
  renderClients() {
    document.getElementById('clients-count').textContent = `${this.data.clients.length} ${this.data.clients.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('clients-body', this.data.clients, (item) => [item.id_cliente, item.nombre, item.correo, item.telefono || '—', formatDate(item.fecha_registro)]);
  }

  /** Renders sales currently included by the active date filter. */
  renderSales(sales) {
    document.getElementById('sales-count').textContent = `${sales.length} ${sales.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('sales-body', sales, (item) => [item.id_venta, formatDate(item.fecha_venta), item.cliente?.nombre || '—', item.producto?.nombre || '—', Number(item.cantidad ?? 0).toLocaleString('es-MX'), formatCurrency(item.total)]);
  }

  /** Builds table rows with textContent to prevent data being interpreted as HTML. */
  renderRows(bodyId, rows, columns) {
    const body = document.getElementById(bodyId);
    body.replaceChildren();
    if (!rows.length) {
      const row = document.createElement('tr'); const cell = document.createElement('td');
      cell.colSpan = body.closest('table').querySelectorAll('thead th').length; cell.className = 'empty-cell'; cell.textContent = 'No hay registros para mostrar.'; row.append(cell); body.append(row); return;
    }
    for (const item of rows) {
      const row = document.createElement('tr');
      for (const value of columns(item)) { const cell = document.createElement('td'); cell.textContent = value == null ? '—' : String(value); row.append(cell); }
      body.append(row);
    }
  }

  /** Applies the selected inclusive date range to already-loaded live sales. */
  applySalesFilter() {
    const start = document.getElementById('date-start').value; const end = document.getElementById('date-end').value;
    if (start && end && start > end) { this.showError('La fecha de inicio debe ser anterior o igual a la fecha fin.'); return; }
    this.hideError(); this.filteredSales = filterSalesByDate(this.data.sales, start, end); this.renderSales(this.filteredSales);
  }

  /** Clears the selected range and restores all currently loaded sales. */
  clearSalesFilter() {
    document.getElementById('date-start').value = ''; document.getElementById('date-end').value = '';
    this.filteredSales = null; this.hideError(); this.renderSales(this.data.sales);
  }

  /** Shows a persistent actionable error banner. */
  showError(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.hidden = false;
    notice.className = 'notice notice-error';
    notice.setAttribute('role', 'alert');
    notice.setAttribute('aria-live', 'assertive');
  }
  /** Hides the error banner after a successful operation. */
  hideError() { document.getElementById('notice').hidden = true; }
  /** Updates the header indicator for loading, online or failed states. */
  setConnection(state, message) {
    const el = document.getElementById('connection-status');
    el.className = `connection ${state}`;
    el.setAttribute('role', 'status');
    el.querySelector('span:last-child').textContent = message;
  }
  /** Shows a temporary inline loading state on the global refresh action. */
  setLoading(loading) { const button = document.getElementById('refresh-button'); button.disabled = loading; button.innerHTML = loading ? '<span class="spin">↻</span> Actualizando...' : '<span>↻</span> Actualizar datos'; }
  /** Displays the local time at which live data was last loaded. */
  setLastUpdated(date) { document.getElementById('last-updated').textContent = `Actualizado ${date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`; }
}
