import { useMemo } from 'react';
import {
  Banknote,
  Clock,
  Percent,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { computePeopleAnalytics } from '../lib/peoplePayroll';
import {
  computeManagerTerminationRanking,
  computeTerminationBreakdown
} from '../lib/peopleCareer';
import { formatBRL, formatMonthBR, todayISO } from '../lib/format';

export function PeopleMetricsPage() {
  const { user } = useAuth();
  const isHrOrAdmin = user?.role === 'admin' || user?.role === 'rh';
  const {
    employees,
    payrollRuns,
    transactions,
    categories,
    costCenters,
    financeSettings
  } = useFinanceData();
  const today = todayISO();

  const terminationBreakdown = useMemo(
    () => (isHrOrAdmin ? computeTerminationBreakdown(employees) : []),
    [isHrOrAdmin, employees]
  );

  const managerTerminationRanking = useMemo(
    () => (isHrOrAdmin ? computeManagerTerminationRanking(employees) : []),
    [isHrOrAdmin, employees]
  );

  const analytics = useMemo(
    () =>
      computePeopleAnalytics({
        employees,
        payrollRuns,
        transactions,
        categories,
        costCenters,
        settings: financeSettings,
        referenceDate: today
      }),
    [employees, payrollRuns, transactions, categories, costCenters, financeSettings, today]
  );

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Headcount Ativo</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">{analytics.activeCount}</p>
          <p className="text-base text-muted-theme mt-1">
            CLT {analytics.byEmploymentType.clt} • PJ {analytics.byEmploymentType.pj} • Sócio{' '}
            {analytics.byEmploymentType.socio}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Folha / Receita</span>
            <Percent className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.payrollToRevenuePct !== null ? `${analytics.payrollToRevenuePct}%` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Custo: {formatBRL(analytics.currentMonthlyCostCents)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Receita / Pessoa</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-1.5">
            {analytics.revenuePerEmployeeCents !== null
              ? formatBRL(analytics.revenuePerEmployeeCents)
              : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Competência mês atual</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Turnover (12m)</span>
            <UserMinus className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.turnoverPct12m}%
          </p>
          <p className="text-base text-muted-theme mt-1">
            +{analytics.admissionsLast12m} adm. / -{analytics.terminationsLast12m} desl.
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Tempo de Casa</span>
            <Clock className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.avgTenureMonths} meses
          </p>
          <p className="text-base text-muted-theme mt-1">Média equipe ativa</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Passivo 13º/Férias</span>
            <ShieldCheck className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-1.5">
            {formatBRL(analytics.accumulatedProvision13thVacationCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">Provisão CLT estimada</p>
        </div>
      </div>

      {/* Evolução 12 Meses */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-lg font-semibold text-primary-theme">
              Custo Total de Folha vs. Receita Líquida (12 Meses)
            </h3>
            <p className="text-base text-secondary-theme">
              Acompanha o peso da folha frente ao faturamento mensal.
            </p>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={analytics.monthlySeries12m.map((pt) => ({
                label: formatMonthBR(pt.month),
                folhaBRL: pt.payrollCostCents / 100,
                receitaBRL: pt.netRevenueCents / 100
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="label" stroke="#94a3b8" tick={{ fontSize: 16 }} />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 16 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: '16px'
                }}
                formatter={(value: number, name: string) => [
                  formatBRL(Math.round(value * 100)),
                  name === 'folhaBRL' ? 'Custo Folha' : 'Receita Líquida'
                ]}
              />
              <Bar dataKey="folhaBRL" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              <Line
                type="monotone"
                dataKey="receitaBRL"
                stroke="#10b981"
                strokeWidth={3}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Custo por Centro de Custo & Distribuição por Vínculo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <Banknote className="w-5 h-5 text-emerald-400" />
            Custo Mensal por Centro de Custo
          </h3>
          {analytics.costByCostCenter.length === 0 ? (
            <p className="text-base text-secondary-theme">Nenhum colaborador ativo cadastrado.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.costByCostCenter.map((cc) => (
                <div
                  key={cc.costCenterId}
                  className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                >
                  <span className="font-medium text-primary-theme">
                    {cc.name} ({cc.headcount} pessoa(s))
                  </span>
                  <span className="font-semibold text-emerald-400">
                    {formatBRL(cc.totalCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            Distribuição por Regime de Contratação
          </h3>
          <div className="grid grid-cols-2 gap-3 text-base">
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">CLT</div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {analytics.byEmploymentType.clt}
              </div>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">PJ</div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {analytics.byEmploymentType.pj}
              </div>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">Pró-labore / Sócios</div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {analytics.byEmploymentType.socio}
              </div>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">Estágio</div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {analytics.byEmploymentType.estagio}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Motivos de Desligamento & Ranking por Gestor (Apenas RH e Admin) */}
      {isHrOrAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <UserMinus className="w-5 h-5 text-rose-400" />
              Motivos de Desligamento (Restrito RH &amp; Admin)
            </h3>
            {terminationBreakdown.length === 0 ? (
              <p className="text-base text-secondary-theme">
                Nenhum desligamento registrado até o momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {terminationBreakdown.map((row) => (
                  <div
                    key={row.category}
                    className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                  >
                    <span className="font-medium text-primary-theme">{row.label}</span>
                    <span className="font-semibold text-rose-400">
                      {row.count} ({row.sharePct}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              Desligamentos por Gestor (Restrito RH &amp; Admin)
            </h3>
            {managerTerminationRanking.length === 0 ? (
              <p className="text-base text-secondary-theme">
                Nenhum desligamento vinculado a gestores ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {managerTerminationRanking.map((m, idx) => (
                  <div
                    key={m.managerName}
                    className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-base"
                  >
                    <div>
                      <div className="font-semibold text-primary-theme">
                        {idx + 1}. {m.managerName}
                      </div>
                      <div className="text-secondary-theme">
                        Ativos: {m.activeReports} • Principal motivo: {m.topReasonLabel || '—'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-rose-400">
                        {m.terminatedCount} desligamento(s)
                      </div>
                      <div className="text-amber-400 font-semibold">
                        Turnover: {m.turnoverPct}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
