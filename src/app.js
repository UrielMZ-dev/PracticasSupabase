import { SupabaseService } from './services/supabaseService.js';
import { processDashboard, formatCurrency } from './services/dataProcessor.js';
import { ChartsManager } from './components/chartsManager.js';
import { DomController } from './ui/domController.js';

const service = new SupabaseService(window.appConfig);
const charts = new ChartsManager();

const ui = new DomController({
  onRefresh: () => refreshData(true),

  onSaveProduct: async (id, payload) => {
    if (id) await service.updateProduct(id, payload);
    else await service.createProduct(payload);
    await refreshData(false);
  },

  onDeleteProduct: async (id) => {
    await service.deleteProduct(id);
    await refreshData(false);
  },

  onSaveClient: async (id, payload) => {
    if (id) await service.updateClient(id, payload);
    else await service.createClient(payload);
    await refreshData(false);
  },

  onDeleteClient: async (id) => {
    await service.deleteClient(id);
    await refreshData(false);
  },

  onRegisterSale: async (payload) => {
    await service.registerSaleRPC(payload);
    await refreshData(false);
  }
});

/** Fetches live rows, updates all indicators, visualizations and tables. */
async function refreshData(clearBanner = true) {
  ui.setLoading(true);
  ui.setConnection('loading', 'Conectando...');
  try {
    const data = await service.loadAll();
    ui.setData(data);
    const dashboard = processDashboard(data);
    document.getElementById('kpi-clients').textContent = dashboard.kpis.clients.toLocaleString('es-MX');
    document.getElementById('kpi-products').textContent = dashboard.kpis.products.toLocaleString('es-MX');
    document.getElementById('kpi-sales').textContent = dashboard.kpis.sales.toLocaleString('es-MX');
    document.getElementById('kpi-revenue').textContent = formatCurrency(dashboard.kpis.revenue);
    charts.render(dashboard);
    ui.setConnection('online', 'Supabase conectado');
    ui.setLastUpdated(new Date());
    if (clearBanner) ui.hideError();
  } catch (error) {
    const message = service.explainError(error).message;
    ui.setConnection('error', 'Error de conexión');
    ui.showError(message);
  } finally {
    ui.setLoading(false);
  }
}

ui.navigate(location.hash.slice(1) || 'dashboard', false);
refreshData(true);