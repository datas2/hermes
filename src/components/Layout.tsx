import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  TrendingUp,
  FileSpreadsheet,
  BarChart3,
  Briefcase,
  Boxes,
  FileCheck2,
  Landmark,
  Settings,
  ShoppingCart,
  Sliders,
  Target,
  Users,
  Sun,
  Moon,
  LogOut,
  Download,
  HardDrive,
  Menu,
  X,
  Smartphone
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { exportBackupJson } from '../db/database';

export type NavTab =
  | 'dashboard'
  | 'transactions'
  | 'cashflow'
  | 'reconciliation'
  | 'metrics'
  | 'simulator'
  | 'budget'
  | 'crm'
  | 'catalog'
  | 'contracts'
  | 'purchasing'
  | 'partners'
  | 'accounts'
  | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'admin' | 'financeiro' | 'comercial' | 'compras'>;
}> = [
  { id: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard, roles: ['admin', 'financeiro'] },
  { id: 'transactions', label: 'Entradas & Saídas', icon: ArrowLeftRight, roles: ['admin', 'financeiro'] },
  { id: 'cashflow', label: 'Fluxo de Caixa', icon: TrendingUp, roles: ['admin', 'financeiro'] },
  { id: 'reconciliation', label: 'Conciliação OFX', icon: FileSpreadsheet, roles: ['admin', 'financeiro'] },
  { id: 'simulator', label: 'Simulador ("E se...")', icon: Sliders, roles: ['admin', 'financeiro'] },
  { id: 'budget', label: 'Orçamento & Aging', icon: Target, roles: ['admin', 'financeiro'] },
  { id: 'accounts', label: 'Contas & Cartões', icon: Landmark, roles: ['admin', 'financeiro'] },
  { id: 'crm', label: 'Funil CRM & Propostas', icon: Briefcase, roles: ['admin', 'comercial'] },
  { id: 'contracts', label: 'Contratos & Churn', icon: FileCheck2, roles: ['admin', 'comercial'] },
  { id: 'purchasing', label: 'Compras & Cotações', icon: ShoppingCart, roles: ['admin', 'compras'] },
  { id: 'catalog', label: 'Catálogo & Estoque', icon: Boxes, roles: ['admin', 'comercial', 'compras'] },
  { id: 'metrics', label: 'Métricas', icon: BarChart3, roles: ['admin', 'financeiro', 'comercial', 'compras'] },
  { id: 'partners', label: 'Parceiros (Clientes/Forn.)', icon: Users, roles: ['admin', 'financeiro', 'comercial', 'compras'] },
  { id: 'settings', label: 'Configurações', icon: Settings, roles: ['admin', 'financeiro'] }
];

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPersistenceBanner, setShowPersistenceBanner] = useState(
    () => localStorage.getItem('hermes_hide_persistence_banner') !== '1'
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleQuickBackup = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hermes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const roleBadgeColor =
    user?.role === 'admin'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : user?.role === 'financeiro'
        ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
        : user?.role === 'compras'
          ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
          : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Sidebar Desktop + Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 surface-card border-r border-theme flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-theme">
          <div className="flex items-center gap-3">
            <img src="/icons/hermes-icon.svg" alt="Hermes" className="w-9 h-9 rounded-xl" />
            <div>
              <span className="font-bold text-lg tracking-tight text-primary-theme block leading-none">
                Hermes
              </span>
              <span className="text-base text-muted-theme">
                {user?.role === 'comercial'
                  ? 'Comercial'
                  : user?.role === 'compras'
                    ? 'Compras'
                    : 'Gestão'}{' '}
                • {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v0.8.0'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-secondary-theme"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.filter((item) => !user || item.roles.includes(user.role)).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-base font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs'
                    : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-theme space-y-2">
          {installPrompt && (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-base font-semibold hover:bg-cyan-500/25 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              Instalar App (PWA)
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleQuickBackup()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl surface-elevated text-base font-medium text-secondary-theme hover:text-primary-theme transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Backup (.json)
          </button>

          {user && (
            <div className="flex items-center justify-between gap-2 pt-2 px-1">
              <div className="min-w-0">
                <p className="text-base font-medium text-primary-theme truncate">{user.name}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`text-base uppercase font-semibold px-1.5 py-0.5 rounded border ${roleBadgeColor}`}
                  >
                    {user.role}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="p-2 rounded-lg text-secondary-theme hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                title="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="surface-card border-b border-theme px-4 lg:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg surface-elevated text-secondary-theme"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base font-semibold text-primary-theme">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-base text-muted-theme px-2.5 py-1 rounded-lg surface-elevated">
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              Banco Local (IndexedDB)
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl surface-elevated text-secondary-theme hover:text-primary-theme transition-colors"
              title={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {showPersistenceBanner && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 lg:px-6 py-2 flex items-center justify-between gap-3 text-base text-amber-300">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                <strong>Modo Local-First:</strong> seus dados financeiros ficam salvos apenas neste
                navegador. Faça backups periódicos em <code className="font-mono">.json</code>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('hermes_hide_persistence_banner', '1');
                setShowPersistenceBanner(false);
              }}
              className="text-amber-400 hover:underline shrink-0 font-medium"
            >
              Entendi
            </button>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
