import {
  ArrowLeftRight,
  Barcode,
  FileSpreadsheet,
  Landmark,
  Sliders,
  Target,
  TrendingUp
} from 'lucide-react';
import { TransactionsPage } from './TransactionsPage';
import { CashFlowPage } from './CashFlowPage';
import { ReconciliationPage } from './ReconciliationPage';
import { BudgetPage } from './BudgetPage';
import { SimulatorPage } from './SimulatorPage';
import { AccountsPage } from './AccountsPage';
import { BoletosPage } from './BoletosPage';

export type FinanceSubTab =
  | 'transactions'
  | 'cashflow'
  | 'reconciliation'
  | 'boletos'
  | 'budget'
  | 'simulator'
  | 'accounts';

const FINANCE_TABS: Array<{
  id: FinanceSubTab;
  label: string;
  icon: typeof ArrowLeftRight;
}> = [
  { id: 'transactions', label: 'Entradas & Saídas', icon: ArrowLeftRight },
  { id: 'cashflow', label: 'Fluxo de Caixa', icon: TrendingUp },
  { id: 'reconciliation', label: 'Conciliação OFX', icon: FileSpreadsheet },
  { id: 'boletos', label: 'Boletos & DDA', icon: Barcode },
  { id: 'budget', label: 'Orçamento & Aging', icon: Target },
  { id: 'simulator', label: 'Simulador ("E se...")', icon: Sliders },
  { id: 'accounts', label: 'Contas & Cartões', icon: Landmark }
];

export function FinanceHubPage({
  activeSubTab,
  onChangeSubTab
}: {
  activeSubTab: FinanceSubTab;
  onChangeSubTab: (sub: FinanceSubTab) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {FINANCE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
                active
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeSubTab === 'transactions' && <TransactionsPage />}
      {activeSubTab === 'cashflow' && <CashFlowPage />}
      {activeSubTab === 'reconciliation' && <ReconciliationPage />}
      {activeSubTab === 'boletos' && <BoletosPage />}
      {activeSubTab === 'budget' && <BudgetPage />}
      {activeSubTab === 'simulator' && <SimulatorPage />}
      {activeSubTab === 'accounts' && <AccountsPage />}
    </div>
  );
}
