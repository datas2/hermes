import { useMemo } from 'react';
import { Award, CheckCircle2, Clock, LifeBuoy, Smile, Star, TrendingUp } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { computeOperationsMetrics } from '../lib/operationsCs';
import { formatPercent, todayISO } from '../lib/format';

export function OperationsMetricsPage() {
  const { workOrders, tickets, npsSurveys } = useFinanceData();
  const today = todayISO();

  const metrics = useMemo(
    () => computeOperationsMetrics(workOrders, tickets, npsSurveys, today),
    [workOrders, tickets, npsSurveys, today]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>On-Time Delivery (OS no prazo)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatPercent(metrics.onTimeDeliveryRate, 1)}
          </p>
          <p className="text-muted-theme mt-1">
            {metrics.activeWorkOrdersCount} OS(s) ativa(s) • {metrics.overdueWorkOrdersCount}{' '}
            atrasada(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Desvio de Custo (Real vs Orçado)</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <p
            className={`text-2xl font-bold mt-2 ${
              (metrics.costVariancePercent || 0) <= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatPercent(metrics.costVariancePercent, 1)}
          </p>
          <p className="text-muted-theme mt-1">Negativo = abaixo do orçado (economia)</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>SLA Cumprido (Chamados)</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatPercent(metrics.slaComplianceRate, 1)}
          </p>
          <p className="text-muted-theme mt-1">{metrics.openTicketsCount} chamado(s) em aberto</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>MTTR (Tempo Médio Resolução)</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {metrics.mttrHours !== null ? `${metrics.mttrHours}h` : '—'}
          </p>
          <p className="text-muted-theme mt-1">Da abertura ao encerramento do chamado</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>NPS Geral</span>
            <Smile className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {metrics.npsScore !== null ? metrics.npsScore : '—'}
          </p>
          <p className="text-muted-theme mt-1">Escala -100 a +100 ({npsSurveys.length} resp.)</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>CSAT Médio (Pós-Chamado)</span>
            <Star className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-2">
            {metrics.csatAverage !== null ? `${metrics.csatAverage.toFixed(1)} / 5` : '—'}
          </p>
          <p className="text-muted-theme mt-1 inline-flex items-center gap-1">
            <LifeBuoy className="w-3.5 h-3.5" />
            Satisfação imediata no suporte
          </p>
        </div>
      </div>
    </div>
  );
}
