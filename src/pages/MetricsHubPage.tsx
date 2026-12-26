import { useEffect, useMemo, useState } from 'react';
import { BarChart3, LineChart, ShoppingCart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MetricsPage } from './MetricsPage';
import { CommercialMetricsPage } from './CommercialMetricsPage';
import { PurchasingMetricsPage } from './PurchasingMetricsPage';

type MetricsArea = 'financeiro' | 'comercial' | 'compras';

export function MetricsHubPage() {
  const { user } = useAuth();
  const role = user?.role || 'admin';

  const allowedAreas = useMemo<MetricsArea[]>(() => {
    if (role === 'admin') return ['financeiro', 'comercial', 'compras'];
    if (role === 'financeiro') return ['financeiro'];
    if (role === 'comercial') return ['comercial'];
    return ['compras'];
  }, [role]);

  const [area, setArea] = useState<MetricsArea>(allowedAreas[0]);

  useEffect(() => {
    if (!allowedAreas.includes(area)) {
      setArea(allowedAreas[0]);
    }
  }, [allowedAreas, area]);

  const tabMeta: Record<
    MetricsArea,
    { label: string; icon: typeof BarChart3 }
  > = {
    financeiro: { label: 'Financeiro (Status Invest)', icon: BarChart3 },
    comercial: { label: 'Comercial & Unit Economics', icon: LineChart },
    compras: { label: 'Compras & Suprimentos', icon: ShoppingCart }
  };

  return (
    <div className="space-y-6">
      {allowedAreas.length > 1 && (
        <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
          {allowedAreas.map((id) => {
            const Icon = tabMeta[id].icon;
            const active = area === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setArea(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tabMeta[id].label}
              </button>
            );
          })}
        </div>
      )}

      {area === 'financeiro' && <MetricsPage />}
      {area === 'comercial' && <CommercialMetricsPage />}
      {area === 'compras' && <PurchasingMetricsPage />}
    </div>
  );
}
