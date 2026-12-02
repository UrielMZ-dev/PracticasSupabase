import { filterProducts, filterSalesByDate, formatCurrency, formatDate } from '../services/dataProcessor.js';

/** Controls navigation, tables, UX-enhanced forms, modal dialogs and feedback. */
export class DomController {
  constructor(handlers) {
    this.handlers = handlers;
    this.data = { clients: [], products: [], sales: [] };
    this.filteredSales = null;
    this.modalResolver = null;
    this.bindEvents();
  }

  /** Connects navigation, quick actions, modal, forms and filtering controls. */
  bindEvents() {
    document.getElementById('main-nav').addEventListener('click', (event) => {
      const link = event.target.closest('[data-view]');
      if (link) { event.preventDefault(); this.navigate(link.dataset.view); }
    });

    // Accesos rápidos y breadcrumb
    document.querySelectorAll('[data-quick-view]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        const targetView = el.dataset.quickView;
        const focusId = el.dataset.focus;
        this.navigate(targetView);
        if (focusId) setTimeout(() => document.getElementById(focusId)?.focus(), 60);
      });
    });

    document.getElementById('refresh-button').addEventListener('click', () => this.handlers.onRefresh());

    // Filtros de tablas
    document.getElementById('product-search').addEventListener('input', () => this.renderProducts());
    document.getElementById('product-sort').addEventListener('change', () => this.renderProducts());
    document.getElementById('client-search').addEventListener('input', () => this.renderClients());
    document.getElementById('filter-sales').addEventListener('click', () => this.applySalesFilter());
    document.getElementById('clear-sales-filter').addEventListener('click', () => this.clearSalesFilter());

    // Formularios CRUD y RPC
    document.getElementById('product-form').addEventListener('submit', (e) => this.handleProductSubmit(e));
    document.getElementById('product-cancel-btn').addEventListener('click', () => this.resetProductForm());

    document.getElementById('client-form').addEventListener('submit', (e) => this.handleClientSubmit(e));
    document.getElementById('client-cancel-btn').addEventListener('click', () => this.resetClientForm());

    document.getElementById('sale-form').addEventListener('submit', (e) => this.handleSaleSubmit(e));
    document.getElementById('sale-product').addEventListener('change', () => this.updateSalePreview());
    document.getElementById('sale-quantity').addEventListener('input', () => this.updateSalePreview());

    // Limpiar errores en línea al escribir
    document.querySelectorAll('.crud-form input, .crud-form select').forEach((field) => {
      field.addEventListener('input', () => this.clearFieldError(field.id));
      field.addEventListener('change', () => this.clearFieldError(field.id));
    });

    // Eventos del Modal Personalizado
    document.getElementById('modal-cancel-btn').addEventListener('click', () => this.closeModal(false));
    document.getElementById('modal-confirm-btn').addEventListener('click', () => this.closeModal(true));
    document.getElementById('confirm-modal').addEventListener('click', (e) => {
      if (e.target.id === 'confirm-modal') this.closeModal(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('confirm-modal').hidden) this.closeModal(false);
    });

    window.addEventListener('hashchange', () => this.navigate(location.hash.slice(1) || 'dashboard', false));
  }

  /** Switches SPA sections and updates breadcrumb, title and active menu item. */
  navigate(view, updateHash = true) {
    const allowed = ['dashboard', 'productos', 'clientes', 'ventas'];
    if (!allowed.includes(view)) view = 'dashboard';
    const labels = { dashboard: 'Dashboard', productos: 'Productos', clientes: 'Clientes', ventas: 'Ventas' };
    document.querySelectorAll('.view').forEach((section) => section.classList.toggle('active', section.id === `view-${view}`));
    document.querySelectorAll('.nav-link').forEach((link) => link.classList.toggle('active', link.dataset.view === view));
    document.getElementById('page-title').textContent = labels[view];
    document.getElementById('breadcrumb-current').textContent = labels[view];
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

  // ==================== HELPERS DE VALIDACIÓN EN LÍNEA Y MODAL ====================

  setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const errEl = document.getElementById(`err-${inputId}`);
    if (input) input.classList.add('input-invalid');
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = false;
    }
  }

  clearFieldError(inputId) {
    const input = document.getElementById(inputId);
    const errEl = document.getElementById(`err-${inputId}`);
    if (input) input.classList.remove('input-invalid');
    if (errEl) {
      errEl.textContent = '';
      errEl.hidden = true;
    }
  }

  clearFormErrors(formId) {
    document.querySelectorAll(`#${formId} input, #${formId} select`).forEach((el) => {
      if (el.id) this.clearFieldError(el.id);
    });
  }

  setButtonBusy(buttonId, busy, busyText, idleText) {
    const btn = document.getElementById(buttonId);
    btn.disabled = busy;
    btn.innerHTML = busy ? `<span class="spin">↻</span> ${busyText}` : idleText;
  }

  openConfirmModal(title, message) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-message').textContent = message;
    const modal = document.getElementById('confirm-modal');
    modal.hidden = false;
    document.getElementById('modal-cancel-btn').focus();
    return new Promise((resolve) => { this.modalResolver = resolve; });
  }

  closeModal(confirmed) {
    document.getElementById('confirm-modal').hidden = true;
    if (this.modalResolver) {
      this.modalResolver(confirmed);
      this.modalResolver = null;
    }
  }

  // ==================== RENDERIZADO DE TABLAS CON BADGES ====================

  createIdBadge(uuid) {
    const span = document.createElement('span');
    span.className = 'id-badge';
    const raw = String(uuid || '—');
    span.textContent = raw.length > 8 ? `#${raw.slice(0, 8)}` : raw;
    span.title = `ID completo: ${raw}`;
    return span;
  }

  createStockBadge(stockValue) {
    const qty = Number(stockValue ?? 0);
    const span = document.createElement('span');
    if (qty <= 0) {
      span.className = 'stock-badge stock-out';
      span.textContent = 'Agotado (0)';
    } else if (qty <= 5) {
      span.className = 'stock-badge stock-low';
      span.textContent = `Bajo (${qty})`;
    } else {
      span.className = 'stock-badge stock-ok';
      span.textContent = `${qty.toLocaleString('es-MX')} uds.`;
    }
    return span;
  }

  renderProducts() {
    const searchVal = document.getElementById('product-search').value.trim().toLowerCase();
    const sortVal = document.getElementById('product-sort').value;
    let rows = filterProducts(this.data.products, '', sortVal);
    if (searchVal) {
      rows = rows.filter((p) =>
        (p.nombre || '').toLowerCase().includes(searchVal) ||
        (p.categoria || '').toLowerCase().includes(searchVal)
      );
    }

    document.getElementById('products-count').textContent = `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('products-body', rows, (item) => [
      this.createIdBadge(item.id_producto),
      item.nombre,
      item.categoria || '—',
      formatCurrency(item.precio),
      this.createStockBadge(item.existencia)
    ], (item) => this.createActionButtons(
      () => this.startEditProduct(item),
      () => this.confirmDeleteProduct(item)
    ), 'No se encontraron productos', 'Intenta con otro término de búsqueda o registra un nuevo artículo.');
  }

  renderClients() {
    const term = document.getElementById('client-search').value.trim().toLowerCase();
    const rows = term
      ? this.data.clients.filter((c) =>
          (c.nombre || '').toLowerCase().includes(term) ||
          (c.correo || '').toLowerCase().includes(term) ||
          (c.telefono || '').toLowerCase().includes(term)
        )
      : this.data.clients;

    document.getElementById('clients-count').textContent = `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('clients-body', rows, (item) => [
      this.createIdBadge(item.id_cliente),
      item.nombre,
      item.correo,
      item.telefono || 'Sin teléfono',
      formatDate(item.fecha_registro)
    ], (item) => this.createActionButtons(
      () => this.startEditClient(item),
      () => this.confirmDeleteClient(item)
    ), 'No se encontraron clientes', 'Verifica los criterios de filtro o da de alta un cliente nuevo.');
  }

  renderSales(sales) {
    document.getElementById('sales-count').textContent = `${sales.length} ${sales.length === 1 ? 'registro' : 'registros'}`;
    this.renderRows('sales-body', sales, (item) => [
      this.createIdBadge(item.id_venta),
      formatDate(item.fecha_venta),
      item.cliente?.nombre || '—',
      item.producto?.nombre || '—',
      `${Number(item.cantidad ?? 0).toLocaleString('es-MX')} uds.`,
      formatCurrency(item.total)
    ], null, 'No hay ventas registradas en este periodo', 'Ajusta el rango de fechas o registra una nueva operación.');
  }

  renderRows(bodyId, rows, columns, actionsBuilder = null, emptyTitle = 'Sin registros', emptyDesc = 'No hay datos disponibles.') {
    const body = document.getElementById(bodyId);
    body.replaceChildren();
    if (!rows.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = body.closest('table').querySelectorAll('thead th').length;
      cell.className = 'empty-cell';
      const box = document.createElement('div');
      box.className = 'empty-state';
      const title = document.createElement('strong');
      title.textContent = emptyTitle;
      const desc = document.createElement('p');
      desc.textContent = emptyDesc;
      box.append(title, desc);
      cell.append(box);
      row.append(cell);
      body.append(row);
      return;
    }
    for (const item of rows) {
      const row = document.createElement('tr');
      for (const value of columns(item)) {
        const cell = document.createElement('td');
        if (value instanceof HTMLElement) cell.append(value);
        else cell.textContent = value == null ? '—' : String(value);
        row.append(cell);
      }
      if (actionsBuilder) {
        const actionCell = document.createElement('td');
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
    editBtn.textContent = '✎ Editar';
    editBtn.addEventListener('click', onEdit);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'button button-danger button-sm';
    deleteBtn.textContent = '✕ Eliminar';
    deleteBtn.addEventListener('click', onDelete);

    wrapper.append(editBtn, deleteBtn);
    return wrapper;
  }

  // ==================== CRUD PRODUCTOS ====================

  async handleProductSubmit(event) {
    event.preventDefault();
    this.clearFormErrors('product-form');
    const id = document.getElementById('product-id').value.trim();
    const nombre = document.getElementById('product-name').value.trim();
    const categoria = document.getElementById('product-category').value.trim();
    const precio = Number(document.getElementById('product-price').value);
    const existenciaRaw = document.getElementById('product-stock').value;
    const existencia = Number(existenciaRaw);

    let hasError = false;
    if (!nombre) { this.setFieldError('product-name', 'Ingresa el nombre del producto.'); hasError = true; }
    if (!categoria) { this.setFieldError('product-category', 'Ingresa una categoría.'); hasError = true; }
    if (!Number.isFinite(precio) || precio <= 0) { this.setFieldError('product-price', 'El precio debe ser mayor a $0.00.'); hasError = true; }
    if (existenciaRaw === '' || !Number.isInteger(existencia) || existencia < 0) {
      this.setFieldError('product-stock', 'La existencia debe ser un entero mayor o igual a 0.');
      hasError = true;
    }
    if (hasError) return;

    this.setButtonBusy('product-submit-btn', true, id ? 'Actualizando...' : 'Guardando...', id ? 'Actualizar producto' : 'Guardar producto');
    try {
      await this.handlers.onSaveProduct(id || null, { nombre, categoria, precio, existencia });
      this.resetProductForm();
      this.showSuccess(id ? 'Producto actualizado correctamente.' : 'Producto registrado en el catálogo.');
    } catch (error) {
      // Se conservan los datos en el formulario ante error de red
      this.showError(error.message);
    } finally {
      this.setButtonBusy('product-submit-btn', false, '', document.getElementById('product-id').value ? 'Actualizar producto' : 'Guardar producto');
    }
  }

  startEditProduct(product) {
    this.clearFormErrors('product-form');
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
    this.clearFormErrors('product-form');
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    document.getElementById('product-form-title').textContent = 'Registrar nuevo producto';
    document.getElementById('product-submit-btn').textContent = 'Guardar producto';
    document.getElementById('product-cancel-btn').hidden = true;
  }

  async confirmDeleteProduct(product) {
    const ok = await this.openConfirmModal(
      'Eliminar producto',
      `¿Confirmas eliminar "${product.nombre}" del catálogo? Si tiene ventas registradas, la operación será bloqueada.`
    );
    if (!ok) return;
    try {
      await this.handlers.onDeleteProduct(product.id_producto);
      if (document.getElementById('product-id').value === product.id_producto) this.resetProductForm();
      this.showSuccess('Producto eliminado correctamente.');
    } catch (error) {
      this.showError(error.message);
    }
  }

  // ==================== CRUD CLIENTES ====================

  async handleClientSubmit(event) {
    event.preventDefault();
    this.clearFormErrors('client-form');
    const id = document.getElementById('client-id').value.trim();
    const nombre = document.getElementById('client-name').value.trim();
    const correo = document.getElementById('client-email').value.trim();
    const telefono = document.getElementById('client-phone').value.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    let hasError = false;
    if (!nombre) { this.setFieldError('client-name', 'El nombre completo es obligatorio.'); hasError = true; }
    if (!correo) { this.setFieldError('client-email', 'El correo electrónico es obligatorio.'); hasError = true; }
    else if (!emailRegex.test(correo)) { this.setFieldError('client-email', 'Formato inválido (ejemplo@dominio.com).'); hasError = true; }
    if (hasError) return;

    this.setButtonBusy('client-submit-btn', true, id ? 'Actualizando...' : 'Guardando...', id ? 'Actualizar cliente' : 'Guardar cliente');
    try {
      await this.handlers.onSaveClient(id || null, { nombre, correo, telefono });
      this.resetClientForm();
      this.showSuccess(id ? 'Datos del cliente actualizados.' : 'Cliente registrado correctamente.');
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.setButtonBusy('client-submit-btn', false, '', document.getElementById('client-id').value ? 'Actualizar cliente' : 'Guardar cliente');
    }
  }

  startEditClient(client) {
    this.clearFormErrors('client-form');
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
    this.clearFormErrors('client-form');
    document.getElementById('client-form').reset();
    document.getElementById('client-id').value = '';
    document.getElementById('client-form-title').textContent = 'Registrar nuevo cliente';
    document.getElementById('client-submit-btn').textContent = 'Guardar cliente';
    document.getElementById('client-cancel-btn').hidden = true;
  }

  async confirmDeleteClient(client) {
    const ok = await this.openConfirmModal(
      'Eliminar cliente',
      `¿Confirmas eliminar al cliente "${client.nombre}"? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    try {
      await this.handlers.onDeleteClient(client.id_cliente);
      if (document.getElementById('client-id').value === client.id_cliente) this.resetClientForm();
      this.showSuccess('Cliente eliminado correctamente.');
    } catch (error) {
      this.showError(error.message);
    }
  }

  // ==================== VENTAS (RPC) ====================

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
    this.clearFormErrors('sale-form');
    const id_cliente = document.getElementById('sale-client').value;
    const id_producto = document.getElementById('sale-product').value;
    const cantidadRaw = document.getElementById('sale-quantity').value;
    const cantidad = Number(cantidadRaw);

    let hasError = false;
    if (!id_cliente) { this.setFieldError('sale-client', 'Selecciona un cliente.'); hasError = true; }
    if (!id_producto) { this.setFieldError('sale-product', 'Selecciona un producto.'); hasError = true; }
    if (cantidadRaw === '' || !Number.isInteger(cantidad) || cantidad <= 0) {
      this.setFieldError('sale-quantity', 'Ingresa una cantidad entera mayor a 0.');
      hasError = true;
    }

    const product = this.data.products.find((p) => p.id_producto === id_producto);
    if (!hasError && product && cantidad > Number(product.existencia)) {
      this.setFieldError('sale-quantity', `Inventario insuficiente (máximo disponible: ${product.existencia}).`);
      hasError = true;
    }
    if (hasError) return;

    this.setButtonBusy('sale-submit-btn', true, 'Procesando venta...', 'Registrar venta');
    try {
      await this.handlers.onRegisterSale({ id_cliente, id_producto, cantidad });
      document.getElementById('sale-form').reset();
      document.getElementById('sale-quantity').value = '1';
      this.updateSalePreview();
      this.showSuccess('Venta registrada e inventario descontado correctamente.');
    } catch (error) {
      // Mantiene cliente, producto y cantidad intactos si hay error de conexión
      this.showError(error.message);
    } finally {
      this.setButtonBusy('sale-submit-btn', false, '', 'Registrar venta');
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
  }

  showSuccess(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.hidden = false;
    notice.className = 'notice notice-success';
  }

  hideError() { this.hideNotice(); }
  hideNotice() { document.getElementById('notice').hidden = true; }

  setConnection(state, message) {
    const el = document.getElementById('connection-status');
    el.className = `connection ${state}`;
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