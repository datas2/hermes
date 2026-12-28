import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Clock,
  DollarSign,
  FileCheck2,
  Filter,
  HeartPulse,
  Layers,
  PencilLine,
  PhoneCall,
  Repeat,
  Target,
  TrendingUp,
  Users
} from 'lucide-react';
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
  computeCommercialAdvancedMetrics,
  computeCommercialHealthScore,
  computeContractMetrics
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
import type { DealSentiment, LeadSource, LeadTemperature, LossReason } from '../types/finance';

type CommercialSubTab = 'overview' | 'prospecting' | 'profitability' | 'contracts';

const SENTIMENT_LABELS: Record<DealSentiment, string> = {
  otimo: '🤩 Ótimo',
  bom: '😊 Bom',
  ok: '😐 Ok',
  ruim: '😞 Ruim'
};

const TEMP_LABELS: Record<LeadTemperature, string> = {
  hot: '🔥 Quente',
  warm: '🌤️ Morno',
  cold: '❄️ Frio'
};

const URGENCY_LABELS: Record<'alta' | 'media' | 'baixa', string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa'
};

const RECURRENCE_LABELS: Record<string, string> = {
  unica: 'Única',
  semanal: 'Semanal',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral'
};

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
  const { deals, transactions, financeSettings, contracts, catalogItems } = useFinanceData();
  const curMonth = currentMonthISO();
  const today = todayISO();
  const [subTab, setSubTab] = useState<CommercialSubTab>('overview');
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
  const stalledDaysThreshold = financeSettings?.crmStalledDays ?? 7;
  const targetMarginPct = financeSettings?.commercialTargetMarginPct ?? 30;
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
  const advanced = useMemo(
    () =>
      computeCommercialAdvancedMetrics({
        deals,
        contracts,
        catalogItems,
        metrics,
        monthlyTargetCents,
        stalledDaysThreshold,
        today
      }),
    [deals, contracts, catalogItems, metrics, monthlyTargetCents, stalledDaysThreshold, today]
  );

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

      {/* Sub-abas de Métricas Comerciais */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Visão Geral & Funil', icon: Target },
            { id: 'prospecting', label: 'Prospecção & Diagnóstico', icon: PhoneCall },
            { id: 'profitability', label: 'Rentabilidade & Vendedores', icon: Layers },
            { id: 'contracts', label: 'Contratos & Retenção', icon: FileCheck2 }
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
                active
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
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

      {subTab === 'overview' && (
        <>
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

      {/* CAC, LTV, Sales Velocity & Cobertura de Pipeline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Sales Velocity</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {advanced.velocityAndCoverage.salesVelocityCentsPerDay !== null
              ? `${formatBRL(advanced.velocityAndCoverage.salesVelocityCentsPerDay)}/d`
              : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Ritmo diário esperado</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Cobertura de Pipeline</span>
            <Target className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatRatio(advanced.velocityAndCoverage.pipelineCoverageRatio)}
          </p>
          <p className="text-base text-muted-theme mt-1">Ideal: ≥ 3,0x da meta mensal</p>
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
                {(() => {
                  const aging = advanced.velocityAndCoverage.stageAging.find(
                    (a) => a.stage === step.stage
                  );
                  return aging && aging.count > 0 ? (
                    <p className="text-base text-muted-theme">
                      Parado: ~{aging.avgDaysStuck}d ({aging.count} atual)
                    </p>
                  ) : null;
                })()}
              </div>
            );
          })}
        </div>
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
        </>
      )}

      {/* ABA 2: Prospecção & Diagnóstico */}
      {subTab === 'prospecting' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Tentativas até 1º Sucesso</div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {advanced.prospectingAndDiagnosis.avgAttemptsToSuccess !== null
                  ? `${advanced.prospectingAndDiagnosis.avgAttemptsToSuccess}x`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {advanced.prospectingAndDiagnosis.totalAttempts} tentativa(s) registradas
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Taxa de Contato Efetivo</div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {advanced.prospectingAndDiagnosis.successRatePct !== null
                  ? `${advanced.prospectingAndDiagnosis.successRatePct.toFixed(1)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Falha:{' '}
                {advanced.prospectingAndDiagnosis.failureRatePct !== null
                  ? `${advanced.prospectingAndDiagnosis.failureRatePct.toFixed(0)}%`
                  : '—'}{' '}
                • Reagendar:{' '}
                {advanced.prospectingAndDiagnosis.rescheduleRatePct !== null
                  ? `${advanced.prospectingAndDiagnosis.rescheduleRatePct.toFixed(0)}%`
                  : '—'}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Leads Sem Contato &amp; Parados</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {advanced.prospectingAndDiagnosis.leadsWithoutContactCount} sem contato
              </p>
              <p className="text-base text-muted-theme mt-1">
                {advanced.prospectingAndDiagnosis.stalledDealsCount} card(s) parado(s) ≥{' '}
                {stalledDaysThreshold} dias
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Radar de Reativação (90d)</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {formatBRL(advanced.prospectingAndDiagnosis.reactivation90ValueCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                30d: {advanced.prospectingAndDiagnosis.reactivation30Count} • 60d:{' '}
                {advanced.prospectingAndDiagnosis.reactivation60Count} • 90d:{' '}
                {advanced.prospectingAndDiagnosis.reactivation90Count}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Win Rate por Sentimento na Reunião
              </h3>
              <div className="space-y-2.5">
                {advanced.prospectingAndDiagnosis.bySentiment.map((item) => (
                  <div
                    key={item.sentiment}
                    className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                  >
                    <span className="text-primary-theme">{SENTIMENT_LABELS[item.sentiment]}</span>
                    <span className="text-secondary-theme">
                      {item.won}/{item.total} ganhos ({formatPercent(item.winRate, 0)})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Decisor Identificado &amp; Urgência
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="surface-elevated rounded-xl p-3">
                  <div className="text-base text-secondary-theme">Com Decisor</div>
                  <div className="text-xl font-bold text-emerald-400">
                    {formatPercent(advanced.prospectingAndDiagnosis.byDecisionMaker.withMaker.winRate, 0)}
                  </div>
                  <div className="text-base text-muted-theme">
                    {advanced.prospectingAndDiagnosis.byDecisionMaker.withMaker.won}/
                    {advanced.prospectingAndDiagnosis.byDecisionMaker.withMaker.total} ganhos
                  </div>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <div className="text-base text-secondary-theme">Sem Decisor</div>
                  <div className="text-xl font-bold text-amber-400">
                    {formatPercent(advanced.prospectingAndDiagnosis.byDecisionMaker.withoutMaker.winRate, 0)}
                  </div>
                  <div className="text-base text-muted-theme">
                    {advanced.prospectingAndDiagnosis.byDecisionMaker.withoutMaker.won}/
                    {advanced.prospectingAndDiagnosis.byDecisionMaker.withoutMaker.total} ganhos
                  </div>
                </div>
              </div>
              <div className="space-y-2 pt-1">
                {advanced.prospectingAndDiagnosis.byUrgency.map((u) => (
                  <div
                    key={u.urgency}
                    className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                  >
                    <span className="text-primary-theme">Urgência {URGENCY_LABELS[u.urgency]}</span>
                    <span className="text-secondary-theme">
                      {u.won}/{u.total} ({formatPercent(u.winRate, 0)})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Conversão por Temperatura do Lead
              </h3>
              <div className="space-y-2.5">
                {advanced.prospectingAndDiagnosis.byTemperature.map((t) => (
                  <div
                    key={t.temperature}
                    className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                  >
                    <span className="text-primary-theme">{TEMP_LABELS[t.temperature]}</span>
                    <span className="text-secondary-theme">
                      {t.won}/{t.total} ganhos ({formatPercent(t.winRate, 0)})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Win Rate contra Concorrentes
              </h3>
              {advanced.prospectingAndDiagnosis.byCompetitor.length === 0 ? (
                <p className="text-base text-muted-theme py-4">
                  Nenhum concorrente informado nos diagnósticos.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {advanced.prospectingAndDiagnosis.byCompetitor.map((c) => (
                    <div
                      key={c.competitor}
                      className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                    >
                      <span className="text-primary-theme">{c.competitor}</span>
                      <span className="text-secondary-theme">
                        {c.won}/{c.total} ganhos ({formatPercent(c.winRate, 0)})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ABA 3: Rentabilidade & Vendedores */}
      {subTab === 'profitability' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Margem Bruta Realizada</div>
              <p
                className={`text-2xl font-bold mt-2 ${
                  advanced.profitabilityAndMix.wonGrossMarginPct !== null &&
                  advanced.profitabilityAndMix.wonGrossMarginPct < targetMarginPct
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {advanced.profitabilityAndMix.wonGrossMarginPct !== null
                  ? `${advanced.profitabilityAndMix.wonGrossMarginPct.toFixed(1)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Lucro bruto: {formatBRL(advanced.profitabilityAndMix.wonGrossProfitCents)} • Meta:{' '}
                {targetMarginPct}%
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Desconto Médio Concedido</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {advanced.profitabilityAndMix.avgDiscountPct !== null
                  ? `${advanced.profitabilityAndMix.avgDiscountPct.toFixed(1)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">Sobre o valor bruto ganho</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Mix: Recorrente (MRR)</div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {formatBRL(advanced.profitabilityAndMix.wonRecurringMrrCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">Receita mensal contratada</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Mix: Vendas Pontuais</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {formatBRL(advanced.profitabilityAndMix.wonOneTimeCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">Implantações e produtos avulsos</p>
            </div>
          </div>

          {/* Raio-X Completo por Vendedor */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              Raio-X Completo por Vendedor
            </h3>
            {advanced.profitabilityAndMix.sellerDetails.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum vendedor com negócios registrados.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                    <tr className="border-b border-slate-800 text-secondary-theme">
                      <th className="py-2 pr-3">Vendedor</th>
                      <th className="py-2 px-3">Ganhos / Win Rate</th>
                      <th className="py-2 px-3">Valor Ganho</th>
                      <th className="py-2 px-3">Ticket Médio</th>
                      <th className="py-2 px-3">Ciclo Médio</th>
                      <th className="py-2 px-3">Desc. Médio</th>
                      <th className="py-2 px-3">Margem</th>
                      <th className="py-2 pl-3">Comissão</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advanced.profitabilityAndMix.sellerDetails.map((s) => (
                      <tr key={s.ownerName} className="border-b border-slate-800/60">
                        <td className="py-2.5 pr-3 font-semibold text-primary-theme">{s.ownerName}</td>
                        <td className="py-2.5 px-3 text-secondary-theme">
                          {s.wonCount} ({formatPercent(s.winRate, 0)})
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-emerald-400">
                          {formatBRL(s.wonValueCents)}
                        </td>
                        <td className="py-2.5 px-3 text-primary-theme">
                          {s.avgTicketCents !== null ? formatBRL(s.avgTicketCents) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-secondary-theme">
                          {s.avgCycleDays !== null ? `${s.avgCycleDays}d` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-amber-400">
                          {s.avgDiscountPct !== null ? `${s.avgDiscountPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-cyan-400">
                          {s.grossMarginPct !== null ? `${s.grossMarginPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-primary-theme">
                          {formatBRL(s.commissionCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Top Itens / Serviços Vendidos */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-primary-theme">
              Top Itens &amp; Serviços Vendidos
            </h3>
            {advanced.profitabilityAndMix.topItems.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum item em negócios ganhos.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {advanced.profitabilityAndMix.topItems.map((item) => (
                  <div
                    key={item.description}
                    className="surface-elevated rounded-xl p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-primary-theme">{item.description}</p>
                      <p className="text-base text-muted-theme">
                        Qtd: {item.quantity} • Lucro: {formatBRL(item.profitCents)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-400">{formatBRL(item.revenueCents)}</p>
                      <p className="text-base text-cyan-400">
                        {item.marginPct !== null ? `${item.marginPct.toFixed(1)}% margem` : '—'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 4: Contratos & Retenção */}
      {subTab === 'contracts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">ARR (Receita Anualizada)</div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {formatBRL(advanced.contractsAndRetention.arrCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                MRR Ativo: {formatBRL(advanced.contractsAndRetention.activeMrrCents)}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Em Revisão / Negociação</div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {formatBRL(advanced.contractsAndRetention.inReviewMrrCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {advanced.contractsAndRetention.inReviewCount} contrato(s) • Aprovação:{' '}
                {advanced.contractsAndRetention.contractApprovalRatePct !== null
                  ? `${advanced.contractsAndRetention.contractApprovalRatePct.toFixed(1)}%`
                  : '—'}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">MRR em Risco (Renovação)</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {formatBRL(advanced.contractsAndRetention.mrrExpiring90Cents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                30d: {formatBRL(advanced.contractsAndRetention.mrrExpiring30Cents)} • 60d:{' '}
                {formatBRL(advanced.contractsAndRetention.mrrExpiring60Cents)}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Churn Financeiro (MRR)</div>
              <p className="text-2xl font-bold text-rose-400 mt-2">
                {advanced.contractsAndRetention.mrrChurnRatePct !== null
                  ? `${advanced.contractsAndRetention.mrrChurnRatePct.toFixed(1)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Cancelado: {formatBRL(advanced.contractsAndRetention.cancelledMrrCents)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">MRR por Recorrência</h3>
              {advanced.contractsAndRetention.byRecurrence.length === 0 ? (
                <p className="text-base text-muted-theme">Sem contratos ativos.</p>
              ) : (
                <div className="space-y-2">
                  {advanced.contractsAndRetention.byRecurrence.map((r) => (
                    <div
                      key={r.recurrence}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                    >
                      <span className="text-primary-theme">
                        {RECURRENCE_LABELS[r.recurrence] || r.recurrence} ({r.count})
                      </span>
                      <span className="font-semibold text-emerald-400">
                        {formatBRL(r.mrrCents)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">Índices de Reajuste</h3>
              {advanced.contractsAndRetention.byAdjustmentIndex.length === 0 ? (
                <p className="text-base text-muted-theme">Sem contratos ativos.</p>
              ) : (
                <div className="space-y-2">
                  {advanced.contractsAndRetention.byAdjustmentIndex.map((i) => (
                    <div
                      key={i.index}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                    >
                      <span className="text-primary-theme">
                        {i.index} ({i.count})
                      </span>
                      <span className="font-semibold text-cyan-400">{formatBRL(i.mrrCents)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Motivos de Cancelamento
              </h3>
              {advanced.contractsAndRetention.byChurnReason.length === 0 ? (
                <p className="text-base text-muted-theme">Nenhum contrato cancelado.</p>
              ) : (
                <div className="space-y-2">
                  {advanced.contractsAndRetention.byChurnReason.map((c) => (
                    <div
                      key={c.reason}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                    >
                      <span className="text-primary-theme">
                        {c.reason} ({c.count})
                      </span>
                      <span className="font-semibold text-rose-400">{formatBRL(c.mrrCents)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
