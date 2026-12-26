import { ShoppingCart } from 'lucide-react';
import { PurchasingPage } from './PurchasingPage';

export type PurchasingSubTab = 'orders';

export function PurchasingHubPage() {
  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold bg-emerald-500 text-slate-950"
        >
          <ShoppingCart className="w-4 h-4" />
          Pedidos &amp; Cotações
        </button>
      </div>

      <PurchasingPage />
    </div>
  );
}
