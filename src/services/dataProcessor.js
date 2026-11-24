/** Formats numeric amounts as Mexican pesos. */
export function formatCurrency(value) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value) || 0);
}

/** Formats timestamps for consistent display in tables and chart labels. */
export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date);
}

/** Calculates dashboard KPIs and chart-ready series from live records. */
export function processDashboard({ clients, products, sales }) {
  const monthMap = new Map();
  const productMap = new Map();
  let revenue = 0;
  for (const sale of sales) {
    revenue += Number(sale.total) || 0;
    const date = new Date(sale.fecha_venta);
    if (!Number.isNaN(date.getTime())) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric' }).format(date);
      monthMap.set(key, { label, total: (monthMap.get(key)?.total || 0) + (Number(sale.total) || 0) });
    }
    const name = sale.producto?.nombre || 'Producto sin nombre';
    productMap.set(name, (productMap.get(name) || 0) + (Number(sale.cantidad) || 0));
  }
  const categories = new Map();
  for (const product of products) {
    const category = product.categoria || 'Sin categoría';
    categories.set(category, (categories.get(category) || 0) + 1);
  }
  return {
    kpis: { clients: clients.length, products: products.length, sales: sales.length, revenue },
    monthly: [...monthMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, item]) => item),
    categories: [...categories.entries()].map(([label, value]) => ({ label, value })),
    topProducts: [...productMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 5)
  };
}

/** Applies a case-insensitive name search and a selected numeric sort. */
export function filterProducts(products, search, sort) {
  const rows = products.filter((item) => (item.nombre || '').toLocaleLowerCase('es-MX').includes(search.trim().toLocaleLowerCase('es-MX')));
  const [field, direction] = sort.split('-');
  if (field === 'price' || field === 'stock') {
    const key = field === 'price' ? 'precio' : 'existencia';
    rows.sort((a, b) => (Number(a[key]) - Number(b[key])) * (direction === 'desc' ? -1 : 1));
  }
  return rows;
}

/** Filters sales by inclusive local calendar dates. */
export function filterSalesByDate(sales, start, end) {
  return sales.filter((sale) => {
    const date = new Date(sale.fecha_venta);
    if (Number.isNaN(date.getTime())) return false;
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return (!start || day >= start) && (!end || day <= end);
  });
}
