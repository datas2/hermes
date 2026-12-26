import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  HeartPulse,
  Landmark,
  PieChart as PieIcon,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { buildCashFlowSeries, computeTotalCashBalanceCents } from '../lib/cashflow';
import { computeDreSummary } from '../lib/metrics';
import { computeAgingReport, computePartnerConcentration } from '../lib/mpmeAnalytics';
import { computeBusinessHealth, computeCategoryBreakdown } from '../lib/businessHealth';
import { loadDemoData } from '../lib/demoSeed';
import {
  addDaysISO,
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatDateBR,
  formatMonthBR,
  formatPercent,
  todayISO
} from '../lib/format';
import type { NavTab } from '../components/Layout';

export function DashboardPage({
  onNavigate
}: {
  onNavigate: (tab: NavTab, subTab?: string) => void;
}) {
  const { accounts, categories, transactions, budgets, snapshots, partners, financeSettings } =
    useFinanceData();
  const currentMonth = currentMonthISO();
  const previousMonth = addMonthsISO(`${currentMonth}-01`, -1).slice(0, 7);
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
  const previousDre = computeDreSummary(transactions, categories, [previousMonth], 'competence');
  const aging = computeAgingReport(transactions, partners, today);

  const latestSnapshot =
    snapshots.find((s) => s.month === currentMonth) ||
    snapshots.filter((s) => s.month <= currentMonth).slice(-1)[0];

  const reserveTarget = financeSettings?.emergencyReserveMonths ?? 6;
  const health = computeBusinessHealth({
    dre,
    previousDre,
    cashBalanceCents: totalCashCents,
    emergencyReserveMonths: reserveTarget,
    snapshot: latestSnapshot,
    aging
  });

  const expenseBreakdown = computeCategoryBreakdown(transactions, categories, currentMonth, 'expense').slice(
    0,
    5
  );

  const topClients = computePartnerConcentration(transactions, partners, [currentMonth], 'income');
  const top1Client = topClients[0];

  const monthBudgets = budgets.filter((b) => b.month === currentMonth);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const last6Months = Array.from({ length: 6 }, (_, i) =>
    addMonthsISO(`${currentMonth}-01`, i - 5).slice(0, 7)
  );
  const cashSeries = buildCashFlowSeries(accounts, transactions, last6Months, 'month').map((b) => ({
    name: formatMonthBR(b.period),
    Entradas: b.projectedIncomeCents / 100,
    Saídas: b.projectedExpenseCents / 100,
    Saldo: b.runningProjectedBalanceCents / 100
  }));

  const upcomingPending = transactions
    .filter((t) => t.status === 'pending' && t.type !== 'transfer')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  const handleSettle = async (id: string) => {
    await db.transactions.update(id, {
      status: 'settled',
      settledDate: today,
      updatedAt: new Date().toISOString()
    });
  };

  // Central de Alertas
  const alerts: Array<{
    id: string;
    level: 'risk' | 'attention';
    text: string;
    actionTab: NavTab;
    actionSubTab?: string;
  }> = [];
  const overdueCount = aging.overdueTransactions.length;
  if (overdueCount > 0) {
    alerts.push({
      id: 'overdue',
      level: 'risk',
      text: `${overdueCount} título(s) vencido(s) em aberto aguardando baixa.`,
      actionTab: 'finance',
      actionSubTab: 'budget'
    });
  }

  const dueSoonCount = transactions.filter(
    (t) =>
      t.status === 'pending' &&
      !t.creditCardId &&
      t.dueDate >= today &&
      t.dueDate <= next7Days
  ).length;
  if (dueSoonCount > 0) {
    alerts.push({
      id: 'duesoon',
      level: 'attention',
      text: `${dueSoonCount} lançamento(s) vencem nos próximos 7 dias.`,
      actionTab: 'finance',
      actionSubTab: 'transactions'
    });
  }

  if (health.reserveMonths !== null && health.reserveMonths < reserveTarget) {
    alerts.push({
      id: 'reserve',
      level: health.reserveMonths < 3 ? 'risk' : 'attention',
      text: `Reserva atual cobre ${health.reserveMonths.toFixed(1).replace('.', ',')} meses de despesas (meta: ${reserveTarget} meses).`,
      actionTab: 'metrics'
    });
  }

  for (const b of monthBudgets) {
    const cat = catMap.get(b.categoryId);
    if (cat?.type !== 'expense' || b.targetCents <= 0) continue;
    const spent = transactions
      .filter(
        (t) =>
          t.status !== 'cancelled' &&
          t.categoryId === b.categoryId &&
          t.competenceDate.startsWith(currentMonth)
      )
      .reduce((s, t) => s + t.amountCents, 0);
    if (spent >= b.targetCents * 0.9) {
      alerts.push({
        id: `budget-${b.id}`,
        level: spent > b.targetCents ? 'risk' : 'attention',
        text: `Orçamento de "${cat.name}" atingiu ${Math.round((spent / b.targetCents) * 100)}% do teto.`,
        actionTab: 'finance',
        actionSubTab: 'budget'
      });
    }
  }

  const healthColor =
    health.score >= 80
      ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
      : health.score >= 65
        ? 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10'
        : health.score >= 45
          ? 'text-amber-400 border-amber-500/30 bg-amber-500/10'
          : 'text-rose-400 border-rose-500/30 bg-rose-500/10';

  return (
    <div className="space-y-6">
      {transactions.length === 0 && (
        <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border-emerald-500/30">
          <div>
            <p className="text-base font-semibold text-primary-theme">
              Seu Hermes está vazio — quer testar com dados realistas de uma PME?
            </p>
            <p className="text-base text-secondary-theme">
              Carregue 6 meses de movimentações, snapshots, metas e regras OFX em 1 clique.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDemoData()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Sparkles className="w-4 h-4" />
            Carregar Dados Demo
          </button>
        </div>
      )}

      {/* Saúde do Negócio (Score 0-100) */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center ${healthColor}`}>
              <span className="text-2xl font-extrabold leading-none">{health.score}</span>
              <span className="text-base leading-none mt-0.5">/100</span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-primary-theme flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-emerald-400" />
                Saúde do Negócio — {health.classification}
              </h3>
              <p className="text-base text-secondary-theme">
                Diagnóstico consolidado de {formatMonthBR(currentMonth)} em 5 pilares
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('metrics')}
            className="text-base font-semibold text-cyan-400 hover:underline"
          >
            Abrir Raio-X Completo →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {health.pillars.map((pillar) => {
            const barColor = !pillar.available
              ? 'bg-slate-700'
              : pillar.score >= 75
                ? 'bg-emerald-500'
                : pillar.score >= 50
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
            return (
              <div key={pillar.id} className="surface-elevated rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between text-base">
                  <span className="font-medium text-primary-theme truncate">{pillar.label}</span>
                  <span className="text-muted-theme font-semibold">
                    {pillar.available ? `${pillar.score}` : '—'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${pillar.available ? pillar.score : 0}%` }}
                  />
                </div>
                <p className="text-base text-secondary-theme truncate">{pillar.summary}</p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 text-base">
          {health.insights.map((ins, i) => (
            <span
              key={i}
              className="px-3 py-1.5 rounded-xl surface-elevated text-secondary-theme"
            >
              • {ins}
            </span>
          ))}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="surface-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-base font-semibold text-primary-theme">
            <Bell className="w-4 h-4 text-amber-400" />
            Central de Alertas ({alerts.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {alerts.map((al) => (
              <button
                key={al.id}
                type="button"
                onClick={() => onNavigate(al.actionTab, al.actionSubTab)}
                className={`text-left rounded-xl px-3.5 py-2.5 border flex items-center gap-2.5 text-base transition-colors ${
                  al.level === 'risk'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{al.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards (Caixa & Resultado) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Saldo Disponível</span>
            <Landmark className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">{formatBRL(totalCashCents)}</p>
          <p className="text-base text-muted-theme mt-1">
            {accounts.filter((a) => a.active).length} conta(s) ativa(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Entradas ({formatMonthBR(currentMonth)})</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">{formatBRL(incomeRealized)}</p>
          <p className="text-base text-muted-theme mt-1">
            + {formatBRL(incomePending)} previsto a receber
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Saídas ({formatMonthBR(currentMonth)})</span>
            <ArrowUpRight className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">{formatBRL(expenseRealized)}</p>
          <p className="text-base text-muted-theme mt-1">
            + {formatBRL(expensePending)} previsto a pagar
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>EBITDA ({formatMonthBR(currentMonth)})</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <p
            className={`text-2xl font-bold mt-2 ${
              dre.ebitdaCents >= 0 ? 'text-cyan-400' : 'text-rose-400'
            }`}
          >
            {formatBRL(dre.ebitdaCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Lucro Líq.: {formatBRL(dre.lucroLiquidoCents)}
          </p>
        </div>
      </div>

      {/* KPIs Executivos MPME */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Ponto de Equilíbrio</span>
            <Activity className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-xl font-bold text-primary-theme">
            {health.breakEvenProgress !== null
              ? `${Math.round(health.breakEvenProgress * 100)}% atingido`
              : '—'}
          </p>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                (health.breakEvenProgress || 0) >= 1 ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{
                width: `${Math.min(100, Math.round((health.breakEvenProgress || 0) * 100))}%`
              }}
            />
          </div>
          <p className="text-base text-muted-theme">
            Meta: {health.breakEvenCents !== null ? formatBRL(health.breakEvenCents) : '—'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Reserva / Runway</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-xl font-bold text-primary-theme">
            {health.reserveMonths !== null
              ? `${health.reserveMonths.toFixed(1).replace('.', ',')} meses`
              : '—'}
          </p>
          <p className="text-base text-muted-theme">Meta saudável: {reserveTarget} meses</p>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Margem Líq. &amp; MoM</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-xl font-bold text-primary-theme">
            {formatPercent(health.margemLiquida)}
          </p>
          <p
            className={`text-base ${
              (health.revenueMomGrowth || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            Receita MoM: {formatPercent(health.revenueMomGrowth)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Inadimplência</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-xl font-bold text-rose-400">{formatPercent(aging.defaultRate)}</p>
          <p className="text-base text-muted-theme">
            Em atraso: {formatBRL(aging.totalOverdueReceivableCents)}
          </p>
        </div>
      </div>

      {/* Chart + Upcoming */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-primary-theme">
                Fluxo Mensal (Últimos 6 meses)
              </h3>
              <p className="text-base text-muted-theme">Entradas vs Saídas (Realizado + Previsto)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance', 'cashflow')}
              className="text-base font-medium text-emerald-400 hover:underline"
            >
              Ver fluxo completo
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashSeries}>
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

        <div className="surface-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-primary-theme">Próximos Vencimentos</h3>
              <p className="text-base text-muted-theme">Contas a pagar e receber em aberto</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance', 'transactions')}
              className="text-base font-medium text-emerald-400 hover:underline"
            >
              Gerenciar
            </button>
          </div>

          {upcomingPending.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <Wallet className="w-8 h-8 text-muted-theme mb-2" />
              <p className="text-base text-secondary-theme">Nenhum lançamento pendente.</p>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {upcomingPending.map((tx) => {
                const overdue = tx.dueDate < today;
                return (
                  <div
                    key={tx.id}
                    className="surface-elevated rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-base font-medium text-primary-theme truncate">
                        {tx.description}
                      </p>
                      <p
                        className={`text-base mt-0.5 ${
                          overdue ? 'text-rose-400 font-medium' : 'text-muted-theme'
                        }`}
                      >
                        Venc. {formatDateBR(tx.dueDate)} {overdue ? '(Atrasado)' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-base font-semibold ${
                          tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatBRL(tx.amountCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSettle(tx.id)}
                        title="Dar baixa (liquidar hoje)"
                        className="p-1.5 rounded-lg text-secondary-theme hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Painéis Complementares: Despesas por Categoria, Orçamento e Concentração */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-rose-400" />
              Despesas por Categoria
            </h3>
            <span className="text-base text-muted-theme">{formatMonthBR(currentMonth)}</span>
          </div>

          {expenseBreakdown.length === 0 ? (
            <p className="text-base text-muted-theme py-4">Sem despesas registradas no mês.</p>
          ) : (
            <div className="space-y-3">
              {expenseBreakdown.map((item) => (
                <div key={item.categoryId} className="space-y-1 text-base">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-primary-theme truncate">{item.name}</span>
                    <span className="text-secondary-theme font-semibold whitespace-nowrap">
                      {formatBRL(item.totalCents)} ({formatPercent(item.share, 0)})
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
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-400" />
              Orçamento do Mês
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('finance', 'budget')}
              className="text-base text-emerald-400 hover:underline"
            >
              Detalhes
            </button>
          </div>

          {monthBudgets.length === 0 ? (
            <p className="text-base text-muted-theme py-4">
              Nenhuma meta cadastrada para {formatMonthBR(currentMonth)}.
            </p>
          ) : (
            <div className="space-y-3">
              {monthBudgets.slice(0, 4).map((b) => {
                const cat = catMap.get(b.categoryId);
                const realized = transactions
                  .filter(
                    (t) =>
                      t.status !== 'cancelled' &&
                      t.categoryId === b.categoryId &&
                      t.competenceDate.startsWith(currentMonth)
                  )
                  .reduce((s, t) => s + t.amountCents, 0);
                const pct = b.targetCents > 0 ? realized / b.targetCents : 0;
                const isExpense = cat?.type === 'expense';
                return (
                  <div key={b.id} className="space-y-1 text-base">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-primary-theme truncate">{cat?.name || 'Meta'}</span>
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          isExpense && pct > 1 ? 'text-rose-400' : 'text-cyan-400'
                        }`}
                      >
                        {Math.round(pct * 100)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isExpense && pct > 1 ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Concentração Top 1 Cliente
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('registry', 'partners')}
                className="text-base text-cyan-400 hover:underline"
              >
                Ver ranking
              </button>
            </div>

            {!top1Client ? (
              <p className="text-base text-muted-theme py-4">
                Sem entradas vinculadas a clientes no mês.
              </p>
            ) : (
              <div className="surface-elevated rounded-xl p-4 space-y-1">
                <p className="text-base font-semibold text-primary-theme truncate">
                  {top1Client.partnerName}
                </p>
                <p
                  className={`text-2xl font-bold ${
                    top1Client.share > 0.5 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatPercent(top1Client.share, 1)} da receita
                </p>
                <p className="text-base text-muted-theme">
                  Total no mês: {formatBRL(top1Client.totalCents)}
                </p>
              </div>
            )}
          </div>

          <p className="text-base text-muted-theme">
            {top1Client && top1Client.share > 0.5
              ? 'Atenção: dependência alta (>50%) de um único cliente.'
              : 'Carteira de receita distribuída de forma equilibrada.'}
          </p>
        </div>
      </div>
    </div>
  );
}
