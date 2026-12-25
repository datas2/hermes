import React, { useMemo, useState } from 'react';
import { Award, Clock, DollarSign, Filter, HeartPulse, PencilLine, Repeat, Target, TrendingUp, Users } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeCommercialMetrics, STAGE_WEIGHTS } from '../lib/commercial';
import {
  computeCommercialHealthScore,
  computeContractMetrics,
  computeSellerRanking
} from '../lib/commercialPlus';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatPercent,
  formatRatio,
  parseBRLInput,
  todayISO
} from '../lib/format';
import { Modal } from '../components/Modal';
import type { LeadSource, LossReason } from '../types/finance';

const SOURCE_LABELS: Record<LeadSource, string> = {
  indicacao: 'Indicação',
  trafego_pago: 'Tráfego Pago',
  prospeccao_ativa: 'Prospecção Ativa',
  site: 'Site / Orgânico',
  outro: 'Outro'
};

const LOSS_LABELS: Record<LossReason, string> = {
  preco: 'Preço Alto',
  concorrente: 'Concorrente',
  timing: 'Sem Orçamento / Timing',
  sem_resposta: 'Sem Resposta',
  outro: 'Outro'
};

export function CommercialMetricsPage() {
  const { deals, transactions, financeSettings, contracts } = useFinanceData();
  const curMonth = currentMonthISO();
  const today = todayISO();
  const [windowMonths, setWindowMonths] = useState<1 | 3 | 12>(1);
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [targetInput, setTargetInput] = useState('');

  const monthsList = useMemo(
    () =>
      Array.from({ length: windowMonths }, (_, i) =>
        addMonthsISO(`${curMonth}-01`, i - (windowMonths - 1)).slice(0, 7)
      ),
    [curMonth, windowMonths]
  );

  const metrics = useMemo(
    () => computeCommercialMetrics(deals, transactions, monthsList),
    [deals, transactions, monthsList]
  );

  const monthlyTargetCents = financeSettings?.monthlySalesTargetCents ?? 25_000_00;
  const periodTargetCents = monthlyTargetCents * windowMonths;
  const goalProgress = periodTargetCents > 0 ? metrics.wonInPeriodTotalCents / periodTargetCents : 0;

  const contractMetrics = useMemo(
    () => computeContractMetrics(contracts, today),
    [contracts, today]
  );
  const dueFollowUpsCount = useMemo(
    () =>
      deals.filter(
        (d) => !['won', 'lost'].includes(d.stage) && d.nextFollowUpDate && d.nextFollowUpDate <= today
      ).length,
    [deals, today]
  );
  const commercialHealth = useMemo(
    () =>
      computeCommercialHealthScore({
        metrics,
        dueFollowUpsCount,
        monthlyTargetCents,
        contractMetrics
      }),
    [metrics, dueFollowUpsCount, monthlyTargetCents, contractMetrics]
  );
  const sellerRanking = useMemo(() => computeSellerRanking(deals), [deals]);

  const sourceChartData = metrics.bySource.map((s) => ({
    name: SOURCE_LABELS[s.source],
    Leads: s.total,
    Ganhos: s.won,
    'Conversão %': Math.round(s.conversion * 100)
  }));

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseBRLInput(targetInput);
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? 6,
      monthlySalesTargetCents: targetCents,
      updatedAt: new Date().toISOString()
    });
    setTargetModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-primary-theme">
            Indicadores Comerciais &amp; Unit Economics
          </h3>
          <p className="text-base text-secondary-theme">
            CAC calculado automaticamente cruzando despesas de Marketing (Financeiro) com vendas
            ganhas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTargetInput((monthlyTargetCents / 100).toFixed(2).replace('.', ','));
              setTargetModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3.5 py-2"
          >
            <PencilLine className="w-4 h-4" />
            Meta Mensal ({formatBRL(monthlyTargetCents)})
          </button>
          <select
            value={windowMonths}
            onChange={(e) => setWindowMonths(Number(e.target.value) as 1 | 3 | 12)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value={1}>Mês Atual</option>
            <option value={3}>Últimos 3 meses</option>
            <option value={12}>Últimos 12 meses</option>
          </select>
        </div>
      </div>

      {/* Score de Saúde Comercial (0-100) */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 flex flex-col items-center justify-center">
            <span className="text-2xl font-extrabold leading-none">{commercialHealth.score}</span>
            <span className="text-base leading-none mt-0.5">/100</span>
          </div>
          <div>
            <h3 className="text-lg font-bold text-primary-theme flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-emerald-400" />
              Saúde Comercial — {commercialHealth.classification}
            </h3>
            <p className="text-base text-secondary-theme">
              Consolidado de Conversão, Pipeline, Follow-ups, LTV/CAC e Retenção
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {commercialHealth.pillars.map((p) => (
            <div key={p.label} className="surface-elevated rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-base">
                <span className="font-medium text-primary-theme truncate">{p.label}</span>
                <span className="font-semibold text-muted-theme">
                  {p.available ? p.score : '—'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    !p.available
                      ? 'bg-slate-700'
                      : p.score >= 75
                        ? 'bg-emerald-500'
                        : p.score >= 50
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                  }`}
                  style={{ width: `${p.available ? p.score : 0}%` }}
                />
              </div>
              <p className="text-base text-secondary-theme truncate">{p.summary}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Meta Comercial + Forecast + KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Meta de Vendas ({windowMonths}M)</span>
            <Target className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400">
            {formatBRL(metrics.wonInPeriodTotalCents)}
          </p>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${Math.min(100, Math.round(goalProgress * 100))}%` }}
            />
          </div>
          <p className="text-base text-muted-theme">
            {Math.round(goalProgress * 100)}% da meta ({formatBRL(periodTargetCents)})
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Previsão Ponderada (Forecast)</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-400 mt-2">
            {formatBRL(metrics.weightedForecastCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Pipeline bruto: {formatBRL(metrics.pipelineTotalCents)} ({metrics.openDealsCount})
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Taxa de Conversão</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatPercent(metrics.conversionRate, 1)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {metrics.wonCount} ganho(s) • {metrics.lostCount} perdido(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>MRR &amp; Ciclo Médio</span>
            <Repeat className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatBRL(metrics.activeMrrCents)}
          </p>
          <p className="text-base text-muted-theme mt-1 inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Ciclo: {metrics.avgCycleDays !== null ? `${metrics.avgCycleDays}d` : '—'} • Ticket:{' '}
            {metrics.avgTicketCents ? formatBRL(metrics.avgTicketCents) : '—'}
          </p>
        </div>
      </div>

      {/* CAC & LTV */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>CAC (Custo por Cliente)</span>
            <DollarSign className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">
            {metrics.cacCents !== null ? formatBRL(metrics.cacCents) : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Marketing ÷ Novos clientes</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>LTV Médio Estimado</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {metrics.ltvCents !== null ? formatBRL(metrics.ltvCents) : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Valor total por contrato/venda</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Relação LTV / CAC</span>
            <Award className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-400 mt-2">
            {formatRatio(metrics.ltvCacRatio)}
          </p>
          <p className="text-base text-muted-theme mt-1">Saudável: ≥ 3,0x</p>
        </div>
      </div>

      {/* Conversão Etapa a Etapa */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Filter className="w-4 h-4 text-cyan-400" />
            Conversão Etapa a Etapa do Funil
          </h3>
          <p className="text-base text-muted-theme">
            Identifique em qual etapa os leads avançam ou travam (e o peso no Forecast)
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {metrics.stageFunnel.map((step) => {
            const maxCount = Math.max(1, metrics.stageFunnel[0]?.count || 1);
            const barPct = Math.round((step.count / maxCount) * 100);
            return (
              <div key={step.stage} className="surface-elevated rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-base">
                  <span className="font-semibold text-primary-theme">{step.label}</span>
                  <span className="text-muted-theme">
                    {Math.round(STAGE_WEIGHTS[step.stage] * 100)}%
                  </span>
                </div>
                <p className="text-2xl font-bold text-cyan-400">{step.count}</p>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-cyan-500" style={{ width: `${barPct}%` }} />
                </div>
                <p className="text-base text-secondary-theme">
                  {step.conversionFromPrev !== null
                    ? `Avanço: ${formatPercent(step.conversionFromPrev, 0)}`
                    : 'Topo do funil'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ranking de Vendedores & Comissões */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
          <Users className="w-4 h-4 text-cyan-400" />
          Ranking de Vendedores &amp; Comissões Geradas
        </h3>
        {sellerRanking.length === 0 ? (
          <p className="text-base text-muted-theme">Nenhuma venda ganha registrada ainda.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {sellerRanking.map((s) => (
              <div key={s.ownerName} className="surface-elevated rounded-xl p-4 space-y-1">
                <p className="font-semibold text-primary-theme">{s.ownerName}</p>
                <p className="text-xl font-bold text-emerald-400">
                  {formatBRL(s.wonValueCents)}
                </p>
                <p className="text-base text-muted-theme">
                  {s.wonCount} venda(s) • Comissão: {formatBRL(s.commissionCents)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Source & Loss Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5">
          <h3 className="text-base font-semibold text-primary-theme mb-4">
            Desempenho por Origem do Lead
          </h3>
          {sourceChartData.length === 0 ? (
            <p className="text-base text-muted-theme py-6">Sem negócios cadastrados.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={16} />
                  <YAxis stroke="#94a3b8" fontSize={16} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: '#1f2937',
                      borderRadius: '12px',
                      color: '#f8fafc'
                    }}
                  />
                  <Bar dataKey="Leads" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Ganhos" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-primary-theme">Motivos de Perda</h3>
          {metrics.byLossReason.length === 0 ? (
            <p className="text-base text-muted-theme py-6">Nenhuma oportunidade perdida registrada.</p>
          ) : (
            <div className="space-y-2.5">
              {metrics.byLossReason.map((item) => (
                <div
                  key={item.reason}
                  className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                >
                  <span className="text-primary-theme">{LOSS_LABELS[item.reason]}</span>
                  <span className="font-semibold text-rose-400">{item.count} negócio(s)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title="Definir Meta Comercial Mensal"
      >
        <form onSubmit={(e) => void handleSaveTarget(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Meta de Novas Vendas / Mês (R$)
            </label>
            <input
              required
              type="text"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="25000,00"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTargetModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Meta
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
