import { useEffect, useMemo, useState } from 'react';
import { BarChart3, HeartHandshake, HeartPulse, LineChart, Scale, ShoppingCart, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../db/hooks';
import { resolveEffectiveAccess } from '../lib/accessControl';
import { MetricsPage } from './MetricsPage';
import { CommercialMetricsPage } from './CommercialMetricsPage';
import { PurchasingMetricsPage } from './PurchasingMetricsPage';
import { OperationsMetricsPage } from './OperationsMetricsPage';
import { PeopleMetricsPage } from './PeopleMetricsPage';
import { FiscalMetricsPage } from './FiscalMetricsPage';
import { CompanyHealthPage } from './CompanyHealthPage';

type MetricsArea =
  | 'saude'
  | 'financeiro'
  | 'comercial'
  | 'operacoes'
  | 'compras'
  | 'pessoas'
  | 'fiscal';

export function MetricsHubPage() {
  const { user } = useAuth();
  const { accessPolicies, employees } = useFinanceData();
  const effectiveAccess = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  const allowedAreas = useMemo<MetricsArea[]>(
    () => (effectiveAccess.allowedMetrics.length > 0 ? effectiveAccess.allowedMetrics : ['financeiro']),
    [effectiveAccess.allowedMetrics]
  );

  const [area, setArea] = useState<MetricsArea>(allowedAreas[0]);

  useEffect(() => {
    if (!allowedAreas.includes(area)) {
      setArea(allowedAreas[0]);
    }
  }, [allowedAreas, area]);

  const tabMeta: Record<MetricsArea, { label: string; icon: typeof BarChart3 }> = {
    saude: { label: 'Saúde 360º', icon: HeartPulse },
    financeiro: { label: 'Financeiro (Status Invest)', icon: BarChart3 },
    comercial: { label: 'Comercial & Unit Economics', icon: LineChart },
    operacoes: { label: 'Operações & CS', icon: HeartHandshake },
    compras: { label: 'Compras & Suprimentos', icon: ShoppingCart },
    pessoas: { label: 'Pessoas & Folha', icon: Users },
    fiscal: { label: 'Fiscal & Tributário', icon: Scale }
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

      {area === 'saude' && <CompanyHealthPage />}
      {area === 'financeiro' && <MetricsPage />}
      {area === 'comercial' && <CommercialMetricsPage />}
      {area === 'operacoes' && <OperationsMetricsPage />}
      {area === 'compras' && <PurchasingMetricsPage />}
      {area === 'pessoas' && <PeopleMetricsPage />}
      {area === 'fiscal' && <FiscalMetricsPage />}
    </div>
  );
}
