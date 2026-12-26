import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Plus,
  Trash2,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeVacationAlerts } from '../lib/peoplePayroll';
import { addDaysISO, formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { LeaveRecord, LeaveStatus, LeaveType } from '../types/finance';

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  vacation: 'Férias',
  medical: 'Atestado Médico',
  day_off: 'Folga / Banco de Horas',
  unpaid: 'Licença Não Remunerada'
};

const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  scheduled: 'Agendada',
  approved: 'Aprovada',
  taken: 'Gozada',
  cancelled: 'Cancelada'
};

function countDaysInclusive(startIso: string, endIso: string): number {
  const s = new Date(startIso + 'T00:00:00Z').getTime();
  const e = new Date(endIso + 'T00:00:00Z').getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.round((e - s) / 86_400_000) + 1;
}

export function LeaveManagementPage() {
  const { employees, leaveRecords } = useFinanceData();
  const today = todayISO();

  const [modalOpen, setModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [type, setType] = useState<LeaveType>('vacation');
  const [startDate, setStartDate] = useState(addDaysISO(today, 15));
  const [endDate, setEndDate] = useState(addDaysISO(today, 29));
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeEmployees = useMemo(() => employees.filter((e) => e.active), [employees]);
  const empMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const vacationAlerts = useMemo(
    () => computeVacationAlerts(employees, leaveRecords, today),
    [employees, leaveRecords, today]
  );

  const openModal = (prefillEmpId?: string, prefillType: LeaveType = 'vacation') => {
    setEmployeeId(prefillEmpId || activeEmployees[0]?.id || '');
    setType(prefillType);
    setStartDate(addDaysISO(today, 15));
    setEndDate(addDaysISO(today, prefillType === 'vacation' ? 29 : 16));
    setNotes('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) return;
    const now = new Date().toISOString();
    const record: LeaveRecord = {
      id: crypto.randomUUID(),
      employeeId,
      type,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      daysCount: countDaysInclusive(startDate, endDate),
      status: 'scheduled',
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };
    await db.leaveRecords.put(record);
    setModalOpen(false);
    setFeedback('Registro de ausência/férias adicionado.');
  };

  return (
    <div className="space-y-6">
      {/* Alertas de Férias CLT */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-semibold text-primary-theme">
                Monitor de Férias CLT (Período Aquisitivo)
              </h2>
              <p className="text-base text-secondary-theme">
                Alerta automático quando colaborador CLT completa 10+ meses sem férias registradas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openModal()}
            disabled={activeEmployees.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Registrar Férias / Ausência
          </button>
        </div>

        {vacationAlerts.length === 0 ? (
          <div className="surface-elevated rounded-xl p-4 text-base text-secondary-theme">
            Nenhum colaborador CLT ativo cadastrado.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {vacationAlerts.map((al) => (
              <div
                key={al.employeeId}
                className={`surface-elevated rounded-xl p-4 border flex items-center justify-between gap-3 ${
                  al.status === 'overdue'
                    ? 'border-rose-500/40'
                    : al.status === 'due_soon'
                      ? 'border-amber-500/40'
                      : 'border-transparent'
                }`}
              >
                <div className="space-y-0.5 text-base">
                  <div className="font-semibold text-primary-theme">{al.employeeName}</div>
                  <div className="text-secondary-theme">
                    {al.monthsSinceReference} mês(es) desde{' '}
                    {al.lastVacationEnd ? `últ. férias (${formatDateBR(al.lastVacationEnd)})` : `admissão`}
                  </div>
                  <div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        al.status === 'overdue'
                          ? 'bg-rose-500/20 text-rose-400'
                          : al.status === 'due_soon'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      {al.status === 'overdue'
                        ? 'Férias Vencidas (12m+)'
                        : al.status === 'due_soon'
                          ? 'Vencendo (10-11m)'
                          : 'Em dia'}
                    </span>
                  </div>
                </div>
                {al.status !== 'ok' && (
                  <button
                    type="button"
                    onClick={() => openModal(al.employeeId, 'vacation')}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-base"
                  >
                    Agendar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      {/* Histórico de Férias & Ausências */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Colaborador</th>
                <th className="px-4 py-3 font-semibold">Tipo</th>
                <th className="px-4 py-3 font-semibold">Período</th>
                <th className="px-4 py-3 font-semibold">Dias</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {leaveRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-secondary-theme">
                    <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    Nenhuma ausência ou férias registrada ainda.
                  </td>
                </tr>
              ) : (
                leaveRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-primary-theme">
                        {empMap.get(rec.employeeId)?.name || 'Colaborador'}
                      </div>
                      {rec.notes && <div className="text-secondary-theme">{rec.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-primary-theme">{LEAVE_TYPE_LABELS[rec.type]}</td>
                    <td className="px-4 py-3 text-secondary-theme">
                      {formatDateBR(rec.startDate)} &rarr; {formatDateBR(rec.endDate)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-primary-theme">{rec.daysCount}d</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          rec.status === 'taken' || rec.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : rec.status === 'cancelled'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {LEAVE_STATUS_LABELS[rec.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {rec.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() =>
                              void db.leaveRecords.update(rec.id, {
                                status: 'approved',
                                updatedAt: new Date().toISOString()
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Aprovar
                          </button>
                        )}
                        {rec.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              void db.leaveRecords.update(rec.id, {
                                status: 'taken',
                                updatedAt: new Date().toISOString()
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-semibold"
                          >
                            Marcar Gozada
                          </button>
                        )}
                        {rec.status !== 'cancelled' && rec.status !== 'taken' && (
                          <button
                            type="button"
                            onClick={() =>
                              void db.leaveRecords.update(rec.id, {
                                status: 'cancelled',
                                updatedAt: new Date().toISOString()
                              })
                            }
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                            title="Cancelar"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.leaveRecords.delete(rec.id)}
                          className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Registrar Férias / Ausência */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar Férias ou Ausência"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Colaborador *</label>
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            >
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as LeaveType)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            >
              <option value="vacation">Férias</option>
              <option value="medical">Atestado Médico</option>
              <option value="day_off">Folga / Banco de Horas</option>
              <option value="unpaid">Licença Não Remunerada</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Início</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Fim</label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Observações</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Abono pecuniário 10 dias, cobertura por..."
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Registro
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
