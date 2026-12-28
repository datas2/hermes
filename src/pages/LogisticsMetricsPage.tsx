import { useMemo } from 'react';
import { Fuel, Gauge, HeartPulse, ShieldAlert, Truck, Wrench } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { computeLogisticsMetrics } from '../lib/logistics';
import { formatBRL, todayISO } from '../lib/format';

export function LogisticsMetricsPage() {
  const {
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    employees
  } = useFinanceData();
  const today = todayISO();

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
      today
    ]
  );

  return (
    <div className="space-y-6">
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
    </div>
  );
}
