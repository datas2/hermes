import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  Truck,
  Wrench
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import {
  DEFAULT_CHECKLIST_ITEMS,
  evaluateChecklist,
  findRecurringAttentionForVehicle,
  getChecklistTemplateForVehicle,
  hasDriverCheckedVehicleToday,
  normalizeDriverCode,
  normalizePlate
} from '../lib/logistics';
import { formatDateBR, todayISO } from '../lib/format';
import type {
  ChecklistItemStatus,
  Employee,
  Vehicle,
  VehicleChecklistItem
} from '../types/finance';

interface DriverChecklistPortalProps {
  onBackToLogin?: () => void;
}

export function DriverChecklistPortal({ onBackToLogin }: DriverChecklistPortalProps) {
  const { vehicles, employees, vehicleMaintenances, vehicleChecklists } = useFinanceData();
  const today = todayISO();

  const [plateInput, setPlateInput] = useState('');
  const [driverCodeInput, setDriverCodeInput] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [matchedVehicle, setMatchedVehicle] = useState<Vehicle | null>(null);
  const [matchedDriver, setMatchedDriver] = useState<Employee | null>(null);
  const [odometerInput, setOdometerInput] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<VehicleChecklistItem[]>(() =>
    DEFAULT_CHECKLIST_ITEMS.map((tpl) => ({ ...tpl, status: 'ok' }))
  );
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    overallStatus: 'approved' | 'attention' | 'blocked';
    maintenanceCode?: string;
    plate: string;
    driverName: string;
  } | null>(null);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, VehicleChecklistItem[]>();
    for (const item of items) {
      const list = groups.get(item.group) || [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, [items]);

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const normPlate = normalizePlate(plateInput);
    const normCode = normalizeDriverCode(driverCodeInput);
    if (!normPlate || !normCode) {
      setLookupError('Informe a placa do veículo e o código do motorista.');
      return;
    }

    const foundVehicle = vehicles.find(
      (v) => v.active && normalizePlate(v.plate) === normPlate
    );
    if (!foundVehicle) {
      setLookupError(`Veículo com placa "${plateInput.toUpperCase()}" não encontrado ou inativo.`);
      return;
    }

    const foundDriver = employees.find(
      (emp) => emp.active && emp.driverCode && normalizeDriverCode(emp.driverCode) === normCode
    );
    if (!foundDriver) {
      setLookupError(
        `Código de motorista "${driverCodeInput.toUpperCase()}" não encontrado entre colaboradores ativos.`
      );
      return;
    }

    if (
      hasDriverCheckedVehicleToday({
        checklists: vehicleChecklists,
        vehicleId: foundVehicle.id,
        driverId: foundDriver.id,
        driverCode: foundDriver.driverCode,
        driverName: foundDriver.name,
        today
      })
    ) {
      setLookupError(
        `O motorista ${foundDriver.name} já avaliou o veículo ${foundVehicle.plate} hoje (${formatDateBR(today)}). Só é permitido 1 checklist por motorista/veículo por dia.`
      );
      return;
    }

    setMatchedVehicle(foundVehicle);
    setMatchedDriver(foundDriver);
    setOdometerInput(String(foundVehicle.odometerKm));
    setItems(getChecklistTemplateForVehicle(foundVehicle).map((tpl) => ({ ...tpl, status: 'ok' })));
    setNotes('');
    setSubmittedResult(null);
  };

  const setItemStatus = (key: string, status: ChecklistItemStatus) => {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, status } : item))
    );
  };

  const setItemNotes = (key: string, itemNotes: string) => {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, notes: itemNotes } : item))
    );
  };

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedVehicle || !matchedDriver) return;
    if (
      hasDriverCheckedVehicleToday({
        checklists: vehicleChecklists,
        vehicleId: matchedVehicle.id,
        driverId: matchedDriver.id,
        driverCode: matchedDriver.driverCode,
        driverName: matchedDriver.name,
        today
      })
    ) {
      setLookupError(
        `O motorista ${matchedDriver.name} já avaliou o veículo ${matchedVehicle.plate} hoje (${formatDateBR(today)}).`
      );
      setMatchedVehicle(null);
      setMatchedDriver(null);
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const odometerKm = Math.max(
        matchedVehicle.odometerKm,
        Math.round(Number(odometerInput) || matchedVehicle.odometerKm)
      );
      const evaluation = evaluateChecklist(items);
      const recurringAttention =
        evaluation.defectItems.length === 0
          ? findRecurringAttentionForVehicle(
              matchedVehicle.id,
              evaluation.attentionItems,
              vehicleChecklists
            )
          : [];
      const checklistId = crypto.randomUUID();
      let generatedMaintenanceId: string | null = null;
      let generatedMaintenanceCode: string | undefined;

      await db.transaction(
        'rw',
        [db.vehicleChecklists, db.vehicles, db.vehicleMaintenances],
        async () => {
          if (
            evaluation.defectItems.length > 0 ||
            evaluation.hasCriticalDefect ||
            recurringAttention.length > 0
          ) {
            let maxMan = 0;
            for (const m of vehicleMaintenances) {
              const match = (m.code || '').match(/^MAN-(\d+)$/i);
              if (match) maxMan = Math.max(maxMan, Number(match[1]) || 0);
            }
            generatedMaintenanceId = crypto.randomUUID();
            generatedMaintenanceCode = `MAN-${maxMan + 1}`;
            const isRecurrenceOnly =
              evaluation.defectItems.length === 0 && !evaluation.hasCriticalDefect;
            const issueLabels = (
              isRecurrenceOnly
                ? recurringAttention.map(
                    (r) => `${r.label} (${r.occurrences}x Atenção${r.latestNote ? `: ${r.latestNote}` : ''})`
                  )
                : evaluation.defectItems
                    .concat(evaluation.attentionItems)
                    .map((i) => `${i.label}${i.notes ? ` (${i.notes})` : ''}`)
            ).join('; ');

            await db.vehicleMaintenances.put({
              id: generatedMaintenanceId,
              code: generatedMaintenanceCode,
              vehicleId: matchedVehicle.id,
              checklistId,
              kind: isRecurrenceOnly ? 'preventive' : 'corrective',
              status: 'scheduled',
              title: isRecurrenceOnly
                ? `Preventiva Prioritária (Reincidência) — ${matchedVehicle.plate}`
                : `Anomalia Checklist — ${matchedVehicle.plate}`,
              description: `Aberto automaticamente pelo motorista ${matchedDriver.name}: ${issueLabels}`.slice(
                0,
                500
              ),
              scheduledDate: today,
              odometerKm,
              costCents: 0,
              createdAt: now,
              updatedAt: now
            });
          }

          await db.vehicleChecklists.put({
            id: checklistId,
            vehicleId: matchedVehicle.id,
            plate: matchedVehicle.plate,
            driverEmployeeId: matchedDriver.id,
            driverCode: matchedDriver.driverCode,
            driverName: matchedDriver.name,
            odometerKm,
            source: 'portal',
            items,
            overallStatus: evaluation.overallStatus,
            notes: notes.trim() || undefined,
            generatedMaintenanceId,
            createdAt: now
          });

          await db.vehicles.update(matchedVehicle.id, {
            odometerKm,
            status:
              evaluation.overallStatus === 'blocked' ? 'maintenance' : matchedVehicle.status,
            updatedAt: now
          });
        }
      );

      setSubmittedResult({
        overallStatus: evaluation.overallStatus,
        maintenanceCode: generatedMaintenanceCode,
        plate: matchedVehicle.plate,
        driverName: matchedDriver.name
      });
    } finally {
      setSubmitting(false);
    }
  };

  const cnhExpired = Boolean(
    matchedDriver?.cnhExpiresAt && matchedDriver.cnhExpiresAt < today
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="surface-card w-full max-w-2xl rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-primary-theme">
                Portal do Motorista — Checklist Veicular
              </h1>
              <p className="text-base text-secondary-theme">
                Inspeção rápida sem login • Placa + Código do Motorista
              </p>
            </div>
          </div>

          {onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl surface-elevated text-secondary-theme hover:text-primary-theme text-base"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar ao Login
            </button>
          )}
        </div>

        {submittedResult ? (
          <div className="space-y-4">
            <div
              className={`rounded-2xl p-5 border space-y-2 ${
                submittedResult.overallStatus === 'approved'
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : submittedResult.overallStatus === 'attention'
                    ? 'border-amber-500/30 bg-amber-500/10'
                    : 'border-rose-500/30 bg-rose-500/10'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-lg text-primary-theme">
                {submittedResult.overallStatus === 'approved' ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                ) : submittedResult.overallStatus === 'attention' ? (
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-rose-400" />
                )}
                {submittedResult.overallStatus === 'approved'
                  ? 'Checklist Aprovado — Veículo Liberado!'
                  : submittedResult.overallStatus === 'attention'
                    ? 'Checklist Registrado com Pontos de Atenção'
                    : 'Veículo Bloqueado por Defeito Crítico!'}
              </div>
              <p className="text-base text-secondary-theme">
                Placa: <strong>{submittedResult.plate}</strong> • Motorista:{' '}
                <strong>{submittedResult.driverName}</strong>
              </p>
              {submittedResult.maintenanceCode && (
                <p className="text-base text-amber-300 flex items-center gap-1.5 pt-1">
                  <Wrench className="w-4 h-4" />
                  Ordem de manutenção corretiva <strong>{submittedResult.maintenanceCode}</strong>{' '}
                  gerada automaticamente para a equipe de Logística.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setMatchedVehicle(null);
                  setMatchedDriver(null);
                  setSubmittedResult(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
              >
                Novo Checklist
              </button>
            </div>
          </div>
        ) : !matchedVehicle || !matchedDriver ? (
          <form onSubmit={handleValidate} className="space-y-4 text-base">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-secondary-theme mb-1">Placa do Veículo *</label>
                <input
                  required
                  type="text"
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                  placeholder="Ex.: ABC1D23"
                  className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Código do Motorista *</label>
                <input
                  required
                  type="text"
                  value={driverCodeInput}
                  onChange={(e) => setDriverCodeInput(e.target.value.toUpperCase())}
                  placeholder="Ex.: MOT-01"
                  className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme font-mono uppercase"
                />
              </div>
            </div>

            {lookupError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-400">
                {lookupError}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold py-3 px-4"
            >
              <ClipboardCheck className="w-5 h-5" />
              Iniciar Checklist do Veículo
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSubmitChecklist(e)} className="space-y-5 text-base">
            <div className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-primary-theme">
                  {matchedVehicle.code} • {matchedVehicle.plate} — {matchedVehicle.model}
                </p>
                <p className="text-secondary-theme">
                  Motorista: {matchedDriver.name} ({matchedDriver.driverCode})
                  {matchedDriver.cnhExpiresAt &&
                    ` • CNH até ${formatDateBR(matchedDriver.cnhExpiresAt)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMatchedVehicle(null);
                  setMatchedDriver(null);
                }}
                className="text-cyan-400 underline text-base"
              >
                Trocar veículo/motorista
              </button>
            </div>

            {cnhExpired && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-400 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>
                  Atenção: sua CNH consta como vencida ({formatDateBR(matchedDriver.cnhExpiresAt)}
                  ). Comunique a Logística antes de iniciar viagem.
                </span>
              </div>
            )}

            <div>
              <label className="block text-secondary-theme mb-1">Hodômetro Atual (km) *</label>
              <input
                required
                type="number"
                min={matchedVehicle.odometerKm}
                value={odometerInput}
                onChange={(e) => setOdometerInput(e.target.value)}
                className="w-full sm:w-64 surface-elevated rounded-xl px-3.5 py-2 text-primary-theme font-mono"
              />
            </div>

            <div className="space-y-4">
              {groupedItems.map(([group, groupItems]) => (
                <div key={group} className="surface-elevated rounded-xl p-4 space-y-3">
                  <h3 className="font-semibold text-cyan-400">{group}</h3>
                  <div className="space-y-3">
                    {groupItems.map((item) => (
                      <div key={item.key} className="space-y-2 border-b border-slate-800/60 pb-2.5 last:border-0 last:pb-0">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-primary-theme">
                            {item.label}
                            {item.critical && (
                              <span className="ml-1.5 text-rose-400 font-semibold">(Crítico)</span>
                            )}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(
                              [
                                { id: 'ok', label: 'OK', cls: 'bg-emerald-500 text-slate-950' },
                                { id: 'attention', label: 'Atenção', cls: 'bg-amber-500 text-slate-950' },
                                { id: 'defect', label: 'Defeito', cls: 'bg-rose-500 text-white' }
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setItemStatus(item.key, opt.id)}
                                className={`px-3 py-1 rounded-lg font-semibold text-base transition-colors ${
                                  item.status === opt.id
                                    ? opt.cls
                                    : 'surface-card text-secondary-theme hover:text-primary-theme'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {item.status !== 'ok' && (
                          <input
                            type="text"
                            value={item.notes || ''}
                            onChange={(e) => setItemNotes(item.key, e.target.value)}
                            placeholder="Descreva o sinal observado (ex.: luz acesa, pneu baixo, ruído)..."
                            className="w-full surface-card rounded-lg px-3 py-1.5 text-primary-theme text-base"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">
                Observações Gerais / Anomalias
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: barulho leve na suspensão traseira ao passar em lombada..."
                className="w-full surface-elevated rounded-xl px-3.5 py-2 text-primary-theme"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold py-3 px-4 disabled:opacity-50"
            >
              <CheckCircle2 className="w-5 h-5" />
              {submitting ? 'Enviando...' : 'Enviar Checklist'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
