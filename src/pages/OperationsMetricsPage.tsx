import { useMemo } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Globe,
  LifeBuoy,
  Rocket,
  Smile,
  Star,
  TrendingUp
} from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { computeOperationsMetrics } from '../lib/operationsCs';
import { computeFullOperationsAnalytics } from '../lib/operationsAnalytics';
import { currentMonthISO, formatBRL, formatPercent, todayISO } from '../lib/format';

export function OperationsMetricsPage() {
  const {
    workOrders,
    tickets,
    npsSurveys,
    onboardings,
    fieldVisits,
    knowledgeArticles,
    partners,
    transactions,
    deals,
    financeSettings
  } = useFinanceData();
  const today = todayISO();
  const curMonth = currentMonthISO();

  const summary = useMemo(
    () => computeOperationsMetrics(workOrders, tickets, npsSurveys, today),
    [workOrders, tickets, npsSurveys, today]
  );

  const full = useMemo(
    () =>
      computeFullOperationsAnalytics({
        workOrders,
        onboardings,
        tickets,
        visits: fieldVisits,
        npsSurveys,
        knowledgeArticles,
        partners,
        transactions,
        deals,
        currentMonth: curMonth,
        todayIso: today
      }),
    [
      workOrders,
      onboardings,
      tickets,
      fieldVisits,
      npsSurveys,
      knowledgeArticles,
      partners,
      transactions,
      deals,
      curMonth,
      today
    ]
  );

  const slaPolicy = financeSettings?.slaPolicy ?? {
    criticalHours: 4,
    highHours: 8,
    mediumHours: 24,
    lowHours: 48
  };

  return (
    <div className="space-y-6">
      {/* Top KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>On-Time Delivery (OS)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatPercent(summary.onTimeDeliveryRate, 1)}
          </p>
          <p className="text-muted-theme mt-1">
            {summary.activeWorkOrdersCount} ativa(s) • {summary.overdueWorkOrdersCount} atrasada(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>SLA Cumprido (Chamados)</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatPercent(full.tickets.slaRate, 1)}
          </p>
          <p className="text-muted-theme mt-1">
            {full.tickets.resolvedWithinSla}/{full.tickets.resolvedTotal} dentro do prazo • Política
            Admin ({slaPolicy.criticalHours}h/{slaPolicy.highHours}h/{slaPolicy.mediumHours}h/
            {slaPolicy.lowHours}h)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>MTTR &amp; Desvio Custo OS</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {summary.mttrHours !== null ? `${summary.mttrHours}h` : '—'}
          </p>
          <p className="text-muted-theme mt-1">
            Desvio Custo OS: {formatPercent(summary.costVariancePercent, 1)}
          </p>
        </div>
      </div>

      {/* 1. Projetos / OS & 2. Onboarding */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-primary-theme flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-cyan-400" />
            Projetos &amp; Ordens de Serviço
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">A Fazer</p>
              <p className="text-xl font-bold text-primary-theme">{full.projects.byStage.todo}</p>
            </div>
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">Execução</p>
              <p className="text-xl font-bold text-cyan-400">
                {full.projects.byStage.in_progress}
              </p>
            </div>
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">Aprovação</p>
              <p className="text-xl font-bold text-amber-400">{full.projects.byStage.review}</p>
            </div>
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">Concluído</p>
              <p className="text-xl font-bold text-emerald-400">{full.projects.byStage.done}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2 text-secondary-theme">
            <span>Abertos no mês: {full.projects.openedThisMonth}</span>
            <span>Concluídos no mês: {full.projects.completedThisMonth}</span>
            <span className="font-semibold text-cyan-400">
              Horas gastas: {full.projects.totalLoggedHours}h
            </span>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-primary-theme flex items-center gap-2">
            <Rocket className="w-5 h-5 text-emerald-400" />
            Onboarding de Clientes
          </h3>
          <div className="flex flex-wrap justify-between gap-2 surface-elevated rounded-xl p-3">
            <span>Total: {full.onboarding.total}</span>
            <span>Ativos: {full.onboarding.active}</span>
            <span>Concluídos: {full.onboarding.completed}</span>
            <span className="font-semibold text-emerald-400">
              Tempo: {full.onboarding.totalHoursSpent}h (média {full.onboarding.avgHoursSpent ?? '—'}h)
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-muted-theme">Quem mais treinou / implantou:</p>
            {full.onboarding.byTrainer.map((t) => (
              <div key={t.assignee} className="flex justify-between surface-elevated rounded-lg px-3 py-1.5">
                <span className="text-primary-theme">{t.assignee}</span>
                <span className="text-cyan-400 font-semibold">
                  {t.count} cliente(s) • {t.hoursSpent}h
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Chamados Detalhado */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-primary-theme flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-amber-400" />
          Chamados: Status, Tempo Médio por Status, Prioridade e Responsável
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="surface-elevated rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-primary-theme">Por Status &amp; Tempo Médio</p>
            <p>
              Aberto: <strong>{full.tickets.byStatus.open}</strong> (média{' '}
              {full.tickets.avgHoursByStatus.open ?? '—'}h)
            </p>
            <p>
              Em Atendimento: <strong>{full.tickets.byStatus.in_progress}</strong> (média{' '}
              {full.tickets.avgHoursByStatus.in_progress ?? '—'}h)
            </p>
            <p>
              Aguardando Cliente: <strong>{full.tickets.byStatus.waiting_customer}</strong> (média{' '}
              {full.tickets.avgHoursByStatus.waiting_customer ?? '—'}h)
            </p>
            <p>
              Resolvido: <strong>{full.tickets.byStatus.resolved}</strong>
            </p>
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-primary-theme">Por Prioridade</p>
            <p>Crítica: {full.tickets.byPriority.critical}</p>
            <p>Alta: {full.tickets.byPriority.high}</p>
            <p>Média: {full.tickets.byPriority.medium}</p>
            <p>Baixa: {full.tickets.byPriority.low}</p>
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-1.5">
            <p className="font-semibold text-primary-theme">Por Responsável</p>
            {full.tickets.byAssignee.map((a) => (
              <div key={a.assignee} className="flex justify-between">
                <span>{a.assignee}</span>
                <span className="font-semibold text-cyan-400">{a.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Visitas em Campo & 6. POPs/FAQs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-primary-theme flex items-center gap-2">
            <Calendar className="w-5 h-5 text-cyan-400" />
            Visitas em Campo
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">Total / Clientes</p>
              <p className="text-xl font-bold text-primary-theme">
                {full.visits.total} ({full.visits.distinctClients} clientes)
              </p>
            </div>
            <div className="surface-elevated rounded-xl p-3">
              <p className="text-muted-theme">Horas / Com OS</p>
              <p className="text-xl font-bold text-cyan-400">
                {full.visits.totalHours}h ({full.visits.linkedToWorkOrder} OS)
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-muted-theme">Visitas por técnico:</p>
            {full.visits.byTechnician.map((t) => (
              <div key={t.assignee} className="flex justify-between surface-elevated rounded-lg px-3 py-1.5">
                <span>{t.assignee}</span>
                <span className="font-semibold text-emerald-400">
                  {t.count} visita(s) • {t.hours}h
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-primary-theme flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-400" />
            POPs &amp; FAQs (Uso &amp; Atualizações)
          </h3>
          <div className="flex flex-wrap justify-between gap-2 surface-elevated rounded-xl p-3">
            <span>Novos no mês: {full.knowledgeBase.newThisMonth}</span>
            <span>Atualizados: {full.knowledgeBase.updatedCount}</span>
            <span className="font-semibold text-emerald-400">
              Uso em chamados: {formatPercent(full.knowledgeBase.ticketsWithArticleRate, 1)}
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-muted-theme">POPs / FAQs mais usados:</p>
            {full.knowledgeBase.topArticles.slice(0, 4).map((a) => (
              <div key={a.id} className="flex justify-between gap-2 surface-elevated rounded-lg px-3 py-1.5">
                <span className="truncate text-primary-theme">{a.title}</span>
                <span className="text-cyan-400 font-semibold whitespace-nowrap">
                  {a.views} leituras • {a.linkedTickets} chamados
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. NPS Cruzado com Financeiro & Comercial */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-primary-theme flex items-center gap-2">
          <Smile className="w-5 h-5 text-emerald-400" />
          NPS &amp; Cruzamento com Financeiro / Comercial (NPS Geral:{' '}
          {summary.npsScore ?? '—'} • CSAT:{' '}
          {summary.csatAverage !== null ? `${summary.csatAverage.toFixed(1)}/5` : '—'})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="surface-elevated rounded-xl p-4 space-y-2">
            <p className="font-semibold text-primary-theme flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Receita Realizada por Faixa NPS
            </p>
            {full.npsCross.revenueByBand.map((b) => (
              <div key={b.band} className="flex justify-between gap-2">
                <span>
                  {b.band} ({b.customers})
                </span>
                <span className="font-semibold text-emerald-400">{formatBRL(b.revenueCents)}</span>
              </div>
            ))}
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-2">
            <p className="font-semibold text-primary-theme flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-400" />
              NPS vs. Saúde Financeira
            </p>
            <p>
              Clientes Adimplentes:{' '}
              <strong>
                {full.npsCross.avgNpsOnTime !== null ? `${full.npsCross.avgNpsOnTime}/10` : '—'}
              </strong>
            </p>
            <p>
              Clientes Inadimplentes:{' '}
              <strong className="text-rose-400">
                {full.npsCross.avgNpsOverdue !== null ? `${full.npsCross.avgNpsOverdue}/10` : '—'}
              </strong>
            </p>
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-2">
            <p className="font-semibold text-primary-theme">NPS Médio por Origem (Comercial)</p>
            {full.npsCross.avgNpsByLeadSource.length === 0 ? (
              <p className="text-muted-theme">Sem negócios com NPS vinculado.</p>
            ) : (
              full.npsCross.avgNpsByLeadSource.map((s) => (
                <div key={s.source} className="flex justify-between">
                  <span className="capitalize">{s.source.replace('_', ' ')}</span>
                  <span className="font-semibold text-cyan-400">{s.avgNps}/10</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 7. Concentração Geográfica */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-primary-theme flex items-center gap-2">
          <Globe className="w-5 h-5 text-cyan-400" />
          Concentração Geográfica de Clientes ({full.geoConcentration.totalCustomers})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: 'Por Região', items: full.geoConcentration.byRegion },
            { title: 'Por Estado (UF)', items: full.geoConcentration.byState },
            { title: 'Por Cidade', items: full.geoConcentration.byCity },
            { title: 'Por País', items: full.geoConcentration.byCountry }
          ].map((col) => (
            <div key={col.title} className="surface-elevated rounded-xl p-4 space-y-2">
              <p className="font-semibold text-primary-theme">{col.title}</p>
              {col.items.map((it) => (
                <div key={it.label} className="flex justify-between gap-2">
                  <span className="truncate text-secondary-theme">{it.label}</span>
                  <span className="font-semibold text-cyan-400 whitespace-nowrap">
                    {it.count} ({formatPercent(it.share, 0)})
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
