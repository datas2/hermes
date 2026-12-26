import { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  HeartPulse,
  Landmark,
  Sparkles,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeTotalCashBalanceCents } from '../lib/cashflow';
import { computeDreSummary } from '../lib/metrics';
import { computeCompanyHealth360 } from '../lib/companyHealth360';
import { loadDemoData } from '../lib/demoSeed';
import {
  addDaysISO,
  currentMonthISO,
  formatBRL,
  formatDateBR,
  formatMonthBR,
  todayISO
} from '../lib/format';
import type { NavTab } from '../components/Layout';

export function DashboardPage({
  onNavigate
}: {
  onNavigate: (tab: NavTab, subTab?: string) => void;
}) {
  const {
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
    financeSettings
  } = useFinanceData();

  const currentMonth = currentMonthISO();
  const today = todayISO();
  const next7Days = addDaysISO(today, 7);

  const totalCashCents = computeTotalCashBalanceCents(accounts, transactions);

  const monthTxs = transactions.filter(
    (t) =>
      t.status !== 'cancelled' &&
      t.type !== 'transfer' &&
      (t.settledDate || t.dueDate).slice(0, 7) === currentMonth
  );

  const incomeRealized = monthTxs
    .filter((t) => t.type === 'income' && t.status === 'settled')
    .reduce((s, t) => s + t.amountCents, 0);
  const incomePending = monthTxs
    .filter((t) => t.type === 'income' && t.status === 'pending')
    .reduce((s, t) => s + t.amountCents, 0);

  const expenseRealized = monthTxs
    .filter((t) => t.type === 'expense' && t.status === 'settled')
    .reduce((s, t) => s + t.amountCents, 0);
  const expensePending = monthTxs
    .filter((t) => t.type === 'expense' && t.status === 'pending')
    .reduce((s, t) => s + t.amountCents, 0);

  const dre = computeDreSummary(transactions, categories, [currentMonth], 'competence');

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

  const upcomingItems = transactions
    .filter(
      (t) =>
        t.status === 'pending' &&
        t.type !== 'transfer' &&
        t.dueDate >= today &&
        t.dueDate <= next7Days
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  const handleLoadDemo = async () => {
    await loadDemoData();
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: 6,
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Cockpit Diário */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-primary-theme">
            Cockpit Diário — {formatMonthBR(currentMonth)}
          </h2>
          <p className="text-base text-secondary-theme">
            Caixa do dia, vencimentos próximos e alertas urgentes de todas as áreas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('metrics')}
            className="inline-flex items-center gap-2 rounded-xl surface-card px-4 py-2 text-base font-semibold text-emerald-400 hover:bg-emerald-500/10"
          >
            <HeartPulse className="w-4 h-4" />
            Saúde 360º: {health360.overallScore}/100
          </button>
          {transactions.length === 0 && (
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2 shadow-lg shadow-emerald-500/20"
            >
              <Sparkles className="w-4 h-4" />
              Carregar Dados Demo
            </button>
          )}
        </div>
      </div>

      {/* 4 KPIs Essenciais do Dia */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Saldo Total em Caixa</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatBRL(totalCashCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {accounts.filter((a) => a.active).length} conta(s) ativa(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Entradas do Mês</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatBRL(incomeRealized)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            A receber: {formatBRL(incomePending)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Saídas do Mês</span>
            <ArrowUpRight className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">
            {formatBRL(expenseRealized)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            A pagar: {formatBRL(expensePending)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Resultado Líquido (DRE)</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <p
            className={`text-2xl font-bold mt-2 ${
              dre.lucroLiquidoCents >= 0 ? 'text-cyan-400' : 'text-rose-400'
            }`}
          >
            {formatBRL(dre.lucroLiquidoCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">Competência atual</p>
        </div>
      </div>

      {/* Central de Alertas + Próximos Vencimentos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Alertas Transversais */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-400" />
              Central de Alertas da Empresa ({health360.dailyAlerts.length})
            </h3>
          </div>

          {health360.dailyAlerts.length === 0 ? (
            <div className="surface-elevated rounded-xl p-5 flex items-center gap-3 text-base text-emerald-400">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Nenhum alerta crítico hoje em Financeiro, Compras, Pessoas, Fiscal ou Operações.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {health360.dailyAlerts.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onNavigate(alert.targetTab, alert.targetSubTab)}
                  className={`w-full text-left surface-elevated rounded-xl p-3.5 border flex items-start justify-between gap-3 transition hover:bg-slate-800/40 ${
                    alert.severity === 'high' ? 'border-rose-500/40' : 'border-amber-500/40'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        alert.severity === 'high' ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    />
                    <div>
                      <div className="font-semibold text-primary-theme text-base">
                        [{alert.area}] {alert.title}
                      </div>
                      <div className="text-secondary-theme text-base">{alert.detail}</div>
                    </div>
                  </div>
                  <span className="text-cyan-400 font-semibold text-base shrink-0">Abrir &rarr;</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Próximos Vencimentos (7 dias) */}
        <div className="surface-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Próximos Vencimentos (7 dias)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('finance', 'transactions')}
              className="text-base text-emerald-400 hover:underline font-medium"
            >
              Ver todos
            </button>
          </div>
          {upcomingItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-muted-theme text-base">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/50 mb-2" />
              Nenhum vencimento pendente nos próximos 7 dias.
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {upcomingItems.map((item) => (
                <div
                  key={item.id}
                  className="surface-elevated rounded-xl p-3 flex items-center justify-between gap-2 text-base"
                >
                  <div className="min-w-0">
                    <p className="text-primary-theme font-medium truncate">{item.description}</p>
                    <p className="text-muted-theme">Vence em {formatDateBR(item.dueDate)}</p>
                  </div>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      item.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {item.type === 'income' ? '+' : '-'} {formatBRL(item.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Atalhos Rápidos */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('finance', 'transactions')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl surface-elevated text-primary-theme font-semibold text-base"
        >
          <Wallet className="w-4 h-4 text-emerald-400" />
          Lançamentos Financeiros
        </button>
        <button
          type="button"
          onClick={() => onNavigate('finance', 'reconciliation')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl surface-elevated text-primary-theme font-semibold text-base"
        >
          <Landmark className="w-4 h-4 text-cyan-400" />
          Conciliação OFX
        </button>
        <button
          type="button"
          onClick={() => onNavigate('metrics')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl surface-elevated text-primary-theme font-semibold text-base"
        >
          <TrendingUp className="w-4 h-4 text-amber-400" />
          Análises &amp; Métricas Completas
        </button>
      </div>
    </div>
  );
}
