import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ensureDefaultSeed } from './db/database';
import { Layout, type NavTab } from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { CashFlowPage } from './pages/CashFlowPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { MetricsPage } from './pages/MetricsPage';
import { AccountsPage } from './pages/AccountsPage';
import { SettingsPage } from './pages/SettingsPage';
import { PartnersPage } from './pages/PartnersPage';
import { BudgetPage } from './pages/BudgetPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { CrmPage } from './pages/CrmPage';
import { CatalogPage } from './pages/CatalogPage';
import { CommercialMetricsPage } from './pages/CommercialMetricsPage';
import { ContractsPage } from './pages/ContractsPage';

function HermesShell() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    ensureDefaultSeed().then(() => setSeeded(true));
  }, []);

  useEffect(() => {
    if (user?.role === 'comercial') {
      if (!['crm', 'catalog', 'contracts', 'commercial_metrics', 'partners'].includes(activeTab)) {
        setActiveTab('crm');
      }
    } else if (user?.role === 'financeiro') {
      if (['crm', 'catalog', 'contracts', 'commercial_metrics'].includes(activeTab)) {
        setActiveTab('dashboard');
      }
    }
  }, [user, activeTab]);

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
      {activeTab === 'metrics' && <MetricsPage />}
      {activeTab === 'simulator' && <SimulatorPage />}
      {activeTab === 'budget' && <BudgetPage />}
      {activeTab === 'crm' && <CrmPage />}
      {activeTab === 'catalog' && <CatalogPage />}
      {activeTab === 'contracts' && <ContractsPage />}
      {activeTab === 'commercial_metrics' && <CommercialMetricsPage />}
      {activeTab === 'partners' && <PartnersPage />}
      {activeTab === 'accounts' && <AccountsPage />}
      {activeTab === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HermesShell />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
