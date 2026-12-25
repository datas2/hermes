import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  TrendingUp,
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
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatDateBR,
  formatMonthBR,
  todayISO
} from '../lib/format';
import type { NavTab } from '../components/Layout';

export function DashboardPage({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { accounts, categories, transactions } = useFinanceData();
  const currentMonth = currentMonthISO();
  const today = todayISO();

  const totalCashCents = computeTotalCashBalanceCents(accounts, transactions);

  const monthTxs = transactions.filter(
    (t) =>
      t.status !== 'cancelled' &&
      t.type !== 'transfer' &&
      ((t.settledDate || t.dueDate).slice(0, 7) === currentMonth)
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

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base font-medium">
            <span>Saldo Disponível em Contas</span>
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
              onClick={() => onNavigate('cashflow')}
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
              onClick={() => onNavigate('transactions')}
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
    </div>
  );
}
