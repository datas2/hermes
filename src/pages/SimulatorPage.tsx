import { useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Landmark, Percent, Sliders, TrendingUp } from 'lucide-react';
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
import { useFinanceData } from '../db/hooks';
import { computeTotalCashBalanceCents } from '../lib/cashflow';
import { computeDreSummary, computeFundamentalIndicators } from '../lib/metrics';
import { runScenarioSimulation, type AmortizationSystem } from '../lib/simulator';
import { simulateTaxTransition } from '../lib/fiscalEngine';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatPercent,
  parseBRLInput
} from '../lib/format';

export function SimulatorPage() {
  const { accounts, categories, transactions, snapshots } = useFinanceData();
  const curMonth = currentMonthISO();

  const [horizonMonths, setHorizonMonths] = useState<6 | 12 | 24>(12);
  const [revenueDeltaInput, setRevenueDeltaInput] = useState('0,00');
  const [priceAdjustPct, setPriceAdjustPct] = useState(0);
  const [newFixedCostInput, setNewFixedCostInput] = useState('0,00');

  // Reforma Tributária 2027+ (CBS / IBS / Split Payment)
  const [taxSimRevenueInput, setTaxSimRevenueInput] = useState('50000,00');
  const [taxSimPurchasesInput, setTaxSimPurchasesInput] = useState('20000,00');
  const [taxSimDasPct, setTaxSimDasPct] = useState(11.2);
  const [taxSimCbsPct, setTaxSimCbsPct] = useState(8.8);
  const [taxSimIbsPct, setTaxSimIbsPct] = useState(0.1);
  const [taxSimSplitPct, setTaxSimSplitPct] = useState(100);

  const taxTransitionSim = useMemo(
    () =>
      simulateTaxTransition({
        monthlyRevenueCents: parseBRLInput(taxSimRevenueInput),
        monthlyCreditablePurchasesCents: parseBRLInput(taxSimPurchasesInput),
        simplesEffectiveRatePct: taxSimDasPct,
        cbsRatePct: taxSimCbsPct,
        ibsRatePct: taxSimIbsPct,
        splitPaymentPct: taxSimSplitPct
      }),
    [
      taxSimRevenueInput,
      taxSimPurchasesInput,
      taxSimDasPct,
      taxSimCbsPct,
      taxSimIbsPct,
      taxSimSplitPct
    ]
  );

  // Macro
  const [annualInflationPct, setAnnualInflationPct] = useState(4.5);
  const [passInflationToPrice, setPassInflationToPrice] = useState(false);
  const [annualCashYieldPct, setAnnualCashYieldPct] = useState(11.0);

  // Loan
  const [loanPrincipalInput, setLoanPrincipalInput] = useState('0,00');
  const [loanRateMonthlyPct, setLoanRateMonthlyPct] = useState(1.8);
  const [loanTermMonths, setLoanTermMonths] = useState(24);
  const [loanGraceMonths, setLoanGraceMonths] = useState(0);
  const [loanSystem, setLoanSystem] = useState<AmortizationSystem>('price');

  const baseMonths = useMemo(
    () => Array.from({ length: 3 }, (_, i) => addMonthsISO(`${curMonth}-01`, i - 2).slice(0, 7)),
    [curMonth]
  );

  const baseDre3m = useMemo(
    () => computeDreSummary(transactions, categories, baseMonths, 'competence'),
    [transactions, categories, baseMonths]
  );

  const baseCashCents = useMemo(
    () => computeTotalCashBalanceCents(accounts, transactions),
    [accounts, transactions]
  );

  const latestSnapshot = useMemo(() => {
    return (
      snapshots.find((s) => s.month === curMonth) ||
      snapshots.filter((s) => s.month <= curMonth).slice(-1)[0]
    );
  }, [snapshots, curMonth]);

  const roicMetric = useMemo(() => {
    const inds = computeFundamentalIndicators(baseDre3m, latestSnapshot, baseCashCents, 3);
    return inds.find((i) => i.id === 'roic')?.value ?? null;
  }, [baseDre3m, latestSnapshot, baseCashCents]);

  const avgNetRev = Math.round(baseDre3m.receitaLiquidaCents / 3);
  const avgVarCost = Math.round(baseDre3m.custosVariaveisCents / 3);
  const avgOpEx = Math.round(baseDre3m.despesasOperacionaisCents / 3);
  const avgEbitda = avgNetRev - avgVarCost - avgOpEx;

  const sim = useMemo(
    () =>
      runScenarioSimulation({
        startMonth: curMonth,
        horizonMonths,
        baseNetRevCents: avgNetRev,
        baseVarCostCents: avgVarCost,
        baseOpExCents: avgOpEx,
        baseCashCents,
        revenueDeltaCents: parseBRLInput(revenueDeltaInput),
        priceAdjustPct,
        newFixedCostCents: parseBRLInput(newFixedCostInput),
        annualInflationPct,
        passInflationToPrice,
        annualCashYieldPct,
        loan: {
          principalCents: parseBRLInput(loanPrincipalInput),
          monthlyRatePct: loanRateMonthlyPct,
          termMonths: loanTermMonths,
          graceMonths: loanGraceMonths,
          system: loanSystem
        }
      }),
    [
      curMonth,
      horizonMonths,
      avgNetRev,
      avgVarCost,
      avgOpEx,
      baseCashCents,
      revenueDeltaInput,
      priceAdjustPct,
      newFixedCostInput,
      annualInflationPct,
      passInflationToPrice,
      annualCashYieldPct,
      loanPrincipalInput,
      loanRateMonthlyPct,
      loanTermMonths,
      loanGraceMonths,
      loanSystem
    ]
  );

  const applyPreset = (preset: 'base' | 'optimistic' | 'stress') => {
    if (preset === 'base') {
      setRevenueDeltaInput('0,00');
      setPriceAdjustPct(0);
      setNewFixedCostInput('0,00');
      setAnnualInflationPct(4.5);
      setPassInflationToPrice(true);
      setAnnualCashYieldPct(11.0);
      setLoanPrincipalInput('0,00');
    } else if (preset === 'optimistic') {
      setRevenueDeltaInput('0,00');
      setPriceAdjustPct(15);
      setNewFixedCostInput('0,00');
      setAnnualInflationPct(4.0);
      setPassInflationToPrice(true);
      setAnnualCashYieldPct(12.0);
      setLoanPrincipalInput('0,00');
    } else {
      setRevenueDeltaInput('0,00');
      setPriceAdjustPct(-20);
      setNewFixedCostInput('2000,00');
      setAnnualInflationPct(8.5);
      setPassInflationToPrice(false);
      setAnnualCashYieldPct(9.0);
    }
  };

  const chartData = sim.points.map((pt) => ({
    month: pt.label,
    'Caixa Atual (Sem Cenário)': pt.baseCashCents / 100,
    'Caixa Simulado': pt.simCashCents / 100
  }));

  const loanCostExceedsRoic =
    sim.loanSummary.principalCents > 0 &&
    roicMetric !== null &&
    sim.loanSummary.effectiveAnnualRate > roicMetric;

  return (
    <div className="space-y-6">
      {/* Header + Presets + Horizon */}
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-400" />
            Simulador Financeiro (&ldquo;E se...&rdquo;)
          </h3>
          <p className="text-base text-secondary-theme mt-0.5">
            Base: média 3M (Receita Líq. {formatBRL(avgNetRev)}/mês • Desp. Op.{' '}
            {formatBRL(avgOpEx)}/mês).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset('base')}
            className="px-3.5 py-2 rounded-xl surface-elevated text-secondary-theme hover:text-primary-theme font-semibold text-base"
          >
            Cenário Base
          </button>
          <button
            type="button"
            onClick={() => applyPreset('optimistic')}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-semibold text-base"
          >
            Otimista
          </button>
          <button
            type="button"
            onClick={() => applyPreset('stress')}
            className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-semibold text-base"
          >
            Estresse / Crise
          </button>
          <select
            value={horizonMonths}
            onChange={(e) => setHorizonMonths(Number(e.target.value) as 6 | 12 | 24)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value={6}>6 meses</option>
            <option value={12}>12 meses</option>
            <option value={24}>24 meses</option>
          </select>
        </div>
      </div>

      {/* Controls Grid: Operacional + Macro + Financiamento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-base">
        {/* Operacional */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h4 className="font-semibold text-primary-theme">1. Operação &amp; Preços</h4>
          <div>
            <label className="block text-secondary-theme mb-1">
              Variação Mensal Receita (R$)
            </label>
            <input
              type="text"
              value={revenueDeltaInput}
              onChange={(e) => setRevenueDeltaInput(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">
              Reajuste de Preço / Volume ({priceAdjustPct > 0 ? `+${priceAdjustPct}%` : `${priceAdjustPct}%`})
            </label>
            <input
              type="range"
              min={-40}
              max={50}
              step={1}
              value={priceAdjustPct}
              onChange={(e) => setPriceAdjustPct(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">
              Novo Custo Fixo / Contratação (R$/mês)
            </label>
            <input
              type="text"
              value={newFixedCostInput}
              onChange={(e) => setNewFixedCostInput(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
        </div>

        {/* Inflação & Juros de Caixa */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h4 className="font-semibold text-primary-theme flex items-center gap-2">
            <Percent className="w-4 h-4 text-amber-400" />
            2. Inflação &amp; Rendimento de Caixa
          </h4>
          <div>
            <label className="block text-secondary-theme mb-1">
              Inflação Anual Projetada (% a.a.)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={annualInflationPct}
              onChange={(e) => setAnnualInflationPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <label className="flex items-center gap-2 text-primary-theme pt-1">
            <input
              type="checkbox"
              checked={passInflationToPrice}
              onChange={(e) => setPassInflationToPrice(e.target.checked)}
            />
            Repassar inflação para os preços?
          </label>
          <div>
            <label className="block text-secondary-theme mb-1">
              Rendimento do Caixa — Selic/CDI (% a.a.)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={annualCashYieldPct}
              onChange={(e) => setAnnualCashYieldPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
        </div>

        {/* Financiamento */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h4 className="font-semibold text-primary-theme flex items-center gap-2">
            <Landmark className="w-4 h-4 text-cyan-400" />
            3. Financiamento / Empréstimo
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-secondary-theme mb-1">Valor (R$)</label>
              <input
                type="text"
                value={loanPrincipalInput}
                onChange={(e) => setLoanPrincipalInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Juros (% a.m.)</label>
              <input
                type="number"
                min={0}
                max={15}
                step={0.1}
                value={loanRateMonthlyPct}
                onChange={(e) => setLoanRateMonthlyPct(Number(e.target.value) || 0)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Prazo (meses)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={loanTermMonths}
                onChange={(e) => setLoanTermMonths(Number(e.target.value) || 12)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Carência (meses)</label>
              <input
                type="number"
                min={0}
                max={24}
                value={loanGraceMonths}
                onChange={(e) => setLoanGraceMonths(Number(e.target.value) || 0)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Sistema de Amortização</label>
            <select
              value={loanSystem}
              onChange={(e) => setLoanSystem(e.target.value as AmortizationSystem)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value="price">Tabela Price (Parcelas Fixas)</option>
              <option value="sac">SAC (Parcelas Decrescentes)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Alertas Inteligentes (ROIC vs Custo Dívida / Caixa Negativo) */}
      {loanCostExceedsRoic && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center gap-3 text-base text-amber-300">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <span>
            <strong>Alerta Status Invest (Custo da Dívida &gt; ROIC):</strong> O empréstimo custa{' '}
            <strong>{formatPercent(sim.loanSummary.effectiveAnnualRate)} a.a.</strong>, acima do
            seu ROIC atual (<strong>{formatPercent(roicMetric)} a.a.</strong>) — essa dívida tende a
            destruir valor se não gerar retorno operacional maior.
          </span>
        </div>
      )}

      {sim.minSimCashCents < 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center gap-3 text-base text-rose-300">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>
            <strong>Risco de Quebra de Caixa:</strong> O saldo simulado fica negativo ao longo do
            horizonte, atingindo <strong>{formatBRL(sim.minSimCashCents)}</strong>.
          </span>
        </div>
      )}

      {/* Result Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Caixa ao Final ({horizonMonths}M)</p>
          <p className="text-base text-muted-theme mt-1">
            Sem cenário: {formatBRL(sim.finalBaseCashCents)}
          </p>
          <p
            className={`text-2xl font-bold mt-1 ${
              sim.finalSimCashCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatBRL(sim.finalSimCashCents)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">EBITDA no Mês {horizonMonths}</p>
          <p className="text-base text-muted-theme mt-1">Atual: {formatBRL(avgEbitda)}</p>
          <p className="text-2xl font-bold text-cyan-400 mt-1">
            {formatBRL(sim.finalMonthEbitdaCents)} ({formatPercent(sim.finalMarginEbitda, 1)})
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Ponto de Equilíbrio ({horizonMonths}M)</p>
          <p className="text-2xl font-bold text-amber-400 mt-2">
            {formatBRL(sim.simBreakEvenCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">Já corrigido pela inflação</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Custo do Financiamento</p>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {sim.loanSummary.principalCents > 0
              ? `${formatBRL(sim.loanSummary.firstInstallmentCents)}/mês`
              : 'Sem empréstimo'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {sim.loanSummary.principalCents > 0
              ? `Juros totais: ${formatBRL(sim.loanSummary.totalInterestCents)} (${formatPercent(sim.loanSummary.effectiveAnnualRate)} a.a.)`
              : 'Informe um valor para simular'}
          </p>
        </div>
      </div>

      {/* Chart */}
      <div className="surface-card rounded-2xl p-5">
        <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          Evolução do Caixa ({horizonMonths} meses)
        </h3>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="month" stroke="#94a3b8" fontSize={16} />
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
              <Line
                type="monotone"
                dataKey="Caixa Atual (Sem Cenário)"
                stroke="#64748b"
                strokeDasharray="5 5"
                strokeWidth={2}
              />
              <Line type="monotone" dataKey="Caixa Simulado" stroke="#10b981" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Simulador Reforma Tributária 2027+ (CBS / IBS / Split Payment) */}
      <div className="surface-card rounded-2xl p-5 space-y-4 border-cyan-500/30">
        <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
          <Calculator className="w-5 h-5 text-cyan-400" />
          Simulador Reforma Tributária 2027+ (Simples DAS vs. IVA por fora &amp; Split Payment)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Faturamento/mês (R$)</label>
            <input
              type="text"
              value={taxSimRevenueInput}
              onChange={(e) => setTaxSimRevenueInput(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Compras c/ Crédito (R$)</label>
            <input
              type="text"
              value={taxSimPurchasesInput}
              onChange={(e) => setTaxSimPurchasesInput(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Alíquota DAS (%)</label>
            <input
              type="number"
              step="0.1"
              value={taxSimDasPct}
              onChange={(e) => setTaxSimDasPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">CBS (%)</label>
            <input
              type="number"
              step="0.1"
              value={taxSimCbsPct}
              onChange={(e) => setTaxSimCbsPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">IBS (%)</label>
            <input
              type="number"
              step="0.1"
              value={taxSimIbsPct}
              onChange={(e) => setTaxSimIbsPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Split Payment (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={taxSimSplitPct}
              onChange={(e) => setTaxSimSplitPct(Number(e.target.value) || 0)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-base">
          <div className="surface-elevated rounded-xl p-4">
            <div className="text-secondary-theme">Imposto no DAS Padrão</div>
            <div className="text-xl font-bold text-primary-theme mt-1">
              {formatBRL(taxTransitionSim.simplesDasTaxCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-4">
            <div className="text-secondary-theme">IVA por fora (Líquido c/ Crédito)</div>
            <div className="text-xl font-bold text-cyan-400 mt-1">
              {formatBRL(taxTransitionSim.ivaOutsideNetTaxCents)}
            </div>
            <div className="text-emerald-400 mt-0.5">
              Crédito compras: {formatBRL(taxTransitionSim.ivaCreditRecoveredCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-4">
            <div className="text-secondary-theme">Split Payment Retido na Venda</div>
            <div className="text-xl font-bold text-amber-400 mt-1">
              {formatBRL(taxTransitionSim.splitPaymentWithheldCents)}
            </div>
            <div className="text-secondary-theme mt-0.5">
              Entra no caixa: {formatBRL(taxTransitionSim.cashReceivedAtSaleCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-4">
            <div className="text-secondary-theme">Sugestão Tributária</div>
            <div className="text-xl font-bold text-emerald-400 mt-1">
              {taxTransitionSim.recommendedMode === 'iva_fora'
                ? 'Optar por IVA por fora'
                : 'Manter dentro do DAS'}
            </div>
            <div className="text-secondary-theme mt-0.5">
              Crédito B2B p/ cliente: {formatBRL(taxTransitionSim.b2bCreditTransferredCents)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
