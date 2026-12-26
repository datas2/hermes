import { ClipboardList, HeartHandshake, LifeBuoy, MapPin } from 'lucide-react';
import { OperationsPage } from './OperationsPage';
import { TicketsPage } from './TicketsPage';
import { CustomerSuccessPage } from './CustomerSuccessPage';
import { OperationsMapPage } from './OperationsMapPage';

export type OperationsSubTab = 'work_orders' | 'tickets' | 'cs' | 'map';

const OP_TABS: Array<{ id: OperationsSubTab; label: string; icon: typeof ClipboardList }> = [
  { id: 'work_orders', label: 'Projetos & OS', icon: ClipboardList },
  { id: 'tickets', label: 'Chamados & SLA', icon: LifeBuoy },
  { id: 'cs', label: 'Sucesso do Cliente (NPS)', icon: HeartHandshake },
  { id: 'map', label: 'Mapa Operacional', icon: MapPin }
];

export function OperationsHubPage({
  activeSubTab,
  onChangeSubTab
}: {
  activeSubTab: OperationsSubTab;
  onChangeSubTab: (sub: OperationsSubTab) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {OP_TABS.map((tab) => {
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

      {activeSubTab === 'work_orders' && <OperationsPage />}
      {activeSubTab === 'tickets' && <TicketsPage />}
      {activeSubTab === 'cs' && <CustomerSuccessPage />}
      {activeSubTab === 'map' && <OperationsMapPage />}
    </div>
  );
}
