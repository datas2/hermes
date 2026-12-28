import { useEffect, useMemo, useState } from 'react';
import { BarChart3, HeartHandshake, HeartPulse, LineChart, Scale, ShoppingCart, Truck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../db/hooks';
import { resolveEffectiveAccess } from '../lib/accessControl';
import { computeCompanyHealth360 } from '../lib/companyHealth360';
import { todayISO } from '../lib/format';
import { MetricsPage } from './MetricsPage';
import { CommercialMetricsPage } from './CommercialMetricsPage';
import { PurchasingMetricsPage } from './PurchasingMetricsPage';
import { OperationsMetricsPage } from './OperationsMetricsPage';
import { LogisticsMetricsPage } from './LogisticsMetricsPage';
import { PeopleMetricsPage } from './PeopleMetricsPage';
import { FiscalMetricsPage } from './FiscalMetricsPage';
import { CompanyHealthPage } from './CompanyHealthPage';

type MetricsArea =
  | 'saude'
  | 'financeiro'
  | 'comercial'
  | 'operacoes'
  | 'logistica'
  | 'compras'
  | 'pessoas'
  | 'fiscal';

export function MetricsHubPage() {
  const { user } = useAuth();
  const {
    accessPolicies,
    accounts,
    categories,
    costCenters,
    transactions,
    snapshots,
    partners,
    catalogItems,
    deals,
    purchaseOrders,
    purchaseRequisitions,
    workOrders,
    onboardings,
    tickets,
    fieldVisits,
    npsSurveys,
    knowledgeArticles,
    employees,
    payrollRuns,
    leaveRecords,
    taxObligations,
    fiscalInvoices,
    complianceDocs,
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    financeSettings
  } = useFinanceData();
  const effectiveAccess = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  const today = todayISO();
  const health360 = useMemo(
    () =>
      computeCompanyHealth360({
        accounts,
        categories,
        costCenters,
        transactions,
        snapshots,
        partners,
        catalogItems,
        deals,
        purchaseOrders,
        purchaseRequisitions,
        workOrders,
        onboardings,
        tickets,
        visits: fieldVisits,
        npsSurveys,
        knowledgeArticles,
        employees,
        payrollRuns,
        leaveRecords,
        taxObligations,
        fiscalInvoices,
        complianceDocs,
        vehicles,
        maintenancePlans,
        vehicleMaintenances,
        vehicleChecklists,
        vehicleRoutes,
        fuelLogs,
        trafficFines,
        financeSettings,
        todayIso: today
      }),
    [
      accounts,
      categories,
      costCenters,
      transactions,
      snapshots,
      partners,
      catalogItems,
      deals,
      purchaseOrders,
      purchaseRequisitions,
      workOrders,
      onboardings,
      tickets,
      fieldVisits,
      npsSurveys,
      knowledgeArticles,
      employees,
      payrollRuns,
      leaveRecords,
      taxObligations,
      fiscalInvoices,
      complianceDocs,
      vehicles,
      maintenancePlans,
      vehicleMaintenances,
      vehicleChecklists,
      vehicleRoutes,
      fuelLogs,
      trafficFines,
      financeSettings,
      today
    ]
  );
  const pillarMap = useMemo(
    () => new Map(health360.pillars.map((p) => [p.id, p])),
    [health360.pillars]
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
    financeiro: { label: 'Financeiro', icon: BarChart3 },
    comercial: { label: 'Comercial & Unit Economics', icon: LineChart },
    operacoes: { label: 'Operações & CS', icon: HeartHandshake },
    logistica: { label: 'Logística & Frota', icon: Truck },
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
            const areaScore =
              id === 'saude' ? health360.overallScore : pillarMap.get(id)?.score;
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
                {areaScore !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-lg text-base font-bold ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : areaScore >= 75
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : areaScore >= 50
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {areaScore}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {area !== 'saude' && area !== 'comercial' && (() => {
        const pillar = pillarMap.get(area);
        if (!pillar) return null;
        const statusLabel =
          pillar.status === 'saudavel'
            ? 'Saudável'
            : pillar.status === 'atencao'
              ? 'Atenção'
              : 'Crítico';
        const badgeCls =
          pillar.status === 'saudavel'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            : pillar.status === 'atencao'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-400';
        const iconCls =
          pillar.status === 'saudavel'
            ? 'text-emerald-400'
            : pillar.status === 'atencao'
              ? 'text-amber-400'
              : 'text-rose-400';
        return (
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-3">
              <div
                className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center ${badgeCls}`}
              >
                <span className="text-2xl font-extrabold leading-none">{pillar.score}</span>
                <span className="text-base leading-none mt-0.5">/100</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-primary-theme flex items-center gap-2">
                  <HeartPulse className={`w-5 h-5 ${iconCls}`} />
                  Saúde de {pillar.label} — {statusLabel}
                </h3>
                <p className="text-base text-secondary-theme">
                  {pillar.headline} • {pillar.detail}
                </p>
              </div>
            </div>
            <span className="text-base text-muted-theme">
              Peso na Saúde 360º: {pillar.weightPct}%
            </span>
          </div>
        );
      })()}

      {area === 'saude' && <CompanyHealthPage />}
      {area === 'financeiro' && <MetricsPage />}
      {area === 'comercial' && <CommercialMetricsPage />}
      {area === 'operacoes' && <OperationsMetricsPage />}
      {area === 'logistica' && <LogisticsMetricsPage />}
      {area === 'compras' && <PurchasingMetricsPage />}
      {area === 'pessoas' && <PeopleMetricsPage />}
      {area === 'fiscal' && <FiscalMetricsPage />}
    </div>
  );
}
