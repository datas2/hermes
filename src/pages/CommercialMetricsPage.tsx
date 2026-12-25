import { useMemo, useState } from 'react';
import { Award, Clock, DollarSign, Repeat, Target, TrendingUp } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { useFinanceData } from '../db/hooks';
import { computeCommercialMetrics } from '../lib/commercial';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatPercent,
  formatRatio
} from '../lib/format';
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
  const { deals, transactions } = useFinanceData();
  const curMonth = currentMonthISO();
  const [windowMonths, setWindowMonths] = useState<1 | 3 | 12>(3);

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

  const sourceChartData = metrics.bySource.map((s) => ({
    name: SOURCE_LABELS[s.source],
    'Leads': s.total,
    'Ganhos': s.won,
    'Conversão %': Math.round(s.conversion * 100)
  }));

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

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Pipeline em Aberto</span>
            <Target className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatBRL(metrics.pipelineTotalCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {metrics.openDealsCount} oportunidade(s) ativa(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Taxa de Conversão</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatPercent(metrics.conversionRate, 1)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {metrics.wonCount} ganho(s) • {metrics.lostCount} perdido(s)
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>MRR (Recorrente Ganho)</span>
            <Repeat className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-400 mt-2">
            {formatBRL(metrics.activeMrrCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Ticket Médio: {metrics.avgTicketCents ? formatBRL(metrics.avgTicketCents) : '—'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Ciclo Médio de Venda</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {metrics.avgCycleDays !== null ? `${metrics.avgCycleDays} dias` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Da prospecção até o Ganho</p>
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
    </div>
  );
}
