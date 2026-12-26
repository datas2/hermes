import { Component, useEffect, useState, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ensureDefaultSeed } from './db/database';
import { Layout, type NavTab } from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { CashFlowPage } from './pages/CashFlowPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { MetricsHubPage } from './pages/MetricsHubPage';
import { AccountsPage } from './pages/AccountsPage';
import { SettingsPage } from './pages/SettingsPage';
import { PartnersPage } from './pages/PartnersPage';
import { BudgetPage } from './pages/BudgetPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { CrmPage } from './pages/CrmPage';
import { CatalogPage } from './pages/CatalogPage';
import { ContractsPage } from './pages/ContractsPage';
import { PurchasingPage } from './pages/PurchasingPage';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="surface-card max-w-lg w-full rounded-2xl p-6 space-y-4 border-rose-500/30">
            <h2 className="text-lg font-bold text-rose-400">Erro inesperado na interface</h2>
            <p className="text-base text-secondary-theme font-mono break-all">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function HermesShell() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    ensureDefaultSeed()
      .then(() => setSeeded(true))
      .catch((err) => {
        setSeedError(err instanceof Error ? err.message : 'Erro ao inicializar banco local.');
      });
  }, []);

  useEffect(() => {
    if (user?.role === 'comercial') {
      if (!['crm', 'catalog', 'contracts', 'metrics', 'partners'].includes(activeTab)) {
        setActiveTab('crm');
      }
    } else if (user?.role === 'compras') {
      if (!['purchasing', 'catalog', 'metrics', 'partners'].includes(activeTab)) {
        setActiveTab('purchasing');
      }
    } else if (user?.role === 'financeiro') {
      if (['crm', 'catalog', 'contracts', 'purchasing'].includes(activeTab)) {
        setActiveTab('dashboard');
      }
    }
  }, [user, activeTab]);

  if (seedError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card max-w-lg w-full rounded-2xl p-6 space-y-4 border-rose-500/30">
          <h2 className="text-lg font-bold text-rose-400">Erro no Banco Local (IndexedDB)</h2>
          <p className="text-base text-secondary-theme font-mono break-all">{seedError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
          >
            Recarregar
          </button>
        </div>
      </div>
    );
  }

  if (loading || !seeded) {
    return (
      <div className="min-h-screen flex items-center justify-center text-base text-secondary-theme">
        Carregando Hermes...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'transactions' && <TransactionsPage />}
      {activeTab === 'cashflow' && <CashFlowPage />}
      {activeTab === 'reconciliation' && <ReconciliationPage />}
      {activeTab === 'metrics' && <MetricsHubPage />}
      {activeTab === 'simulator' && <SimulatorPage />}
      {activeTab === 'budget' && <BudgetPage />}
      {activeTab === 'crm' && <CrmPage />}
      {activeTab === 'catalog' && <CatalogPage />}
      {activeTab === 'contracts' && <ContractsPage />}
      {activeTab === 'purchasing' && <PurchasingPage />}
      {activeTab === 'partners' && <PartnersPage />}
      {activeTab === 'accounts' && <AccountsPage />}
      {activeTab === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <HermesShell />
        </AuthProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
