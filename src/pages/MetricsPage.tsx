import React, { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  HelpCircle,
  PencilLine,
  Printer,
  ShieldAlert,
  TrendingUp
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeTotalCashBalanceCents } from '../lib/cashflow';
import { computeDreSummary, computeFundamentalIndicators, type FundamentalMetric } from '../lib/metrics';
import { computeMpmeExtraMetrics, computePmrPmp, type MpmeExtraMetric } from '../lib/mpmeAnalytics';
import { downloadCsvBR, formatCentsForCsv } from '../lib/csvExport';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatMonthBR,
  parseBRLInput
} from '../lib/format';
import { Modal } from '../components/Modal';

export function MetricsPage() {
  const { accounts, categories, costCenters, transactions, snapshots, financeSettings } =
    useFinanceData();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [windowMonths, setWindowMonths] = useState<1 | 3 | 12>(1);
  const [basis, setBasis] = useState<'competence' | 'cash'>('competence');
  const [costCenterId, setCostCenterId] = useState('');
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [activeFormulaId, setActiveFormulaId] = useState<string | null>(null);

  // Snapshot form state
  const [grossDebtInput, setGrossDebtInput] = useState('');
  const [equityInput, setEquityInput] = useState('');
  const [currentAssetsInput, setCurrentAssetsInput] = useState('');
  const [currentLiabilitiesInput, setCurrentLiabilitiesInput] = useState('');

  const periodMonthsList = useMemo(() => {
    return Array.from({ length: windowMonths }, (_, i) =>
      addMonthsISO(`${selectedMonth}-01`, i - (windowMonths - 1)).slice(0, 7)
    );
  }, [selectedMonth, windowMonths]);

  const previousPeriodMonthsList = useMemo(() => {
    return Array.from({ length: windowMonths }, (_, i) =>
      addMonthsISO(`${selectedMonth}-01`, i - windowMonths * 2 + 1).slice(0, 7)
    );
  }, [selectedMonth, windowMonths]);

  const dre = useMemo(
    () =>
      computeDreSummary(
        transactions,
        categories,
        periodMonthsList,
        basis,
        windowMonths === 1 ? formatMonthBR(selectedMonth) : `Últimos ${windowMonths} meses`,
        costCenterId || undefined
      ),
    [transactions, categories, periodMonthsList, basis, windowMonths, selectedMonth, costCenterId]
  );

  const previousDre = useMemo(
    () =>
      computeDreSummary(
        transactions,
        categories,
        previousPeriodMonthsList,
        basis,
        '',
        costCenterId || undefined
      ),
    [transactions, categories, previousPeriodMonthsList, basis, costCenterId]
  );

  const cashBalanceCents = useMemo(
    () => computeTotalCashBalanceCents(accounts, transactions),
    [accounts, transactions]
  );

  const currentSnapshot = useMemo(() => {
    // Busca snapshot do mês selecionado ou o mais recente anterior
    const exact = snapshots.find((s) => s.month === selectedMonth);
    if (exact) return exact;
    const earlier = snapshots.filter((s) => s.month <= selectedMonth);
    return earlier[earlier.length - 1];
  }, [snapshots, selectedMonth]);

  const indicators = useMemo(
    () => computeFundamentalIndicators(dre, currentSnapshot, cashBalanceCents, windowMonths),
    [dre, currentSnapshot, cashBalanceCents, windowMonths]
  );

  const pmrPmp = useMemo(() => computePmrPmp(transactions), [transactions]);
  const mpmeIndicators = useMemo(
    () =>
      computeMpmeExtraMetrics(
        dre,
        previousDre,
        cashBalanceCents,
        windowMonths,
        financeSettings?.emergencyReserveMonths ?? 6,
        currentSnapshot,
        pmrPmp
      ),
    [dre, previousDre, cashBalanceCents, windowMonths, financeSettings, currentSnapshot, pmrPmp]
  );

  // Histórico dos últimos 6 meses para o gráfico estilo Status Invest
  const historyChartData = useMemo(() => {
    const months6 = Array.from({ length: 6 }, (_, i) =>
      addMonthsISO(`${selectedMonth}-01`, i - 5).slice(0, 7)
    );
    return months6.map((m) => {
      const mDre = computeDreSummary(transactions, categories, [m], basis);
      const rev = mDre.receitaLiquidaCents;
      return {
        month: formatMonthBR(m),
        'Margem Bruta %': rev > 0 ? Number(((mDre.lucroBrutoCents / rev) * 100).toFixed(1)) : 0,
        'Margem EBITDA %': rev > 0 ? Number(((mDre.ebitdaCents / rev) * 100).toFixed(1)) : 0,
        'Margem Líquida %': rev > 0 ? Number(((mDre.lucroLiquidoCents / rev) * 100).toFixed(1)) : 0
      };
    });
  }, [selectedMonth, transactions, categories, basis]);

  const openSnapshotModal = () => {
    setGrossDebtInput(currentSnapshot ? (currentSnapshot.grossDebtCents / 100).toFixed(2).replace('.', ',') : '0,00');
    setEquityInput(currentSnapshot ? (currentSnapshot.equityCents / 100).toFixed(2).replace('.', ',') : '0,00');
    setCurrentAssetsInput(
      currentSnapshot ? (currentSnapshot.currentAssetsCents / 100).toFixed(2).replace('.', ',') : '0,00'
    );
    setCurrentLiabilitiesInput(
      currentSnapshot
        ? (currentSnapshot.currentLiabilitiesCents / 100).toFixed(2).replace('.', ',')
        : '0,00'
    );
    setSnapshotModalOpen(true);
  };

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const existing = await db.snapshots.where('month').equals(selectedMonth).first();
    await db.snapshots.put({
      id: existing?.id || crypto.randomUUID(),
      month: selectedMonth,
      grossDebtCents: parseBRLInput(grossDebtInput),
      equityCents: parseBRLInput(equityInput),
      currentAssetsCents: parseBRLInput(currentAssetsInput),
      currentLiabilitiesCents: parseBRLInput(currentLiabilitiesInput),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    });
    setSnapshotModalOpen(false);
  };

  const healthBadge = (health: FundamentalMetric['health']) => {
    switch (health) {
      case 'healthy':
        return { label: 'Saudável', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'attention':
        return { label: 'Atenção', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
      case 'risk':
        return { label: 'Alerta', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
      default:
        return { label: 'Sem base', cls: 'bg-slate-700/30 text-slate-400 border-slate-700' };
    }
  };

  const renderMetricCards = (
    title: string,
    items: Array<FundamentalMetric | MpmeExtraMetric>
  ) => (
    <div className="space-y-3">
      <h3 className="text-base font-bold uppercase tracking-wider text-secondary-theme">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((metric) => {
          const badge = healthBadge(metric.health);
          const showInfo = activeFormulaId === metric.id;
          return (
            <div key={metric.id} className="surface-card rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-medium text-secondary-theme flex items-center gap-1.5">
                    {metric.label}
                    <button
                      type="button"
                      onClick={() => setActiveFormulaId(showInfo ? null : metric.id)}
                      className="text-muted-theme hover:text-cyan-400"
                      title="Ver fórmula e explicação"
                    >
                      <HelpCircle className="w-4 h-4" />
                    </button>
                  </span>
                  <span className={`text-base font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <p className="text-2xl font-bold text-primary-theme mt-2">{metric.formatted}</p>
                <p className="text-base text-muted-theme mt-1">{metric.benchmark}</p>
              </div>

              {showInfo && (
                <div className="mt-3 pt-3 border-t border-theme text-base space-y-1 text-secondary-theme">
                  <p>
                    <strong className="text-cyan-400">Fórmula:</strong> {metric.formula}
                  </p>
                  <p>{metric.description}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderGroup = (title: string, group: FundamentalMetric['group']) =>
    renderMetricCards(
      title,
      indicators.filter((i) => i.group === group)
    );

  const handleExportDreCsv = () => {
    downloadCsvBR(
      `hermes-dre-${selectedMonth}.csv`,
      ['Linha DRE', `Valor (${dre.periodLabel})`],
      [
        ['(+) Receita Bruta', formatCentsForCsv(dre.receitaBrutaCents)],
        ['(-) Deduções e Impostos', formatCentsForCsv(-dre.deducoesImpostosCents)],
        ['(=) Receita Líquida', formatCentsForCsv(dre.receitaLiquidaCents)],
        ['(-) Custos Variáveis / CMV', formatCentsForCsv(-dre.custosVariaveisCents)],
        ['(=) Lucro Bruto', formatCentsForCsv(dre.lucroBrutoCents)],
        ['(-) Despesas Operacionais', formatCentsForCsv(-dre.despesasOperacionaisCents)],
        ['(=) EBITDA', formatCentsForCsv(dre.ebitdaCents)],
        ['(+/-) Resultado Financeiro', formatCentsForCsv(dre.resultadoFinanceiroCents)],
        ['(=) Lucro Líquido', formatCentsForCsv(dre.lucroLiquidoCents)]
      ]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 text-base">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          />
          <select
            value={windowMonths}
            onChange={(e) => setWindowMonths(Number(e.target.value) as 1 | 3 | 12)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            <option value={1}>Mês Selecionado</option>
            <option value={3}>Trimestre (3M)</option>
            <option value={12}>Acumulado 12M (LTM)</option>
          </select>
          <select
            value={basis}
            onChange={(e) => setBasis(e.target.value as 'competence' | 'cash')}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            <option value="competence">Regime de Competência</option>
            <option value="cash">Regime de Caixa</option>
          </select>
          <select
            value={costCenterId}
            onChange={(e) => setCostCenterId(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            <option value="">Todos os Centros de Custo</option>
            {costCenters.map((cc) => (
              <option key={cc.id} value={cc.id}>
                {cc.code} — {cc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportDreCsv}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold text-base px-3 py-2.5"
          >
            <Download className="w-4 h-4" />
            DRE CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3 py-2.5"
          >
            <Printer className="w-4 h-4" />
            PDF
          </button>
          <button
            type="button"
            onClick={openSnapshotModal}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 font-semibold text-base px-4 py-2.5 transition-colors"
          >
            <PencilLine className="w-4 h-4" />
            Snapshot Patrimonial ({formatMonthBR(selectedMonth)})
          </button>
        </div>
      </div>

      {!currentSnapshot && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center justify-between gap-3 text-base text-amber-300">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              Preencha o <strong>Snapshot Patrimonial</strong> (Dívida Bruta, Patrimônio Líquido,
              Ativo/Passivo Circulante) para destravar ROE, ROIC, Dívida Líquida/EBITDA e Liquidez
              Corrente.
            </span>
          </div>
          <button
            type="button"
            onClick={openSnapshotModal}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold shrink-0"
          >
            Preencher agora
          </button>
        </div>
      )}

      {/* Status Invest Style Indicator Groups */}
      {renderGroup('Indicadores de Eficiência', 'eficiencia')}
      {renderGroup('Indicadores de Rentabilidade', 'rentabilidade')}
      {renderGroup('Indicadores de Endividamento & Liquidez', 'endividamento')}
      {renderMetricCards(
        'Sobrevivência, Caixa & Ciclo Financeiro (MPME)',
        mpmeIndicators.filter((i) => i.group === 'sobrevivencia')
      )}
      {renderMetricCards(
        'Crescimento & Distribuição aos Sócios',
        mpmeIndicators.filter((i) => i.group === 'crescimento')
      )}

      {/* Historical Margins Chart + DRE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5">
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-1">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Histórico de Margens (6 meses)
          </h3>
          <p className="text-base text-muted-theme mb-4">Evolução percentual estilo Status Invest</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={16} />
                <YAxis stroke="#94a3b8" fontSize={16} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  formatter={(v) => `${v}%`}
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1f2937',
                    borderRadius: '12px',
                    color: '#f8fafc'
                  }}
                />
                <Legend />
                <Line type="monotone" dataKey="Margem Bruta %" stroke="#10b981" strokeWidth={2} />
                <Line type="monotone" dataKey="Margem EBITDA %" stroke="#06b6d4" strokeWidth={2} />
                <Line type="monotone" dataKey="Margem Líquida %" stroke="#f59e0b" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-1">
            <Activity className="w-4 h-4 text-cyan-400" />
            DRE Gerencial — {dre.periodLabel}
          </h3>
          <p className="text-base text-muted-theme mb-4">
            Base: {basis === 'competence' ? 'Competência' : 'Caixa'}
          </p>

          <div className="space-y-2 text-base">
            {[
              { label: '(+) Receita Bruta', value: dre.receitaBrutaCents, strong: false },
              { label: '(-) Deduções e Impostos', value: -dre.deducoesImpostosCents, strong: false },
              { label: '(=) Receita Líquida', value: dre.receitaLiquidaCents, strong: true },
              { label: '(-) Custos Variáveis / CMV', value: -dre.custosVariaveisCents, strong: false },
              { label: '(=) Lucro Bruto', value: dre.lucroBrutoCents, strong: true },
              { label: '(-) Despesas Operacionais', value: -dre.despesasOperacionaisCents, strong: false },
              { label: '(=) EBITDA', value: dre.ebitdaCents, strong: true },
              { label: '(+/-) Resultado Financeiro', value: dre.resultadoFinanceiroCents, strong: false },
              { label: '(=) Lucro Líquido', value: dre.lucroLiquidoCents, strong: true }
            ].map((row) => (
              <div
                key={row.label}
                className={`flex items-center justify-between py-2 px-3 rounded-xl ${
                  row.strong ? 'surface-elevated font-semibold text-primary-theme' : 'text-secondary-theme'
                }`}
              >
                <span>{row.label}</span>
                <span className={row.value < 0 ? 'text-rose-400' : row.strong ? 'text-emerald-400' : ''}>
                  {formatBRL(row.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Snapshot Modal */}
      <Modal
        open={snapshotModalOpen}
        onClose={() => setSnapshotModalOpen(false)}
        title={`Snapshot Patrimonial — ${formatMonthBR(selectedMonth)}`}
        subtitle="Informe os valores patrimoniais de fechamento do mês para cálculo de ROE, ROIC e Endividamento."
      >
        <form onSubmit={(e) => void handleSaveSnapshot(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Dívida Bruta (R$)</label>
              <input
                type="text"
                value={grossDebtInput}
                onChange={(e) => setGrossDebtInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Patrimônio Líquido (R$)</label>
              <input
                type="text"
                value={equityInput}
                onChange={(e) => setEquityInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Ativo Circulante (R$)</label>
              <input
                type="text"
                value={currentAssetsInput}
                onChange={(e) => setCurrentAssetsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Passivo Circulante (R$)</label>
              <input
                type="text"
                value={currentLiabilitiesInput}
                onChange={(e) => setCurrentLiabilitiesInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSnapshotModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Snapshot
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
