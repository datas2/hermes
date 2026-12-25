import { useMemo, useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { AlertTriangle, Download, Printer } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { buildCashFlowSeries } from '../lib/cashflow';
import { downloadCsvBR, formatCentsForCsv } from '../lib/csvExport';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatDateBR,
  formatMonthBR
} from '../lib/format';

export function CashFlowPage() {
  const { accounts, transactions } = useFinanceData();
  const [granularity, setGranularity] = useState<'month' | 'day'>('month');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());

  const periods = useMemo(() => {
    if (granularity === 'month') {
      return Array.from({ length: 12 }, (_, i) =>
        addMonthsISO(`${selectedMonth}-01`, i - 5).slice(0, 7)
      );
    }
    const [y, m] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return `${selectedMonth}-${day}`;
    });
  }, [granularity, selectedMonth]);

  const series = useMemo(
    () => buildCashFlowSeries(accounts, transactions, periods, granularity),
    [accounts, transactions, periods, granularity]
  );

  const negativeBuckets = series.filter((b) => b.runningProjectedBalanceCents < 0);

  const chartData = series.map((b) => ({
    label: granularity === 'month' ? formatMonthBR(b.period) : b.period.slice(8, 10),
    'Entradas Previstas': b.projectedIncomeCents / 100,
    'Saídas Previstas': b.projectedExpenseCents / 100,
    'Saldo Projetado': b.runningProjectedBalanceCents / 100
  }));

  const handleExportCsv = () => {
    downloadCsvBR(
      `hermes-fluxo-caixa-${granularity}-${selectedMonth}.csv`,
      [
        'Período',
        'Entradas Realizadas',
        'Saídas Realizadas',
        'Entradas Previstas',
        'Saídas Previstas',
        'Saldo Realizado',
        'Saldo Projetado'
      ],
      series.map((b) => [
        granularity === 'month' ? formatMonthBR(b.period) : formatDateBR(b.period),
        formatCentsForCsv(b.realizedIncomeCents),
        formatCentsForCsv(b.realizedExpenseCents),
        formatCentsForCsv(b.projectedIncomeCents),
        formatCentsForCsv(b.projectedExpenseCents),
        formatCentsForCsv(b.runningRealizedBalanceCents),
        formatCentsForCsv(b.runningProjectedBalanceCents)
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setGranularity('month')}
            className={`px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
              granularity === 'month'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Visão Mensal (12 meses)
          </button>
          <button
            type="button"
            onClick={() => setGranularity('day')}
            className={`px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
              granularity === 'day'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Visão Diária (Mês)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-base">
          <span className="text-secondary-theme">Mês referência:</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold px-3 py-2"
          >
            <Download className="w-4 h-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold px-3 py-2"
          >
            <Printer className="w-4 h-4" />
            PDF
          </button>
        </div>
      </div>

      {negativeBuckets.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center gap-3 text-base text-rose-300">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>
            <strong>Alerta de Caixa:</strong> O saldo projetado fica negativo em{' '}
            <strong>{negativeBuckets.length}</strong> período(s), atingindo{' '}
            <strong>
              {formatBRL(Math.min(...negativeBuckets.map((b) => b.runningProjectedBalanceCents)))}
            </strong>
            .
          </span>
        </div>
      )}

      {/* Chart */}
      <div className="surface-card rounded-2xl p-5">
        <h3 className="text-base font-semibold text-primary-theme mb-1">
          Previsto vs. Saldo Projetado
        </h3>
        <p className="text-base text-muted-theme mb-4">
          Combina lançamentos liquidados + contas a pagar/receber em aberto
        </p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={16} />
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
              <Bar dataKey="Entradas Previstas" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Saídas Previstas" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="Saldo Projetado"
                stroke="#06b6d4"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme text-base uppercase text-muted-theme">
                <th className="py-3 px-4">Período</th>
                <th className="py-3 px-4 text-right">Entradas Real.</th>
                <th className="py-3 px-4 text-right">Saídas Real.</th>
                <th className="py-3 px-4 text-right">Entradas Prev.</th>
                <th className="py-3 px-4 text-right">Saídas Prev.</th>
                <th className="py-3 px-4 text-right">Saldo Realizado</th>
                <th className="py-3 px-4 text-right">Saldo Projetado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {series.map((b) => (
                <tr key={b.period} className="hover:bg-slate-800/20">
                  <td className="py-2.5 px-4 font-medium text-primary-theme">
                    {granularity === 'month' ? formatMonthBR(b.period) : formatDateBR(b.period)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-emerald-400">
                    {formatBRL(b.realizedIncomeCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-rose-400">
                    {formatBRL(b.realizedExpenseCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-emerald-300/80">
                    {formatBRL(b.projectedIncomeCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-rose-300/80">
                    {formatBRL(b.projectedExpenseCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-semibold text-primary-theme">
                    {formatBRL(b.runningRealizedBalanceCents)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-semibold ${
                      b.runningProjectedBalanceCents >= 0 ? 'text-cyan-400' : 'text-rose-400'
                    }`}
                  >
                    {formatBRL(b.runningProjectedBalanceCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
