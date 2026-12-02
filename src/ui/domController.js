import { filterProducts, filterSalesByDate, formatCurrency, formatDate } from '../services/dataProcessor.js';

/** Controls navigation, tables, CRUD forms, user filters and visible feedback. */
export class DomController {
  constructor(handlers) {
    this.handlers = handlers;
    this.data = { clients: [], products: [], sales: [] };
    this.filteredSales = null;
    this.bindEvents();
  }

  /** Connects navigation, refresh, CRUD forms and filtering controls to their handlers. */
  bindEvents() {
    document.getElementById('main-nav').addEventListener('click', (event) => {
      const link = event.target.closest('[data-view]');
      if (link) { event.preventDefault(); this.navigate(link.dataset.view); }
    });
    document.getElementById('refresh-button').addEventListener('click', () => this.handlers.onRefresh());

    // Filtros de tablas
    document.getElementById('product-search').addEventListener('input', () => this.renderProducts());
    document.getElementById('product-sort').addEventListener('change', () => this.renderProducts());
    document.getElementById('client-search').addEventListener('input', () => this.renderClients());
    document.getElementById('filter-sales').addEventListener('click', () => this.applySalesFilter());
    document.getElementById('clear-sales-filter').addEventListener('click', () => this.clearSalesFilter());

    // Formulario CRUD Productos
    document.getElementById('product-form').addEventListener('submit', (e) => this.handleProductSubmit(e));
    document.getElementById('product-cancel-btn').addEventListener('click', () => this.resetProductForm());

    // Formulario CRUD Clientes
    document.getElementById('client-form').addEventListener('submit', (e) => this.handleClientSubmit(e));
    document.getElementById('client-cancel-btn').addEventListener('click', () => this.resetClientForm());

    // Formulario Ventas RPC y cálculo estimado en tiempo real
    document.getElementById('sale-form').addEventListener('submit', (e) => this.handleSaleSubmit(e));
    document.getElementById('sale-product').addEventListener('change', () => this.updateSalePreview());
    document.getElementById('sale-quantity').addEventListener('input', () => this.updateSalePreview());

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

  /** Replaces current view data and redraws every dependent table and selector. */
  setData(data) {
    this.data = data;
    this.filteredSales = null;
    this.renderProducts();
    this.renderClients();
    this.renderSales(data.sales);
    this.populateSaleSelectors();
  }

  // ==================== RENDERIZADO DE TABLAS ====================

  renderProducts() {
    const rows = filterProducts(
      this.data.products,
      document.getElementById('product-search').value,
      document.getElementById('product-sort').value
    );
    document.getElementById('products-count').textContent = `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('products-body', rows, (item) => [
      item.id_producto,
      item.nombre,
      item.categoria || '—',
      formatCurrency(item.precio),
      Number(item.existencia ?? 0).toLocaleString('es-MX')
    ], (item) => this.createActionButtons(
      () => this.startEditProduct(item),
      () => this.confirmDeleteProduct(item)
    ));
  }

  renderClients() {
    const term = document.getElementById('client-search').value.trim().toLowerCase();
    const rows = term
      ? this.data.clients.filter((c) =>
          (c.nombre || '').toLowerCase().includes(term) ||
          (c.correo || '').toLowerCase().includes(term)
        )
      : this.data.clients;

    document.getElementById('clients-count').textContent = `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('clients-body', rows, (item) => [
      item.id_cliente,
      item.nombre,
      item.correo,
      item.telefono || '—',
      formatDate(item.fecha_registro)
    ], (item) => this.createActionButtons(
      () => this.startEditClient(item),
      () => this.confirmDeleteClient(item)
    ));
  }

  renderSales(sales) {
    document.getElementById('sales-count').textContent = `${sales.length} ${sales.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('sales-body', sales, (item) => [
      item.id_venta,
      formatDate(item.fecha_venta),
      item.cliente?.nombre || '—',
      item.producto?.nombre || '—',
      Number(item.cantidad ?? 0).toLocaleString('es-MX'),
      formatCurrency(item.total)
    ]);
  }

  /** Builds table rows safely and appends optional action buttons cell. */
  renderRows(bodyId, rows, columns, actionsBuilder = null) {
    const body = document.getElementById(bodyId);
    body.replaceChildren();
    if (!rows.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = body.closest('table').querySelectorAll('thead th').length;
      cell.className = 'empty-cell';
      cell.textContent = 'No hay registros para mostrar.';
      row.append(cell);
      body.append(row);
      return;
    }
    for (const item of rows) {
      const row = document.createElement('tr');
      for (const value of columns(item)) {
        const cell = document.createElement('td');
        cell.textContent = value == null ? '—' : String(value);
        row.append(cell);
      }
      if (actionsBuilder) {
        const actionCell = document.createElement('td');
        actionCell.className = 'actions-cell';
        actionCell.append(actionsBuilder(item));
        row.append(actionCell);
      }
      body.append(row);
    }
  }

  createActionButtons(onEdit, onDelete) {
    const wrapper = document.createElement('div');
    wrapper.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'button button-light button-sm';
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', onEdit);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'button button-danger button-sm';
    deleteBtn.textContent = 'Eliminar';
    deleteBtn.addEventListener('click', onDelete);

    wrapper.append(editBtn, deleteBtn);
    return wrapper;
  }

  // ==================== LÓGICA CRUD PRODUCTOS ====================

  async handleProductSubmit(event) {
    event.preventDefault();
    const id = document.getElementById('product-id').value.trim();
    const nombre = document.getElementById('product-name').value.trim();
    const categoria = document.getElementById('product-category').value.trim();
    const precio = Number(document.getElementById('product-price').value);
    const existenciaRaw = document.getElementById('product-stock').value;
    const existencia = Number(existenciaRaw);

    if (!nombre || !categoria) {
      this.showError('El nombre y la categoría del producto son obligatorios.');
      return;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      this.showError('El precio del producto debe ser mayor que cero.');
      return;
    }
    if (existenciaRaw === '' || !Number.isInteger(existencia) || existencia < 0) {
      this.showError('La existencia debe ser un número entero mayor o igual a cero.');
      return;
    }

    const submitBtn = document.getElementById('product-submit-btn');
    submitBtn.disabled = true;
    try {
      await this.handlers.onSaveProduct(id || null, { nombre, categoria, precio, existencia });
      this.resetProductForm();
      this.showSuccess(id ? 'Producto actualizado correctamente.' : 'Producto registrado correctamente.');
    } catch (error) {
      this.showError(error.message);
    } finally {
      submitBtn.disabled = false;
    }
  }

  startEditProduct(product) {
    document.getElementById('product-id').value = product.id_producto;
    document.getElementById('product-name').value = product.nombre || '';
    document.getElementById('product-category').value = product.categoria || '';
    document.getElementById('product-price').value = product.precio ?? '';
    document.getElementById('product-stock').value = product.existencia ?? 0;
    document.getElementById('product-form-title').textContent = `Editando producto: ${product.nombre}`;
    document.getElementById('product-submit-btn').textContent = 'Actualizar producto';
    document.getElementById('product-cancel-btn').hidden = false;
    document.getElementById('product-name').focus();
  }

  resetProductForm() {
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    document.getElementById('product-form-title').textContent = 'Registrar nuevo producto';
    document.getElementById('product-submit-btn').textContent = 'Guardar producto';
    document.getElementById('product-cancel-btn').hidden = true;
  }

  async confirmDeleteProduct(product) {
    const confirmed = window.confirm(`¿Estás seguro de eliminar el producto "${product.nombre}"? Esta acción no se puede deshacer.`);
    if (!confirmed) return;
    try {
      await this.handlers.onDeleteProduct(product.id_producto);
      if (document.getElementById('product-id').value === product.id_producto) this.resetProductForm();
      this.showSuccess('Producto eliminado correctamente.');
    } catch (error) {
      this.showError(error.message);
    }
  }

  // ==================== LÓGICA CRUD CLIENTES ====================

  async handleClientSubmit(event) {
    event.preventDefault();
    const id = document.getElementById('client-id').value.trim();
    const nombre = document.getElementById('client-name').value.trim();
    const correo = document.getElementById('client-email').value.trim();
    const telefono = document.getElementById('client-phone').value.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!nombre || !correo) {
      this.showError('El nombre y el correo electrónico del cliente son obligatorios.');
      return;
    }
    if (!emailRegex.test(correo)) {
      this.showError('Ingresa un formato de correo electrónico válido (ejemplo@dominio.com).');
      return;
    }

    const submitBtn = document.getElementById('client-submit-btn');
    submitBtn.disabled = true;
    try {
      await this.handlers.onSaveClient(id || null, { nombre, correo, telefono });
      this.resetClientForm();
      this.showSuccess(id ? 'Cliente actualizado correctamente.' : 'Cliente registrado correctamente.');
    } catch (error) {
      this.showError(error.message);
    } finally {
      submitBtn.disabled = false;
    }
  }

  startEditClient(client) {
    document.getElementById('client-id').value = client.id_cliente;
    document.getElementById('client-name').value = client.nombre || '';
    document.getElementById('client-email').value = client.correo || '';
    document.getElementById('client-phone').value = client.telefono || '';
    document.getElementById('client-form-title').textContent = `Editando cliente: ${client.nombre}`;
    document.getElementById('client-submit-btn').textContent = 'Actualizar cliente';
    document.getElementById('client-cancel-btn').hidden = false;
    document.getElementById('client-name').focus();
  }

  resetClientForm() {
    document.getElementById('client-form').reset();
    document.getElementById('client-id').value = '';
    document.getElementById('client-form-title').textContent = 'Registrar nuevo cliente';
    document.getElementById('client-submit-btn').textContent = 'Guardar cliente';
    document.getElementById('client-cancel-btn').hidden = true;
  }

  async confirmDeleteClient(client) {
    const confirmed = window.confirm(`¿Estás seguro de eliminar al cliente "${client.nombre}"? Esta acción no se puede deshacer.`);
    if (!confirmed) return;
    try {
      await this.handlers.onDeleteClient(client.id_cliente);
      if (document.getElementById('client-id').value === client.id_cliente) this.resetClientForm();
      this.showSuccess('Cliente eliminado correctamente.');
    } catch (error) {
      this.showError(error.message);
    }
  }

  // ==================== LÓGICA VENTAS (RPC) ====================

  populateSaleSelectors() {
    const clientSelect = document.getElementById('sale-client');
    const productSelect = document.getElementById('sale-product');
    const prevClient = clientSelect.value;
    const prevProduct = productSelect.value;

    clientSelect.replaceChildren(new Option('Selecciona un cliente...', ''));
    for (const c of this.data.clients) {
      clientSelect.append(new Option(`${c.nombre} (${c.correo})`, c.id_cliente));
    }
    if (prevClient) clientSelect.value = prevClient;

    productSelect.replaceChildren(new Option('Selecciona un producto...', ''));
    for (const p of this.data.products) {
      productSelect.append(new Option(`${p.nombre} — ${formatCurrency(p.precio)} (${p.existencia} disp.)`, p.id_producto));
    }
    if (prevProduct) productSelect.value = prevProduct;

    this.updateSalePreview();
  }

  updateSalePreview() {
    const productId = document.getElementById('sale-product').value;
    const quantity = Number(document.getElementById('sale-quantity').value) || 0;
    const product = this.data.products.find((p) => p.id_producto === productId);

    const unitPrice = product ? Number(product.precio) : 0;
    const stock = product ? Number(product.existencia) : 0;
    const estimatedTotal = quantity > 0 ? unitPrice * quantity : 0;

    document.getElementById('sale-unit-price').textContent = formatCurrency(unitPrice);
    document.getElementById('sale-available-stock').textContent = `${stock.toLocaleString('es-MX')} uds.`;
    document.getElementById('sale-estimated-total').textContent = formatCurrency(estimatedTotal);
  }

  async handleSaleSubmit(event) {
    event.preventDefault();
    const id_cliente = document.getElementById('sale-client').value;
    const id_producto = document.getElementById('sale-product').value;
    const cantidadRaw = document.getElementById('sale-quantity').value;
    const cantidad = Number(cantidadRaw);

    if (!id_cliente) {
      this.showError('Selecciona un cliente para registrar la venta.');
      return;
    }
    if (!id_producto) {
      this.showError('Selecciona un producto para registrar la venta.');
      return;
    }
    if (cantidadRaw === '' || !Number.isInteger(cantidad) || cantidad <= 0) {
      this.showError('La cantidad a vender debe ser un número entero mayor que cero.');
      return;
    }

    const product = this.data.products.find((p) => p.id_producto === id_producto);
    if (product && cantidad > Number(product.existencia)) {
      this.showError(`No hay existencias suficientes. Inventario disponible: ${product.existencia} unidades.`);
      return;
    }

    const submitBtn = document.getElementById('sale-submit-btn');
    submitBtn.disabled = true;
    try {
      await this.handlers.onRegisterSale({ id_cliente, id_producto, cantidad });
      document.getElementById('sale-form').reset();
      document.getElementById('sale-quantity').value = '1';
      this.updateSalePreview();
      this.showSuccess('Venta registrada correctamente mediante procedimiento almacenado e inventario actualizado.');
    } catch (error) {
      this.showError(error.message);
    } finally {
      submitBtn.disabled = false;
    }
  }

  // ==================== FILTROS Y NOTIFICACIONES ====================

  applySalesFilter() {
    const start = document.getElementById('date-start').value;
    const end = document.getElementById('date-end').value;
    if (start && end && start > end) { this.showError('La fecha de inicio debe ser anterior o igual a la fecha fin.'); return; }
    this.hideNotice();
    this.filteredSales = filterSalesByDate(this.data.sales, start, end);
    this.renderSales(this.filteredSales);
  }

  clearSalesFilter() {
    document.getElementById('date-start').value = '';
    document.getElementById('date-end').value = '';
    this.filteredSales = null;
    this.hideNotice();
    this.renderSales(this.data.sales);
  }

  showError(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.hidden = false;
    notice.className = 'notice notice-error';
    notice.setAttribute('role', 'alert');
    notice.setAttribute('aria-live', 'assertive');
  }

  showSuccess(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.hidden = false;
    notice.className = 'notice notice-success';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
  }

  hideError() { this.hideNotice(); }
  hideNotice() { document.getElementById('notice').hidden = true; }

  setConnection(state, message) {
    const el = document.getElementById('connection-status');
    el.className = `connection ${state}`;
    el.setAttribute('role', 'status');
    el.querySelector('span:last-child').textContent = message;
  }

  setLoading(loading) {
    const button = document.getElementById('refresh-button');
    button.disabled = loading;
    button.innerHTML = loading ? '<span class="spin">↻</span> Actualizando...' : '<span>↻</span> Actualizar datos';
  }

  setLastUpdated(date) {
    document.getElementById('last-updated').textContent = `Actualizado ${date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;
  }
}