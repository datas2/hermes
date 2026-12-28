import { useMemo } from 'react';
import {
  AlertTriangle,
  Clock,
  HeartPulse,
  PieChart as PieIcon,
  ShieldCheck,
  Target,
  TrendingUp,
  Users
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useFinanceData } from '../db/hooks';
import { buildCashFlowSeries, computeTotalCashBalanceCents } from '../lib/cashflow';
import { computeCategoryBreakdown } from '../lib/businessHealth';
import { computeCompanyHealth360 } from '../lib/companyHealth360';
import { computeAgingReport, computePartnerConcentration } from '../lib/mpmeAnalytics';
import { computeDreSummary } from '../lib/metrics';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatMonthBR,
  formatPercent,
  todayISO
} from '../lib/format';

export function CompanyHealthPage() {
  const {
    accounts,
    categories,
    costCenters,
    transactions,
    budgets,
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

  const currentMonth = currentMonthISO();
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
      financeSettings,
      today
    ]
  );

  const aging = useMemo(
    () => computeAgingReport(transactions, partners, today),
    [transactions, partners, today]
  );

  const totalCashCents = useMemo(
    () => computeTotalCashBalanceCents(accounts, transactions),
    [accounts, transactions]
  );

  const last6Months = Array.from({ length: 6 }, (_, i) =>
    addMonthsISO(`${currentMonth}-01`, i - 5).slice(0, 7)
  );
  const cashFlowSeries = useMemo(
    () => buildCashFlowSeries(accounts, transactions, last6Months, 'month'),
    [accounts, transactions, last6Months]
  );
  const chartData = cashFlowSeries.map((pt) => ({
    name: formatMonthBR(pt.period),
    Entradas: pt.realizedIncomeCents / 100,
    Saídas: pt.realizedExpenseCents / 100
  }));

  const dre = useMemo(
    () => computeDreSummary(transactions, categories, [currentMonth], 'competence'),
    [transactions, categories, currentMonth]
  );
  const burnRateCents = Math.max(0, -dre.lucroLiquidoCents);
  const runwayMonths = burnRateCents > 0 ? totalCashCents / burnRateCents : null;

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(transactions, categories, currentMonth),
    [transactions, categories, currentMonth]
  );

  const monthBudgets = budgets.filter((b) => b.month === currentMonth);
  const budgetComparison = monthBudgets.map((b) => {
    const cat = categories.find((c) => c.id === b.categoryId);
    const actualCents = transactions
      .filter(
        (t) =>
          t.status !== 'cancelled' &&
          t.type === 'expense' &&
          t.categoryId === b.categoryId &&
          t.competenceDate.slice(0, 7) === currentMonth
      )
      .reduce((s, t) => s + t.amountCents, 0);
    return {
      id: b.id,
      categoryName: cat?.name || 'Categoria',
      plannedCents: b.targetCents,
      actualCents,
      usagePct: b.targetCents > 0 ? actualCents / b.targetCents : 0
    };
  });

  const clientConcentration = useMemo(
    () => computePartnerConcentration(transactions, partners, [currentMonth], 'income'),
    [transactions, partners, currentMonth]
  );

  const { businessHealth: health } = health360;

  return (
    <div className="space-y-6">
      {/* Score 360 da Empresa */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 flex items-center justify-center">
              <HeartPulse className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-primary-theme">
                Saúde da Empresa 360º (Score {health360.overallScore}/100)
              </h2>
              <p className="text-base text-secondary-theme">
                Consolidação ponderada dos 6 pilares: Financeiro, Comercial, Operações/CS, Compras, Pessoas e Fiscal.
              </p>
            </div>
          </div>

          <span
            className={`px-4 py-1.5 rounded-full text-base font-bold ${
              health360.overallStatus === 'saudavel'
                ? 'bg-emerald-500/20 text-emerald-400'
                : health360.overallStatus === 'atencao'
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'bg-rose-500/20 text-rose-400'
            }`}
          >
            {health360.overallStatus === 'saudavel'
              ? 'Empresa Saudável'
              : health360.overallStatus === 'atencao'
                ? 'Atenção Moderada'
                : 'Risco Crítico'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {health360.pillars.map((pillar) => (
            <div
              key={pillar.id}
              className={`surface-elevated rounded-xl p-4 border space-y-1.5 ${
                pillar.status === 'saudavel'
                  ? 'border-emerald-500/30'
                  : pillar.status === 'atencao'
                    ? 'border-amber-500/30'
                    : 'border-rose-500/40'
              }`}
            >
              <div className="flex items-center justify-between text-base">
                <span className="font-semibold text-primary-theme">
                  {pillar.label} ({pillar.weightPct}%)
                </span>
                <span
                  className={`font-bold ${
                    pillar.status === 'saudavel'
                      ? 'text-emerald-400'
                      : pillar.status === 'atencao'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {pillar.score}/100
                </span>
              </div>
              <div className="text-base font-medium text-primary-theme">{pillar.headline}</div>
              <div className="text-base text-secondary-theme">{pillar.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KPIs Executivos MPME & Ciclo Financeiro */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Runway (Fôlego)</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {runwayMonths !== null
              ? `${runwayMonths.toFixed(1)} meses`
              : totalCashCents > 0
                ? 'Sem queima'
                : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Meses de caixa disponível</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Burn Rate Mensal</span>
            <TrendingUp className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {burnRateCents > 0 ? formatBRL(burnRateCents) : 'R$ 0,00'}
          </p>
          <p className="text-base text-muted-theme mt-1">Queima operacional</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Ponto de Equilíbrio</span>
            <Target className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {health.breakEvenCents !== null
              ? formatBRL(health.breakEvenCents)
              : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Receita mínima mensal</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Ciclo Financeiro</span>
            <Clock className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {health360.cashCycleDays !== null ? `${health360.cashCycleDays} dias` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            PMR {health360.pmrDays ?? '—'}d • PMP {health360.pmpDays ?? '—'}d
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Inadimplência (Aging)</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-1.5">
            {formatBRL(aging.totalOverdueReceivableCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">A receber vencido</p>
        </div>
      </div>

      {/* Gráfico 6M Entradas vs Saídas */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h3 className="text-lg font-semibold text-primary-theme">
          Evolução Financeira (Últimos 6 Meses)
        </h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={16} />
              <YAxis
                stroke="#94a3b8"
                fontSize={16}
                tickFormatter={(v) => formatCompactBRL(Number(v) * 100)}
              />
              <Tooltip
                formatter={(value) => formatBRL(Math.round(Number(value) * 100))}
                contentStyle={{
                  backgroundColor: '#111827',
                  borderColor: '#1f2937',
                  borderRadius: '12px',
                  fontSize: '16px',
                  color: '#f8fafc'
                }}
              />
              <Legend />
              <Bar dataKey="Entradas" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Saídas" fill="#f43f5e" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Despesas por Categoria, Orçamento & Concentração */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <PieIcon className="w-5 h-5 text-cyan-400" />
            Despesas por Categoria ({formatMonthBR(currentMonth)})
          </h3>
          {categoryBreakdown.length === 0 ? (
            <p className="text-base text-secondary-theme">Sem despesas no mês atual.</p>
          ) : (
            <div className="space-y-2.5">
              {categoryBreakdown.slice(0, 5).map((item) => (
                <div key={item.categoryId} className="space-y-1 text-base">
                  <div className="flex justify-between">
                    <span className="text-primary-theme truncate">{item.name}</span>
                    <span className="text-secondary-theme font-semibold">
                      {formatBRL(item.totalCents)} ({formatPercent(item.share, 1)})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.round(item.share * 100)}%`,
                        backgroundColor: item.color
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <Target className="w-5 h-5 text-amber-400" />
            Orçamento vs. Realizado
          </h3>
          {budgetComparison.length === 0 ? (
            <p className="text-base text-secondary-theme">
              Nenhuma meta de orçamento definida para este mês.
            </p>
          ) : (
            <div className="space-y-2.5">
              {budgetComparison.slice(0, 5).map((b) => (
                <div key={b.id} className="space-y-1 text-base">
                  <div className="flex justify-between">
                    <span className="text-primary-theme truncate">{b.categoryName}</span>
                    <span
                      className={`font-semibold ${
                        b.usagePct > 1 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatBRL(b.actualCents)} / {formatBRL(b.plannedCents)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        b.usagePct > 1 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.round(b.usagePct * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-400" />
            Concentração de Receita (Top Clientes)
          </h3>
          {clientConcentration.length === 0 ? (
            <p className="text-base text-secondary-theme">Sem receitas vinculadas a clientes no mês.</p>
          ) : (
            <div className="space-y-2.5">
              {clientConcentration.slice(0, 5).map((c) => (
                <div
                  key={c.partnerId}
                  className="surface-elevated rounded-xl px-3.5 py-2.5 flex justify-between text-base"
                >
                  <span className="text-primary-theme truncate">{c.partnerName}</span>
                  <span className="text-cyan-400 font-semibold">
                    {formatPercent(c.share, 1)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
