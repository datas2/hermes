import { useMemo, useState } from 'react';
import { Sliders, TrendingUp } from 'lucide-react';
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
import { computeDreSummary } from '../lib/metrics';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatCompactBRL,
  formatMonthBR,
  formatPercent,
  parseBRLInput
} from '../lib/format';

export function SimulatorPage() {
  const { accounts, categories, transactions } = useFinanceData();
  const curMonth = currentMonthISO();

  const [revenueDeltaInput, setRevenueDeltaInput] = useState('0,00');
  const [priceAdjustPct, setPriceAdjustPct] = useState(0);
  const [newFixedCostInput, setNewFixedCostInput] = useState('0,00');
  const [cashInjectionInput, setCashInjectionInput] = useState('0,00');

  // Base = média dos últimos 3 meses fechados/atuais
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

  const avgNetRev = Math.round(baseDre3m.receitaLiquidaCents / 3);
  const avgVarCost = Math.round(baseDre3m.custosVariaveisCents / 3);
  const avgOpEx = Math.round(baseDre3m.despesasOperacionaisCents / 3);
  const avgEbitda = avgNetRev - avgVarCost - avgOpEx;

  const revDeltaCents = parseBRLInput(revenueDeltaInput);
  const newFixedCents = parseBRLInput(newFixedCostInput);
  const cashInjectionCents = parseBRLInput(cashInjectionInput);

  const simNetRev = Math.max(0, Math.round(avgNetRev * (1 + priceAdjustPct / 100)) + revDeltaCents);
  const varCostRatio = avgNetRev > 0 ? avgVarCost / avgNetRev : 0;
  const simVarCost = Math.round(simNetRev * varCostRatio);
  const simOpEx = Math.max(0, avgOpEx + newFixedCents);
  const simEbitda = simNetRev - simVarCost - simOpEx;
  const simCashStart = baseCashCents + cashInjectionCents;

  const baseContribMargin = avgNetRev > 0 ? (avgNetRev - avgVarCost) / avgNetRev : 0;
  const simContribMargin = simNetRev > 0 ? (simNetRev - simVarCost) / simNetRev : 0;

  const baseBreakEven = baseContribMargin > 0 ? Math.round(avgOpEx / baseContribMargin) : 0;
  const simBreakEven = simContribMargin > 0 ? Math.round(simOpEx / simContribMargin) : 0;

  const baseRunway = avgOpEx > 0 ? baseCashCents / avgOpEx : 0;
  const simRunway = simOpEx > 0 ? simCashStart / simOpEx : 0;

  const projectionData = useMemo(() => {
    const rows = [];
    let balBase = baseCashCents;
    let balSim = simCashStart;
    for (let i = 1; i <= 6; i++) {
      const m = addMonthsISO(`${curMonth}-01`, i).slice(0, 7);
      balBase += avgEbitda;
      balSim += simEbitda;
      rows.push({
        month: formatMonthBR(m),
        'Caixa Atual (Tendência)': balBase / 100,
        'Caixa Simulado': balSim / 100
      });
    }
    return rows;
  }, [curMonth, baseCashCents, simCashStart, avgEbitda, simEbitda]);

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-400" />
            Simulador de Cenários (&ldquo;E se...&rdquo;)
          </h3>
          <p className="text-base text-secondary-theme mt-1">
            Baseado na média mensal dos últimos 3 meses (Receita Líq. {formatBRL(avgNetRev)}/mês,
            Desp. Op. {formatBRL(avgOpEx)}/mês).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Variação Mensal de Receita (R$)
            </label>
            <input
              type="text"
              value={revenueDeltaInput}
              onChange={(e) => setRevenueDeltaInput(e.target.value)}
              placeholder="-10000,00 ou 15000,00"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <span className="text-muted-theme">Ex: -10000,00 para perda de cliente</span>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Reajuste de Preço ({priceAdjustPct > 0 ? `+${priceAdjustPct}%` : `${priceAdjustPct}%`})
            </label>
            <input
              type="range"
              min={-30}
              max={50}
              step={1}
              value={priceAdjustPct}
              onChange={(e) => setPriceAdjustPct(Number(e.target.value))}
              className="w-full mt-2 accent-emerald-500"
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
              placeholder="5000,00"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Aporte / Empréstimo no Caixa (R$)
            </label>
            <input
              type="text"
              value={cashInjectionInput}
              onChange={(e) => setCashInjectionInput(e.target.value)}
              placeholder="50000,00"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
        </div>
      </div>

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">EBITDA Mensal</p>
          <p className="text-base text-muted-theme mt-1">Atual: {formatBRL(avgEbitda)}</p>
          <p className={`text-2xl font-bold mt-1 ${simEbitda >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            Simulado: {formatBRL(simEbitda)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Margem EBITDA</p>
          <p className="text-base text-muted-theme mt-1">
            Atual: {formatPercent(avgNetRev > 0 ? avgEbitda / avgNetRev : null)}
          </p>
          <p className="text-2xl font-bold text-cyan-400 mt-1">
            Simulado: {formatPercent(simNetRev > 0 ? simEbitda / simNetRev : null)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Ponto de Equilíbrio</p>
          <p className="text-base text-muted-theme mt-1">Atual: {formatBRL(baseBreakEven)}</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">
            Simulado: {formatBRL(simBreakEven)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Cobertura de Caixa</p>
          <p className="text-base text-muted-theme mt-1">
            Atual: {baseRunway.toFixed(1).replace('.', ',')} meses
          </p>
          <p className="text-2xl font-bold text-primary-theme mt-1">
            Simulado: {simRunway.toFixed(1).replace('.', ',')} meses
          </p>
        </div>
      </div>

      {/* 6-month projection chart */}
      <div className="surface-card rounded-2xl p-5">
        <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          Projeção de Caixa (Próximos 6 meses)
        </h3>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projectionData}>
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
                dataKey="Caixa Atual (Tendência)"
                stroke="#64748b"
                strokeDasharray="5 5"
                strokeWidth={2}
              />
              <Line type="monotone" dataKey="Caixa Simulado" stroke="#10b981" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
