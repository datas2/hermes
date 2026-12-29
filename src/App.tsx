import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { db, ensureDefaultSeed } from './db/database';
import { hydrateFromPostgres, setDemoStorageMode } from './db/postgresSync';
import { resolveEffectiveAccess } from './lib/accessControl';
import { Layout, type NavTab } from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { DriverChecklistPortal } from './components/DriverChecklistPortal';
import { DemoFloatingWidget } from './components/DemoFloatingWidget';
import { DashboardPage } from './pages/DashboardPage';
import { FinanceHubPage, type FinanceSubTab } from './pages/FinanceHubPage';
import { CommercialHubPage, type CommercialSubTab } from './pages/CommercialHubPage';
import { PurchasingHubPage } from './pages/PurchasingHubPage';
import { OperationsHubPage, type OperationsSubTab } from './pages/OperationsHubPage';
import { LogisticsPage } from './pages/LogisticsPage';
import { PeoplePage } from './pages/PeoplePage';
import { FiscalPage } from './pages/FiscalPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { RegistryHubPage, type RegistrySubTab } from './pages/RegistryHubPage';
import { MetricsHubPage } from './pages/MetricsHubPage';
import { AuditPage } from './pages/AuditPage';
import { DocsPage } from './pages/DocsPage';
import { SettingsPage } from './pages/SettingsPage';
import { installDexieAuditHooks, setCurrentAuditActor } from './lib/auditLogger';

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
  const { user, loading, health, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>('transactions');
  const [commercialSubTab, setCommercialSubTab] = useState<CommercialSubTab>('crm');
  const [operationsSubTab, setOperationsSubTab] = useState<OperationsSubTab>('work_orders');
  const [registrySubTab, setRegistrySubTab] = useState<RegistrySubTab>('partners');
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [driverPortalOpen, setDriverPortalOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('portal') === 'motorista';
  });
  const employees = useLiveQuery(() => db.employees.toArray(), [], []);
  const accessPolicies = useLiveQuery(() => db.accessPolicies.toArray(), [], []);
  const financeSettings = useLiveQuery(() => db.financeSettings.get('default'), [], undefined);
  const effectiveAccess = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  useEffect(() => {
    const minutes = financeSettings?.inactivityTimeoutMinutes ?? 0;
    if (!user || minutes <= 0) return;

    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void logout();
      }, minutes * 60_000);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, financeSettings?.inactivityTimeoutMinutes, logout]);

  useEffect(() => {
    installDexieAuditHooks();
    ensureDefaultSeed()
      .then(() => setSeeded(true))
      .catch((err) => {
        setSeedError(err instanceof Error ? err.message : 'Erro ao inicializar banco local.');
      });
  }, []);

  useEffect(() => {
    setCurrentAuditActor(user?.email);
    if (!user) return;
    if (health?.storageMode === 'postgres') {
      void hydrateFromPostgres();
    } else {
      setDemoStorageMode();
    }
  }, [user, health?.storageMode]);

  useEffect(() => {
    if (!user || effectiveAccess.allowedModules.length === 0) return;
    if (!effectiveAccess.allowedModules.includes(activeTab)) {
      setActiveTab(effectiveAccess.allowedModules[0]);
    }
  }, [user, effectiveAccess, activeTab]);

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

  const driverPortalEnabled = financeSettings?.enableDriverChecklistPortal !== false;

  if (!user) {
    if (driverPortalOpen) {
      return (
        <>
          {driverPortalEnabled ? (
            <DriverChecklistPortal
              onBackToLogin={() => {
                setDriverPortalOpen(false);
                if (
                  typeof window !== 'undefined' &&
                  window.location.search.includes('portal=motorista')
                ) {
                  window.history.replaceState({}, '', window.location.pathname);
                }
              }}
            />
          ) : (
            <div className="min-h-screen flex items-center justify-center p-6">
              <div className="surface-card max-w-md rounded-2xl p-6 text-center space-y-3 text-base">
                <p className="font-semibold text-primary-theme">
                  Portal do Motorista desativado pelo Administrador.
                </p>
                <button
                  type="button"
                  onClick={() => setDriverPortalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                >
                  Voltar ao Login
                </button>
              </div>
            </div>
          )}
          <DemoFloatingWidget />
        </>
      );
    }
    return (
      <>
        <LoginPage
          onOpenDriverPortal={() => setDriverPortalOpen(true)}
          driverPortalEnabled={driverPortalEnabled}
        />
        <DemoFloatingWidget />
      </>
    );
  }

  return (
    <>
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
      {activeTab === 'logistics' && <LogisticsPage />}
      {activeTab === 'purchasing' && <PurchasingHubPage />}
      {activeTab === 'people' && <PeoplePage />}
      {activeTab === 'fiscal' && <FiscalPage />}
      {activeTab === 'documents' && <DocumentsPage />}
      {activeTab === 'metrics' && <MetricsHubPage />}
      {activeTab === 'registry' && (
        <RegistryHubPage activeSubTab={registrySubTab} onChangeSubTab={setRegistrySubTab} />
      )}
      {activeTab === 'audit' && <AuditPage />}
      {activeTab === 'settings' && <SettingsPage />}
      {activeTab === 'help' && <DocsPage onNavigate={handleNavigate} />}
    </Layout>
    <DemoFloatingWidget />
    </>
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
