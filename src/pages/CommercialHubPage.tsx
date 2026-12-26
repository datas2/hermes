import { Briefcase, FileCheck2 } from 'lucide-react';
import { CrmPage } from './CrmPage';
import { ContractsPage } from './ContractsPage';

export type CommercialSubTab = 'crm' | 'contracts';

const COMMERCIAL_TABS: Array<{
  id: CommercialSubTab;
  label: string;
  icon: typeof Briefcase;
}> = [
  { id: 'crm', label: 'Funil CRM & Propostas', icon: Briefcase },
  { id: 'contracts', label: 'Contratos & Churn', icon: FileCheck2 }
];

export function CommercialHubPage({
  activeSubTab,
  onChangeSubTab
}: {
  activeSubTab: CommercialSubTab;
  onChangeSubTab: (sub: CommercialSubTab) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {COMMERCIAL_TABS.map((tab) => {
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

      {activeSubTab === 'crm' && <CrmPage />}
      {activeSubTab === 'contracts' && <ContractsPage />}
    </div>
  );
}
