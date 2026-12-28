import { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Fuel,
  Gauge,
  HeartPulse,
  ShieldAlert,
  TrendingUp,
  Truck,
  Wrench
} from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { computeChecklistIntelligence, computeLogisticsMetrics } from '../lib/logistics';
import { formatBRL, formatDateBR, todayISO } from '../lib/format';

type LogisticsMetricsTab = 'fleet' | 'checklist_bi';

export function LogisticsMetricsPage() {
  const {
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    transactions,
    employees,
    financeSettings
  } = useFinanceData();
  const today = todayISO();
  const [subTab, setSubTab] = useState<LogisticsMetricsTab>('fleet');

  const metrics = useMemo(
    () =>
      computeLogisticsMetrics({
        vehicles,
        plans: maintenancePlans,
        maintenances: vehicleMaintenances,
        checklists: vehicleChecklists,
        routes: vehicleRoutes,
        fuelLogs,
        fines: trafficFines,
        employees,
        transactions,
        warnKm: financeSettings?.logisticsMaintWarnKm ?? 1000,
        warnDays: financeSettings?.logisticsMaintWarnDays ?? 15,
        docWarnDays: financeSettings?.logisticsDocWarnDays ?? 30,
        today
      }),
    [
      vehicles,
      maintenancePlans,
      vehicleMaintenances,
      vehicleChecklists,
      vehicleRoutes,
      fuelLogs,
      trafficFines,
      employees,
      transactions,
      financeSettings,
      today
    ]
  );

  const checklistIntel = useMemo(
    () =>
      computeChecklistIntelligence({
        vehicles,
        checklists: vehicleChecklists,
        maintenances: vehicleMaintenances,
        routes: vehicleRoutes,
        fuelLogs,
        employees,
        fuelDropPct: financeSettings?.logisticsFuelDropPct ?? 15,
        correctiveBenchmarkCents: financeSettings?.logisticsCorrectiveBenchmarkCents ?? 950_00,
        today
      }),
    [
      vehicles,
      vehicleChecklists,
      vehicleMaintenances,
      vehicleRoutes,
      fuelLogs,
      employees,
      financeSettings,
      today
    ]
  );

  return (
    <div className="space-y-6">
      {/* Sub-abas */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('fleet')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'fleet'
              ? 'bg-cyan-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <Truck className="w-4 h-4" />
          Frota, Custos &amp; Saúde
        </button>
        <button
          type="button"
          onClick={() => setSubTab('checklist_bi')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'checklist_bi'
              ? 'bg-cyan-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Checklists &amp; Inteligência Preditiva
        </button>
      </div>

      {subTab === 'fleet' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Disponibilidade da Frota</span>
                <Truck className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {metrics.fleetAvailabilityPct !== null
                  ? `${Math.round(metrics.fleetAvailabilityPct)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.availableCount + metrics.inRouteCount}/{metrics.activeVehicles} operacionais
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Custo por KM (Manut. + Comb.)</span>
                <Gauge className="w-4 h-4 text-cyan-400" />
              </div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {metrics.costPerKmCents !== null ? `${formatBRL(metrics.costPerKmCents)}/km` : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.totalDistanceKm.toLocaleString('pt-BR')} km rodados
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Consumo Médio da Frota</span>
                <Fuel className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {metrics.avgKmPerLiter !== null ? `${metrics.avgKmPerLiter} km/L` : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Combustível: {formatBRL(metrics.totalFuelCostCents)} ({metrics.totalFuelLiters.toFixed(0)} L)
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Preventiva vs Corretiva</span>
                <Wrench className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {metrics.preventiveSharePct !== null
                  ? `${Math.round(metrics.preventiveSharePct)}% prev.`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Manutenções: {formatBRL(metrics.totalMaintenanceCostCents)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Revisões Vencidas / Próximas</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {metrics.overduePreventiveCount} vencida(s)
              </p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.soonPreventiveCount} próxima(s) • {metrics.openCorrectiveCount} corretiva(s) abertas
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Docs &amp; CNHs a Vencer (30d)</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">{metrics.expiringDocsCount}</p>
              <p className="text-base text-muted-theme mt-1">CRLV, IPVA, Seguro e CNH</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Multas Pendentes</span>
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-bold text-rose-400 mt-2">
                {formatBRL(metrics.pendingFinesCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.pendingFinesCount} multa(s) pendente(s)
              </p>
            </div>
          </div>

          {/* Transporte Escolar & Passageiros */}
          {metrics.passengerRoutesCount > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="surface-card rounded-2xl p-5">
                <div className="text-secondary-theme text-base">Ocupação Média (Assentos)</div>
                <p className="text-2xl font-bold text-cyan-400 mt-2">
                  {metrics.avgSeatOccupancyPct !== null ? `${metrics.avgSeatOccupancyPct}%` : '—'}
                </p>
                <p className="text-base text-muted-theme mt-1">
                  {metrics.passengerRoutesCount} viagem(ns) escolar / excursão
                </p>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <div className="text-secondary-theme text-base">Receita Passageiros</div>
                <p className="text-2xl font-bold text-emerald-400 mt-2">
                  {formatBRL(metrics.passengerPaidCents)}
                </p>
                <p className="text-base text-muted-theme mt-1">
                  Previsto: {formatBRL(metrics.passengerExpectedCents)}
                </p>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <div className="text-secondary-theme text-base">Pendente / Inadimplência</div>
                <p className="text-2xl font-bold text-amber-400 mt-2">
                  {formatBRL(metrics.passengerPendingCents + metrics.passengerOverdueCents)}
                </p>
                <p className="text-base text-muted-theme mt-1">
                  Vencido: {formatBRL(metrics.passengerOverdueCents)} (
                  {metrics.passengerDefaultRatePct !== null
                    ? `${metrics.passengerDefaultRatePct}%`
                    : '0%'}
                  )
                </p>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <div className="text-secondary-theme text-base">Resultado Frota Passageiros</div>
                <p
                  className={`text-2xl font-bold mt-2 ${
                    metrics.passengerNetResultCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatBRL(metrics.passengerNetResultCents)}
                </p>
                <p className="text-base text-muted-theme mt-1">
                  Receita paga menos comb., manut. e multas
                </p>
              </div>
            </div>
          )}

          {/* Saúde por Veículo */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-400" />
              Saúde &amp; Eficiência por Veículo
            </h3>
            {metrics.vehicleSummaries.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum veículo cadastrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                    <tr className="border-b border-slate-800 text-secondary-theme">
                      <th className="py-2 pr-3">Veículo</th>
                      <th className="py-2 px-3">Saúde</th>
                      <th className="py-2 px-3">Hodômetro</th>
                      <th className="py-2 px-3">Consumo</th>
                      <th className="py-2 px-3">Custo/km</th>
                      <th className="py-2 pl-3">Alertas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.vehicleSummaries.map((item) => (
                      <tr key={item.vehicle.id} className="border-b border-slate-800/60">
                        <td className="py-2.5 pr-3 font-semibold text-primary-theme">
                          {item.vehicle.plate} — {item.vehicle.model}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-emerald-400">
                          {item.health.score}/100
                        </td>
                        <td className="py-2.5 px-3 font-mono text-secondary-theme">
                          {item.vehicle.odometerKm.toLocaleString('pt-BR')} km
                        </td>
                        <td className="py-2.5 px-3 text-cyan-400">
                          {item.kmPerLiter !== null ? `${item.kmPerLiter} km/L` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-primary-theme">
                          {item.costPerKmCents !== null ? formatBRL(item.costPerKmCents) : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-amber-400">
                          {item.health.overdueCount} venc. • {item.health.openCorrectiveCount} corr.
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {subTab === 'checklist_bi' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Saving Preventivo Estimado</div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {formatBRL(checklistIntel.preventiveSavingCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {checklistIntel.preventiveActionsCount} ação(ões) preventiva(s) via checklist
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Aprovação na 1ª Inspeção</div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {checklistIntel.firstPassApprovalRatePct !== null
                  ? `${Math.round(checklistIntel.firstPassApprovalRatePct)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {checklistIntel.approvedCount}/{checklistIntel.totalChecklists} aprovados
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Adesão ao Checklist</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {checklistIntel.routeChecklistAdherencePct !== null
                  ? `${Math.round(checklistIntel.routeChecklistAdherencePct)}%`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">Rotas com inspeção vinculada</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">MTTR de Checklist</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {checklistIntel.avgChecklistMttrHours !== null
                  ? `${checklistIntel.avgChecklistMttrHours}h`
                  : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">Tempo médio até conclusão</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Evolução Atenção → Defeito</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {checklistIntel.attentionToDefectRatePct !== null
                  ? `${Math.round(checklistIntel.attentionToDefectRatePct)}%`
                  : '0%'}
              </p>
              <p className="text-base text-muted-theme mt-1">Sinais que viraram quebra (15d)</p>
            </div>
          </div>

          {/* Pareto de Anomalias + Reincidência / Consumo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                Pareto de Anomalias (Top Itens Reportados)
              </h3>
              {checklistIntel.topAnomalyItems.length === 0 ? (
                <p className="text-base text-muted-theme">Nenhuma anomalia registrada.</p>
              ) : (
                <div className="space-y-2">
                  {checklistIntel.topAnomalyItems.map((item) => (
                    <div
                      key={item.key}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-base"
                    >
                      <div>
                        <p className="font-semibold text-primary-theme">{item.label}</p>
                        <p className="text-muted-theme">{item.group}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-amber-400 mr-2">
                          {item.attentionCount} atenção
                        </span>
                        <span className="font-bold text-rose-400">{item.defectCount} defeito</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Alertas Preditivos Ativos (Reincidência &amp; Queda de Consumo)
              </h3>
              {checklistIntel.recurrenceAlerts.length === 0 &&
              checklistIntel.fuelAnomalyAlerts.length === 0 ? (
                <p className="text-base text-muted-theme">
                  Nenhum sinal precoce pendente de ação no momento.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {checklistIntel.recurrenceAlerts.map((al) => (
                    <div
                      key={`${al.vehicleId}-${al.itemKey}`}
                      className="surface-elevated rounded-xl p-3 text-base"
                    >
                      <span className="font-mono font-bold text-cyan-400 mr-2">{al.plate}</span>
                      <span className="font-semibold text-amber-400">
                        {al.occurrences}x Atenção em {al.itemLabel}
                      </span>
                      {al.latestNote && (
                        <p className="text-muted-theme mt-0.5">{al.latestNote}</p>
                      )}
                    </div>
                  ))}
                  {checklistIntel.fuelAnomalyAlerts.map((fa) => (
                    <div
                      key={`bi-fuel-${fa.vehicleId}`}
                      className="surface-elevated rounded-xl p-3 text-base"
                    >
                      <span className="font-mono font-bold text-cyan-400 mr-2">{fa.plate}</span>
                      <span className="font-semibold text-rose-400">
                        Queda de {fa.dropPct}% no km/L ({fa.latestKmPerLiter} vs{' '}
                        {fa.historicalKmPerLiter})
                      </span>
                      <p className="text-muted-theme mt-0.5">
                        Correlacionado com alerta: {fa.relatedIssueLabel}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Alertas por 1.000 km: Veículos & Motoristas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Alertas por 1.000 km — Por Veículo
              </h3>
              <div className="space-y-2">
                {checklistIntel.alertsPer1000KmByVehicle.map((v) => (
                  <div
                    key={v.vehicleId}
                    className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                  >
                    <span className="font-semibold text-primary-theme">
                      {v.plate} — {v.model}
                    </span>
                    <span className="text-secondary-theme">
                      {v.anomaliesCount} alerta(s) •{' '}
                      {v.alertsPer1000Km !== null ? `${v.alertsPer1000Km}/1.000 km` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-primary-theme">
                Alertas por 1.000 km — Por Motorista
              </h3>
              {checklistIntel.alertsPer1000KmByDriver.length === 0 ? (
                <p className="text-base text-muted-theme">Sem dados suficientes.</p>
              ) : (
                <div className="space-y-2">
                  {checklistIntel.alertsPer1000KmByDriver.map((d) => (
                    <div
                      key={d.driverName}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                    >
                      <span className="font-semibold text-primary-theme">{d.driverName}</span>
                      <span className="text-secondary-theme">
                        {d.anomaliesCount} alerta(s) •{' '}
                        {d.alertsPer1000Km !== null ? `${d.alertsPer1000Km}/1.000 km` : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quem não está respondendo + Análise 30 dias por Motorista */}
          {checklistIntel.driverCompliance30d.some((d) => d.nonCompliant) && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 space-y-3">
              <h3 className="text-base font-semibold text-rose-300 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                Motoristas Sem Responder / Rotas Sem Checklist (Últimos 30 dias)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {checklistIntel.driverCompliance30d
                  .filter((d) => d.nonCompliant)
                  .map((d) => (
                    <div
                      key={`${d.driverId || d.driverName}-noncomp`}
                      className="surface-card rounded-xl px-4 py-3 flex items-center justify-between text-base"
                    >
                      <div>
                        <span className="font-semibold text-primary-theme">{d.driverName}</span>
                        {d.driverCode && (
                          <span className="ml-2 font-mono text-cyan-400">({d.driverCode})</span>
                        )}
                        <p className="text-muted-theme">
                          {d.routesWithoutChecklist30d > 0
                            ? `${d.routesWithoutChecklist30d} rota(s) iniciada(s) sem checklist`
                            : 'Nenhum checklist enviado nos últimos 30 dias'}
                        </p>
                      </div>
                      <span className="font-bold text-rose-400">
                        {d.checklistsCount30d} check(s)
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-primary-theme">
              Análise Completa de Checklists por Motorista (Últimos 30 dias)
            </h3>
            {checklistIntel.driverCompliance30d.length === 0 ? (
              <p className="text-base text-muted-theme">
                Nenhum motorista ou checklist registrado nos últimos 30 dias.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                    <tr className="border-b border-slate-800 text-secondary-theme">
                      <th className="py-2 pr-3">Motorista</th>
                      <th className="py-2 px-3">Checks (30d)</th>
                      <th className="py-2 px-3">Aprov. / Atenção / Bloq.</th>
                      <th className="py-2 px-3">Rotas (Sem Check)</th>
                      <th className="py-2 px-3">Adesão</th>
                      <th className="py-2 pl-3">Último Envio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checklistIntel.driverCompliance30d.map((d) => (
                      <tr key={d.driverId || d.driverName} className="border-b border-slate-800/60">
                        <td className="py-2.5 pr-3 font-semibold text-primary-theme">
                          {d.driverName}{' '}
                          {d.driverCode && (
                            <span className="font-mono text-cyan-400">({d.driverCode})</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-primary-theme">
                          {d.checklistsCount30d}
                        </td>
                        <td className="py-2.5 px-3 text-secondary-theme">
                          <span className="text-emerald-400">{d.approvedCount30d}</span> /{' '}
                          <span className="text-amber-400">{d.attentionCount30d}</span> /{' '}
                          <span className="text-rose-400">{d.blockedCount30d}</span>
                        </td>
                        <td className="py-2.5 px-3 text-secondary-theme">
                          {d.routesCount30d} ({d.routesWithoutChecklist30d} sem)
                        </td>
                        <td
                          className={`py-2.5 px-3 font-semibold ${
                            d.nonCompliant ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {d.adherencePct30d !== null ? `${Math.round(d.adherencePct30d)}%` : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-muted-theme">
                          {d.lastChecklistAt ? formatDateBR(d.lastChecklistAt) : 'Nunca enviou'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
