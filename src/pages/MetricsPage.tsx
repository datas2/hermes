import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Barcode,
  Download,
  HelpCircle,
  History,
  PencilLine,
  Printer,
  ShieldAlert,
  TrendingUp
} from 'lucide-react';
import {
  BarChart,
  Bar,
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
import {
  computeDreSummary,
  computeFinancialHistorySeries,
  computeFundamentalIndicators,
  type FundamentalMetric
} from '../lib/metrics';
import { computeBoletoMetrics } from '../lib/boleto';
import { computeMpmeExtraMetrics, computePmrPmp, type MpmeExtraMetric } from '../lib/mpmeAnalytics';
import { downloadCsvBR, formatCentsForCsv } from '../lib/csvExport';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatMonthBR,
  formatPercent,
  parseBRLInput,
  todayISO
} from '../lib/format';
import { Modal } from '../components/Modal';

export function MetricsPage() {
  const { accounts, categories, costCenters, transactions, snapshots, boletos, financeSettings } =
    useFinanceData();

  const boletoMetrics = useMemo(
    () => computeBoletoMetrics(boletos, todayISO()),
    [boletos]
  );
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [financeTab, setFinanceTab] = useState<'indicators' | 'history'>('indicators');
  const [historyMonths, setHistoryMonths] = useState<6 | 12 | 24>(6);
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

  // Histórico financeiro completo (6, 12 ou 24 meses)
  const historySummary = useMemo(
    () =>
      computeFinancialHistorySeries(
        transactions,
        categories,
        selectedMonth,
        historyMonths,
        basis,
        costCenterId || undefined
      ),
    [transactions, categories, selectedMonth, historyMonths, basis, costCenterId]
  );

  const historyMarginsChartData = useMemo(
    () =>
      historySummary.points.map((p) => ({
        month: p.monthLabel,
        'Margem Bruta %': p.margemBrutaPct,
        'Margem EBITDA %': p.margemEbitdaPct,
        'Margem Líquida %': p.margemLiquidaPct
      })),
    [historySummary]
  );

  const historyValuesChartData = useMemo(
    () =>
      historySummary.points.map((p) => ({
        month: p.monthLabel,
        'Receita Líquida': Number((p.receitaLiquidaCents / 100).toFixed(2)),
        'Custos + Desp.': Number((p.custosEDespesasCents / 100).toFixed(2)),
        'Lucro Líquido': Number((p.lucroLiquidoCents / 100).toFixed(2))
      })),
    [historySummary]
  );

  const handleExportHistoryCsv = () => {
    downloadCsvBR(
      `hermes-historico-financeiro-${selectedMonth}-${historyMonths}m.csv`,
      [
        'Mês',
        'Receita Bruta',
        'Receita Líquida',
        'Custos + Despesas',
        'EBITDA',
        'Margem EBITDA %',
        'Lucro Líquido',
        'Margem Líquida %',
        'Crescimento MoM %',
        'Fluxo Líquido Caixa'
      ],
      historySummary.points.map((p) => [
        p.monthLabel,
        formatCentsForCsv(p.receitaBrutaCents),
        formatCentsForCsv(p.receitaLiquidaCents),
        formatCentsForCsv(p.custosEDespesasCents),
        formatCentsForCsv(p.ebitdaCents),
        String(p.margemEbitdaPct).replace('.', ','),
        formatCentsForCsv(p.lucroLiquidoCents),
        String(p.margemLiquidaPct).replace('.', ','),
        p.momRevenueGrowthPct === null ? '' : String(p.momRevenueGrowthPct).replace('.', ','),
        formatCentsForCsv(p.settledCashNetCents)
      ])
    );
  };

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
      {/* Sub-tabs: Indicadores Financeiros vs Histórico Financeiro */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        <button
          type="button"
          onClick={() => setFinanceTab('indicators')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
            financeTab === 'indicators'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Indicadores Financeiros
        </button>
        <button
          type="button"
          onClick={() => setFinanceTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
            financeTab === 'history'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <History className="w-4 h-4" />
          Histórico Financeiro
        </button>
      </div>

      {/* Header Controls */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 text-base">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          />
          {financeTab === 'indicators' ? (
            <select
              value={windowMonths}
              onChange={(e) => setWindowMonths(Number(e.target.value) as 1 | 3 | 12)}
              className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value={1}>Mês Selecionado</option>
              <option value={3}>Trimestre (3M)</option>
              <option value={12}>Acumulado 12M (LTM)</option>
            </select>
          ) : (
            <select
              value={historyMonths}
              onChange={(e) => setHistoryMonths(Number(e.target.value) as 6 | 12 | 24)}
              className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value={6}>Últimos 6 meses</option>
              <option value={12}>Últimos 12 meses</option>
              <option value={24}>Últimos 24 meses</option>
            </select>
          )}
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
          {financeTab === 'indicators' ? (
            <button
              type="button"
              onClick={handleExportDreCsv}
              className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold text-base px-3 py-2.5"
            >
              <Download className="w-4 h-4" />
              DRE CSV
            </button>
          ) : (
            <button
              type="button"
              onClick={handleExportHistoryCsv}
              className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold text-base px-3 py-2.5"
            >
              <Download className="w-4 h-4" />
              Histórico CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3 py-2.5"
          >
            <Printer className="w-4 h-4" />
            PDF
          </button>
          {financeTab === 'indicators' && (
            <button
              type="button"
              onClick={openSnapshotModal}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 font-semibold text-base px-4 py-2.5 transition-colors"
            >
              <PencilLine className="w-4 h-4" />
              Snapshot Patrimonial ({formatMonthBR(selectedMonth)})
            </button>
          )}
        </div>
      </div>

      {financeTab === 'indicators' && (
        <>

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

      {/* DRE Gerencial */}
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

      {/* Boletos & DDA (CNPJ) */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Barcode className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-bold text-primary-theme">
              Métricas de Boletos & DDA (CNPJ)
            </h2>
          </div>
          <span className="text-base text-secondary-theme">
            {boletos.length} boleto(s) registrado(s)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="surface-elevated rounded-xl p-4">
            <div className="text-base text-secondary-theme">Passivo DDA não lançado</div>
            <div className="text-xl font-bold text-amber-400 mt-1">
              {formatBRL(boletoMetrics.unpostedDdaCents)}
            </div>
            <div className="text-base text-secondary-theme">
              {boletoMetrics.unpostedDdaCount} pendente(s) de triagem
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-4">
            <div className="text-base text-secondary-theme">Vencimentos (7 / 30 dias)</div>
            <div className="text-xl font-bold text-primary-theme mt-1">
              {formatBRL(boletoMetrics.due7DaysCents)}
            </div>
            <div className="text-base text-secondary-theme">
              30d: {formatBRL(boletoMetrics.due30DaysCents)}
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-4">
            <div className="text-base text-secondary-theme">Boletos Vencidos</div>
            <div className="text-xl font-bold text-rose-400 mt-1">
              {formatBRL(boletoMetrics.overdueCents)}
            </div>
            <div className="text-base text-secondary-theme">
              {boletoMetrics.overdueCount} em atraso
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-4">
            <div className="text-base text-secondary-theme">Pontualidade (Pagos)</div>
            <div className="text-xl font-bold text-emerald-400 mt-1">
              {boletoMetrics.onTimeRate === null ? '—' : formatPercent(boletoMetrics.onTimeRate)}
            </div>
            <div className="text-base text-secondary-theme">
              {boletoMetrics.paidCount} pago(s) ({formatBRL(boletoMetrics.paidCents)})
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-4">
            <div className="text-base text-secondary-theme">Valor Protegido (Suspeitos)</div>
            <div className="text-xl font-bold text-rose-400 mt-1">
              {formatBRL(boletoMetrics.suspiciousCents)}
            </div>
            <div className="text-base text-secondary-theme">
              {boletoMetrics.suspiciousCount} bloqueado(s)
            </div>
          </div>
        </div>

        {boletoMetrics.topIssuers.length > 0 && (
          <div>
            <h3 className="text-base font-semibold text-secondary-theme mb-2">
              Top Emissores de Boletos contra o CNPJ
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {boletoMetrics.topIssuers.map((issuer) => (
                <div
                  key={issuer.issuerName}
                  className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-base"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-primary-theme truncate">
                      {issuer.issuerName}
                    </div>
                    <div className="text-base text-secondary-theme">
                      {issuer.count} boleto(s)
                    </div>
                  </div>
                  <div className="font-bold text-primary-theme shrink-0">
                    {formatBRL(issuer.totalCents)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {financeTab === 'history' && (
        <div className="space-y-6">
          {/* KPIs Resumo do Histórico */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">
                Receita Líquida ({historyMonths}M)
              </div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {formatCompactBRL(historySummary.totalRevenueCents)}
              </div>
              <div className="text-base text-secondary-theme">
                {formatBRL(historySummary.totalRevenueCents)}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">
                EBITDA Acumulado ({historyMonths}M)
              </div>
              <div className="text-2xl font-bold text-cyan-400 mt-1">
                {formatCompactBRL(historySummary.totalEbitdaCents)}
              </div>
              <div className="text-base text-secondary-theme">
                {formatBRL(historySummary.totalEbitdaCents)}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">
                Lucro Líquido & Margem Média
              </div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  historySummary.totalNetProfitCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatCompactBRL(historySummary.totalNetProfitCents)}
              </div>
              <div className="text-base text-secondary-theme">
                Margem média: {String(historySummary.avgNetMarginPct).replace('.', ',')}% ·{' '}
                {historySummary.profitableMonths}/{historyMonths} meses no azul
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">Melhor vs. Pior Mês</div>
              <div className="text-base font-bold text-emerald-400 mt-1">
                Melhor: {historySummary.bestMonth?.monthLabel || '—'} (
                {historySummary.bestMonth
                  ? formatCompactBRL(historySummary.bestMonth.lucroLiquidoCents)
                  : '—'}
                )
              </div>
              <div className="text-base font-semibold text-rose-400 mt-1">
                Pior: {historySummary.worstMonth?.monthLabel || '—'} (
                {historySummary.worstMonth
                  ? formatCompactBRL(historySummary.worstMonth.lucroLiquidoCents)
                  : '—'}
                )
              </div>
            </div>
          </div>

          {/* Gráficos Históricos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-1">
                <BarChart3 className="w-4 h-4 text-cyan-400" />
                Receita, Custos/Despesas e Lucro ({historyMonths} meses)
              </h3>
              <p className="text-base text-muted-theme mb-4">Evolução mensal em R$</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={historyValuesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={16} />
                    <YAxis stroke="#94a3b8" fontSize={16} />
                    <Tooltip
                      formatter={(v) =>
                        new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL'
                        }).format(Number(v))
                      }
                      contentStyle={{
                        backgroundColor: '#111827',
                        borderColor: '#1f2937',
                        borderRadius: '12px',
                        color: '#f8fafc'
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Receita Líquida" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Custos + Desp." fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Lucro Líquido" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Histórico de Margens ({historyMonths} meses)
              </h3>
              <p className="text-base text-muted-theme mb-4">
                Evolução percentual estilo Status Invest
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historyMarginsChartData}>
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
          </div>

          {/* Tabela Histórica Mês a Mês */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <h3 className="text-lg font-bold text-primary-theme">
              Tabela Histórica Mensal ({historyMonths} meses)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-base">
                <thead>
                  <tr className="border-b border-theme text-secondary-theme">
                    <th className="py-3 pr-4">Mês</th>
                    <th className="py-3 pr-4">Receita Líquida</th>
                    <th className="py-3 pr-4">MoM %</th>
                    <th className="py-3 pr-4">Custos + Desp.</th>
                    <th className="py-3 pr-4">EBITDA</th>
                    <th className="py-3 pr-4">Lucro Líquido</th>
                    <th className="py-3 pr-4">Margem Líq.</th>
                    <th className="py-3">Fluxo Caixa Realizado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {historySummary.points.map((p) => (
                    <tr key={p.month}>
                      <td className="py-3 pr-4 font-semibold text-primary-theme">{p.monthLabel}</td>
                      <td className="py-3 pr-4 text-primary-theme">
                        {formatBRL(p.receitaLiquidaCents)}
                      </td>
                      <td
                        className={`py-3 pr-4 font-semibold ${
                          p.momRevenueGrowthPct === null
                            ? 'text-secondary-theme'
                            : p.momRevenueGrowthPct >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {p.momRevenueGrowthPct === null
                          ? '—'
                          : `${p.momRevenueGrowthPct > 0 ? '+' : ''}${String(p.momRevenueGrowthPct).replace('.', ',')}%`}
                      </td>
                      <td className="py-3 pr-4 text-secondary-theme">
                        {formatBRL(p.custosEDespesasCents)}
                      </td>
                      <td className="py-3 pr-4 text-cyan-400 font-semibold">
                        {formatBRL(p.ebitdaCents)}
                      </td>
                      <td
                        className={`py-3 pr-4 font-semibold ${
                          p.lucroLiquidoCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatBRL(p.lucroLiquidoCents)}
                      </td>
                      <td className="py-3 pr-4 text-primary-theme">
                        {String(p.margemLiquidaPct).replace('.', ',')}%
                      </td>
                      <td
                        className={`py-3 font-semibold ${
                          p.settledCashNetCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatBRL(p.settledCashNetCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
