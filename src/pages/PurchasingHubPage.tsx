import { useState } from 'react';
import { BarChart3, ClipboardList, ShoppingCart } from 'lucide-react';
import { PurchasingPage } from './PurchasingPage';
import { RequisitionsPage } from './RequisitionsPage';
import { PurchasingIntelPage } from './PurchasingIntelPage';

export type PurchasingSubTab = 'orders' | 'requisitions' | 'intel';

export function PurchasingHubPage() {
  const [activeTab, setActiveTab] = useState<PurchasingSubTab>('orders');

  const tabs: { id: PurchasingSubTab; label: string; icon: typeof ShoppingCart }[] = [
    { id: 'orders', label: 'Pedidos & Cotações', icon: ShoppingCart },
    { id: 'requisitions', label: 'Requisições Internas', icon: ClipboardList },
    { id: 'intel', label: 'Preços, Consumo & Fornecedores', icon: BarChart3 }
  ];

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                active
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'orders' && <PurchasingPage />}
      {activeTab === 'requisitions' && (
        <RequisitionsPage onConvertedToPo={() => setActiveTab('orders')} />
      )}
      {activeTab === 'intel' && <PurchasingIntelPage />}
    </div>
  );
}
