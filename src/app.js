import { SupabaseService } from './services/supabaseService.js';
import { processDashboard, formatCurrency } from './services/dataProcessor.js';
import { ChartsManager } from './components/chartsManager.js';
import { DomController } from './ui/domController.js';

const service = new SupabaseService(window.appConfig);
const charts = new ChartsManager();
const ui = new DomController(refreshData);

/** Fetches live rows, updates all indicators, visualizations and tables. */
async function refreshData() {
  ui.setLoading(true); ui.setConnection('loading', 'Conectando...');
  try {
    const data = await service.loadAll();
    ui.setData(data);
    const dashboard = processDashboard(data);
    document.getElementById('kpi-clients').textContent = dashboard.kpis.clients.toLocaleString('es-MX');
    document.getElementById('kpi-products').textContent = dashboard.kpis.products.toLocaleString('es-MX');
    document.getElementById('kpi-sales').textContent = dashboard.kpis.sales.toLocaleString('es-MX');
    document.getElementById('kpi-revenue').textContent = formatCurrency(dashboard.kpis.revenue);
    charts.render(dashboard);
    ui.setConnection('online', 'Supabase conectado'); ui.setLastUpdated(new Date()); ui.hideError();
  } catch (error) {
    const message = service.explainError(error).message;
    ui.setConnection('error', 'Error de conexión'); ui.showError(message);
  } finally { ui.setLoading(false); }
}

ui.navigate(location.hash.slice(1) || 'dashboard', false);
refreshData();
