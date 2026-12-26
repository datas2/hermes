import { Component, useEffect, useState, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ensureDefaultSeed } from './db/database';
import { Layout, type NavTab } from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { FinanceHubPage, type FinanceSubTab } from './pages/FinanceHubPage';
import { CommercialHubPage, type CommercialSubTab } from './pages/CommercialHubPage';
import { PurchasingHubPage } from './pages/PurchasingHubPage';
import { OperationsHubPage, type OperationsSubTab } from './pages/OperationsHubPage';
import { PeoplePage } from './pages/PeoplePage';
import { FiscalPage } from './pages/FiscalPage';
import { RegistryHubPage, type RegistrySubTab } from './pages/RegistryHubPage';
import { MetricsHubPage } from './pages/MetricsHubPage';
import { SettingsPage } from './pages/SettingsPage';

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
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>('transactions');
  const [commercialSubTab, setCommercialSubTab] = useState<CommercialSubTab>('crm');
  const [operationsSubTab, setOperationsSubTab] = useState<OperationsSubTab>('work_orders');
  const [registrySubTab, setRegistrySubTab] = useState<RegistrySubTab>('partners');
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
      if (!['commercial', 'operations', 'people', 'metrics', 'registry'].includes(activeTab)) {
        setActiveTab('commercial');
      }
    } else if (user?.role === 'operacoes') {
      if (!['operations', 'people', 'metrics', 'registry'].includes(activeTab)) {
        setActiveTab('operations');
      }
    } else if (user?.role === 'compras') {
      if (!['purchasing', 'people', 'metrics', 'registry'].includes(activeTab)) {
        setActiveTab('purchasing');
      }
    } else if (user?.role === 'rh') {
      if (!['dashboard', 'people', 'metrics'].includes(activeTab)) {
        setActiveTab('people');
      }
    } else if (user?.role === 'financeiro') {
      if (['commercial', 'operations', 'purchasing'].includes(activeTab)) {
        setActiveTab('dashboard');
      }
    }
  }, [user, activeTab]);

  const handleNavigate = (tab: NavTab, subTab?: string) => {
    setActiveTab(tab);
    if (tab === 'finance' && subTab) {
      setFinanceSubTab(subTab as FinanceSubTab);
    } else if (tab === 'commercial' && subTab) {
      setCommercialSubTab(subTab as CommercialSubTab);
    } else if (tab === 'operations' && subTab) {
      setOperationsSubTab(subTab as OperationsSubTab);
    } else if (tab === 'registry' && subTab) {
      setRegistrySubTab(subTab as RegistrySubTab);
    }
  };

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
      {activeTab === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {activeTab === 'finance' && (
        <FinanceHubPage activeSubTab={financeSubTab} onChangeSubTab={setFinanceSubTab} />
      )}
      {activeTab === 'commercial' && (
        <CommercialHubPage activeSubTab={commercialSubTab} onChangeSubTab={setCommercialSubTab} />
      )}
      {activeTab === 'operations' && (
        <OperationsHubPage activeSubTab={operationsSubTab} onChangeSubTab={setOperationsSubTab} />
      )}
      {activeTab === 'purchasing' && <PurchasingHubPage />}
      {activeTab === 'people' && <PeoplePage />}
      {activeTab === 'fiscal' && <FiscalPage />}
      {activeTab === 'metrics' && <MetricsHubPage />}
      {activeTab === 'registry' && (
        <RegistryHubPage activeSubTab={registrySubTab} onChangeSubTab={setRegistrySubTab} />
      )}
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
