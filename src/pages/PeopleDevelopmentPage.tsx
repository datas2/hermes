import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Lock,
  MessageSquare,
  Plus,
  ShieldAlert,
  Smile,
  TrendingUp
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  computeCertificationStatus,
  computeRaiseCheck,
  resolveDevelopmentAccess
} from '../lib/peopleCareer';
import { formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type {
  CareerLevel,
  CareerTrack,
  EmployeeCertification,
  OneOnOneMeeting,
  SalaryAdjustment
} from '../types/finance';

export function PeopleDevelopmentPage() {
  const { user } = useAuth();
  const {
    employees,
    careerTracks,
    oneOnOnes,
    certifications,
    salaryAdjustments
  } = useFinanceData();
  const today = todayISO();

  const access = useMemo(() => resolveDevelopmentAccess(user, employees), [user, employees]);

  const visibleEmployees = useMemo(
    () => employees.filter((e) => access.accessibleEmployeeIds.includes(e.id)),
    [employees, access.accessibleEmployeeIds]
  );

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (visibleEmployees.length === 0) {
      setSelectedEmployeeId('');
      return;
    }
    if (!visibleEmployees.some((e) => e.id === selectedEmployeeId)) {
      setSelectedEmployeeId(access.selfEmployee?.id || visibleEmployees[0].id);
    }
  }, [visibleEmployees, selectedEmployeeId, access.selfEmployee]);

  const selectedEmployee = useMemo(
    () => visibleEmployees.find((e) => e.id === selectedEmployeeId) || null,
    [visibleEmployees, selectedEmployeeId]
  );

  const selectedTrack = useMemo(
    () =>
      selectedEmployee?.careerTrackId
        ? careerTracks.find((t) => t.id === selectedEmployee.careerTrackId) || null
        : null,
    [selectedEmployee, careerTracks]
  );

  const empOneOnOnes = useMemo(
    () => oneOnOnes.filter((m) => m.employeeId === selectedEmployeeId),
    [oneOnOnes, selectedEmployeeId]
  );

  const empCerts = useMemo(
    () => certifications.filter((c) => c.employeeId === selectedEmployeeId),
    [certifications, selectedEmployeeId]
  );

  const empAdjustments = useMemo(
    () => salaryAdjustments.filter((a) => a.employeeId === selectedEmployeeId),
    [salaryAdjustments, selectedEmployeeId]
  );

  // Modal: 1:1
  const [oneOnOneOpen, setOneOnOneOpen] = useState(false);
  const [mDate, setMDate] = useState(today);
  const [mMood, setMMood] = useState(4);
  const [mAgenda, setMAgenda] = useState('');
  const [mPrivateNotes, setMPrivateNotes] = useState('');
  const [mActionsText, setMActionsText] = useState('');

  // Modal: Certificação
  const [certOpen, setCertOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cIssuer, setCIssuer] = useState('');
  const [cIssuedAt, setCIssuedAt] = useState(today);
  const [cExpiresAt, setCExpiresAt] = useState('');
  const [cCredential, setCCredential] = useState('');

  // Modal: Aumento / Promoção
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [rNewSalaryInput, setRNewSalaryInput] = useState('');
  const [rEffectiveDate, setREffectiveDate] = useState(today);
  const [rReason, setRReason] = useState('');
  const [rTargetLevelOrder, setRTargetLevelOrder] = useState<number | ''>('');

  // Modal: Trilha de Carreira
  const [trackOpen, setTrackOpen] = useState(false);
  const [tName, setTName] = useState('');
  const [tDept, setTDept] = useState('');
  const [tLevels, setTLevels] = useState<CareerLevel[]>([
    { order: 1, name: 'Júnior', minRaisePercent: 0, qualifications: ['Execução assistida', 'Processos básicos'] },
    { order: 2, name: 'Pleno', minRaisePercent: 15, qualifications: ['Autonomia completa', 'Mentoria de iniciantes'] },
    { order: 3, name: 'Sênior', minRaisePercent: 20, qualifications: ['Liderança técnica', 'Melhoria contínua de KPIs'] }
  ]);

  if (!access.canManageAll && access.accessibleEmployeeIds.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 mx-auto text-rose-400" />
        <h2 className="text-lg font-semibold text-primary-theme">Acesso Restrito</h2>
        <p className="text-base text-secondary-theme">
          As informações de 1:1, carreira, certificações e histórico salarial estão disponíveis apenas para RH, Admin e o próprio colaborador enquanto ativo.
        </p>
      </div>
    );
  }

  const handleSaveOneOnOne = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee || !mAgenda.trim() || !access.canManageAll) return;
    const now = new Date().toISOString();
    const actionItems = mActionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((label) => ({ id: crypto.randomUUID(), label, done: false }));

    const meeting: OneOnOneMeeting = {
      id: crypto.randomUUID(),
      employeeId: selectedEmployee.id,
      conductorName: user?.name || user?.email || 'Gestor / RH',
      meetingDate: mDate,
      moodScore: mMood,
      agendaAndNotes: mAgenda.trim(),
      privateHrNotes: mPrivateNotes.trim() || undefined,
      actionItems,
      createdAt: now,
      updatedAt: now
    };
    await db.oneOnOnes.put(meeting);
    setOneOnOneOpen(false);
    setMAgenda('');
    setMPrivateNotes('');
    setMActionsText('');
    setFeedback(`1:1 de ${selectedEmployee.name} registrada.`);
  };

  const handleToggleAction = async (meeting: OneOnOneMeeting, actionId: string) => {
    const updated = meeting.actionItems.map((a) =>
      a.id === actionId ? { ...a, done: !a.done } : a
    );
    await db.oneOnOnes.update(meeting.id, {
      actionItems: updated,
      updatedAt: new Date().toISOString()
    });
  };

  const handleSaveCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee || !cName.trim() || !cIssuer.trim()) return;
    const now = new Date().toISOString();
    const cert: EmployeeCertification = {
      id: crypto.randomUUID(),
      employeeId: selectedEmployee.id,
      name: cName.trim(),
      issuer: cIssuer.trim(),
      issuedAt: cIssuedAt,
      expiresAt: cExpiresAt || undefined,
      credentialUrlOrCode: cCredential.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };
    await db.certifications.put(cert);
    setCertOpen(false);
    setCName('');
    setCIssuer('');
    setCExpiresAt('');
    setCCredential('');
    setFeedback('Certificação adicionada.');
  };

  const targetLevelObj = useMemo(() => {
    if (!selectedTrack || rTargetLevelOrder === '') return null;
    return selectedTrack.levels.find((l) => l.order === Number(rTargetLevelOrder)) || null;
  }, [selectedTrack, rTargetLevelOrder]);

  const raisePreview = useMemo(() => {
    if (!selectedEmployee) return null;
    const newCents = parseBRLInput(rNewSalaryInput);
    if (newCents <= 0) return null;
    return computeRaiseCheck(selectedEmployee.monthlyCompensationCents, newCents, targetLevelObj);
  }, [selectedEmployee, rNewSalaryInput, targetLevelObj]);

  const handleSaveRaise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee || !access.canManageAll) return;
    const newCents = parseBRLInput(rNewSalaryInput);
    if (newCents <= 0 || !rReason.trim()) return;
    const check = computeRaiseCheck(
      selectedEmployee.monthlyCompensationCents,
      newCents,
      targetLevelObj
    );
    const now = new Date().toISOString();

    const adj: SalaryAdjustment = {
      id: crypto.randomUUID(),
      employeeId: selectedEmployee.id,
      effectiveDate: rEffectiveDate,
      previousSalaryCents: selectedEmployee.monthlyCompensationCents,
      newSalaryCents: newCents,
      raisePercent: check.raisePercent,
      reason: rReason.trim(),
      targetLevelName: targetLevelObj?.name,
      metMinimumRaise: check.metMinimumRaise,
      approvedBy: user?.name || user?.email,
      createdAt: now
    };

    await db.transaction('rw', [db.salaryAdjustments, db.employees], async () => {
      await db.salaryAdjustments.put(adj);
      await db.employees.update(selectedEmployee.id, {
        monthlyCompensationCents: newCents,
        careerLevelOrder: targetLevelObj ? targetLevelObj.order : selectedEmployee.careerLevelOrder,
        updatedAt: now
      });
    });

    setRaiseOpen(false);
    setRReason('');
    setRTargetLevelOrder('');
    setFeedback(`Reajuste de ${check.raisePercent}% registrado para ${selectedEmployee.name}.`);
  };

  const handleSaveTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || !access.canManageAll) return;
    const now = new Date().toISOString();
    const track: CareerTrack = {
      id: crypto.randomUUID(),
      name: tName.trim(),
      department: tDept.trim() || undefined,
      levels: tLevels.map((l, idx) => ({ ...l, order: idx + 1 })),
      createdAt: now,
      updatedAt: now
    };
    await db.careerTracks.put(track);
    setTrackOpen(false);
    setTName('');
    setTDept('');
    setFeedback(`Trilha de carreira "${track.name}" criada.`);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Seletor */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-primary-theme">
            Desenvolvimento, 1:1 &amp; Carreira
          </h2>
          <p className="text-base text-secondary-theme">
            {access.canManageAll
              ? 'Visão completa de RH/Admin para acompanhar 1:1s, trilhas, certificações e reajustes.'
              : 'Seu espaço pessoal de acompanhamento de carreira, 1:1s e certificações.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {access.canManageAll && (
            <>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="surface-elevated rounded-xl px-3.5 py-2 text-base text-primary-theme"
              >
                {visibleEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {!emp.active ? '(Desligado)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setTrackOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold text-base"
              >
                <Compass className="w-4 h-4" />
                Nova Trilha de Carreira
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      {selectedEmployee && (
        <>
          {/* 1. Progresso de Carreira */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="text-lg font-semibold text-primary-theme">
                    Trilha &amp; Progresso de Carreira
                  </h3>
                  <p className="text-base text-secondary-theme">
                    Cargo atual: <strong>{selectedEmployee.roleTitle}</strong> • Remuneração:{' '}
                    <strong>{formatBRL(selectedEmployee.monthlyCompensationCents)}</strong>
                  </p>
                </div>
              </div>

              {access.canManageAll && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedEmployee.careerTrackId || ''}
                    onChange={(e) => {
                      const trackId = e.target.value || null;
                      void db.employees.update(selectedEmployee.id, {
                        careerTrackId: trackId,
                        careerLevelOrder: trackId ? selectedEmployee.careerLevelOrder || 1 : undefined,
                        updatedAt: new Date().toISOString()
                      });
                    }}
                    className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
                  >
                    <option value="">Sem trilha vinculada</option>
                    {careerTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {selectedTrack && (
                    <select
                      value={selectedEmployee.careerLevelOrder || 1}
                      onChange={(e) =>
                        void db.employees.update(selectedEmployee.id, {
                          careerLevelOrder: Number(e.target.value),
                          updatedAt: new Date().toISOString()
                        })
                      }
                      className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
                    >
                      {selectedTrack.levels.map((lvl) => (
                        <option key={lvl.order} value={lvl.order}>
                          Nível {lvl.order}: {lvl.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {!selectedTrack ? (
              <div className="surface-elevated rounded-xl p-4 text-base text-secondary-theme">
                Nenhuma trilha de carreira vinculada a este colaborador ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {selectedTrack.levels.map((lvl) => {
                  const currentOrder = selectedEmployee.careerLevelOrder || 1;
                  const isCurrent = lvl.order === currentOrder;
                  const isDone = lvl.order < currentOrder;
                  return (
                    <div
                      key={lvl.order}
                      className={`surface-elevated rounded-xl p-4 border space-y-2 ${
                        isCurrent
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : isDone
                            ? 'border-cyan-500/30'
                            : 'border-transparent opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-primary-theme text-base">
                          {lvl.order}. {lvl.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-base font-semibold ${
                            isCurrent
                              ? 'bg-emerald-500 text-slate-950'
                              : isDone
                                ? 'bg-cyan-500/20 text-cyan-400'
                                : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {isCurrent ? 'Atual' : isDone ? 'Concluído' : `+${lvl.minRaisePercent}% mín.`}
                        </span>
                      </div>
                      {lvl.minRaisePercent > 0 && (
                        <div className="text-base text-amber-400 font-medium">
                          Aumento mínimo na promoção: +{lvl.minRaisePercent}%
                        </div>
                      )}
                      <ul className="space-y-1 text-base text-secondary-theme">
                        {lvl.qualifications.map((q, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Reuniões 1:1 & 3. Certificações */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1:1 */}
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-lg font-semibold text-primary-theme">
                    Reuniões 1:1 ({empOneOnOnes.length})
                  </h3>
                </div>
                {access.canManageAll && (
                  <button
                    type="button"
                    onClick={() => setOneOnOneOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
                  >
                    <Plus className="w-4 h-4" />
                    Nova 1:1
                  </button>
                )}
              </div>

              {empOneOnOnes.length === 0 ? (
                <p className="text-base text-secondary-theme">Nenhuma reunião 1:1 registrada.</p>
              ) : (
                <div className="space-y-3">
                  {empOneOnOnes.map((m) => (
                    <div key={m.id} className="surface-elevated rounded-xl p-4 space-y-2 text-base">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-primary-theme">
                          {formatDateBR(m.meetingDate)} • por {m.conductorName}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 font-semibold">
                          <Smile className="w-4 h-4" />
                          Clima {m.moodScore}/5
                        </span>
                      </div>
                      <p className="text-secondary-theme whitespace-pre-line">{m.agendaAndNotes}</p>
                      {access.canViewPrivateHrNotes && m.privateHrNotes && (
                        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-2.5 text-rose-300">
                          <strong>Nota Privada RH/Admin:</strong> {m.privateHrNotes}
                        </div>
                      )}
                      {m.actionItems.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="font-semibold text-primary-theme">Combinados:</div>
                          {m.actionItems.map((act) => (
                            <label
                              key={act.id}
                              className="flex items-center gap-2 cursor-pointer text-secondary-theme"
                            >
                              <input
                                type="checkbox"
                                checked={act.done}
                                onChange={() => void handleToggleAction(m, act.id)}
                                className="w-4 h-4 rounded"
                              />
                              <span className={act.done ? 'line-through opacity-60' : ''}>
                                {act.label}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Certificações */}
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  <h3 className="text-lg font-semibold text-primary-theme">
                    Certificações ({empCerts.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCertOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-base"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar
                </button>
              </div>

              {empCerts.length === 0 ? (
                <p className="text-base text-secondary-theme">Nenhuma certificação cadastrada.</p>
              ) : (
                <div className="space-y-3">
                  {empCerts.map((c) => {
                    const st = computeCertificationStatus(c, today);
                    return (
                      <div
                        key={c.id}
                        className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 text-base"
                      >
                        <div>
                          <div className="font-semibold text-primary-theme">{c.name}</div>
                          <div className="text-secondary-theme">
                            {c.issuer} • Emissão: {formatDateBR(c.issuedAt)}
                            {c.expiresAt ? ` • Validade: ${formatDateBR(c.expiresAt)}` : ''}
                          </div>
                          {c.credentialUrlOrCode && (
                            <div className="text-cyan-400">{c.credentialUrlOrCode}</div>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            st === 'expired'
                              ? 'bg-rose-500/20 text-rose-400'
                              : st === 'expiring_soon'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {st === 'expired' ? 'Vencida' : st === 'expiring_soon' ? 'Vence em breve' : 'Válida'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 4. Histórico de Aumentos Salariais */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <h3 className="text-lg font-semibold text-primary-theme">
                  Histórico de Aumentos Salariais &amp; Promoções
                </h3>
              </div>
              {access.canManageAll && (
                <button
                  type="button"
                  onClick={() => {
                    setRNewSalaryInput(
                      (selectedEmployee.monthlyCompensationCents / 100).toFixed(2).replace('.', ',')
                    );
                    setRaiseOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
                >
                  <Plus className="w-4 h-4" />
                  Registrar Aumento / Promoção
                </button>
              )}
            </div>

            {empAdjustments.length === 0 ? (
              <p className="text-base text-secondary-theme">
                Nenhum reajuste salarial registrado até o momento.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-base">
                  <thead className="surface-elevated text-secondary-theme">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Data</th>
                      <th className="px-4 py-3 font-semibold">Anterior &rarr; Novo</th>
                      <th className="px-4 py-3 font-semibold">Aumento %</th>
                      <th className="px-4 py-3 font-semibold">Motivo / Nível</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {empAdjustments.map((adj) => (
                      <tr key={adj.id}>
                        <td className="px-4 py-3 text-secondary-theme">
                          {formatDateBR(adj.effectiveDate)}
                        </td>
                        <td className="px-4 py-3 text-primary-theme">
                          {formatBRL(adj.previousSalaryCents)} &rarr;{' '}
                          <strong className="text-emerald-400">{formatBRL(adj.newSalaryCents)}</strong>
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-400">
                          +{adj.raisePercent}%
                        </td>
                        <td className="px-4 py-3 text-secondary-theme">
                          {adj.reason}
                          {adj.targetLevelName && (
                            <span
                              className={`ml-2 px-2 py-0.5 rounded-full font-semibold ${
                                adj.metMinimumRaise === false
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-cyan-500/20 text-cyan-400'
                              }`}
                            >
                              Nível: {adj.targetLevelName}
                            </span>
                          )}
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

      {/* Modal Nova 1:1 */}
      <Modal
        open={oneOnOneOpen}
        onClose={() => setOneOnOneOpen(false)}
        title={`Registrar 1:1 — ${selectedEmployee?.name || ''}`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveOneOnOne} className="space-y-4 text-base">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Data</label>
              <input
                type="date"
                required
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Clima / Humor (1–5)</label>
              <select
                value={mMood}
                onChange={(e) => setMMood(Number(e.target.value))}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Pauta &amp; Anotações *</label>
            <textarea
              rows={3}
              required
              value={mAgenda}
              onChange={(e) => setMAgenda(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">
              Combinados / Ações (1 por linha)
            </label>
            <textarea
              rows={2}
              value={mActionsText}
              onChange={(e) => setMActionsText(e.target.value)}
              placeholder="Ex.: Concluir certificação AWS até dia 30"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-rose-400 mb-1">
              Nota Privada (visível apenas para RH e Admin)
            </label>
            <textarea
              rows={2}
              value={mPrivateNotes}
              onChange={(e) => setMPrivateNotes(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOneOnOneOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar 1:1
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Certificação */}
      <Modal
        open={certOpen}
        onClose={() => setCertOpen(false)}
        title="Adicionar Certificação"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveCert} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Nome da Certificação *</label>
            <input
              type="text"
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Instituição Emissora *</label>
            <input
              type="text"
              required
              value={cIssuer}
              onChange={(e) => setCIssuer(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Emissão</label>
              <input
                type="date"
                required
                value={cIssuedAt}
                onChange={(e) => setCIssuedAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Validade (opcional)</label>
              <input
                type="date"
                value={cExpiresAt}
                onChange={(e) => setCExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Código / Link da Credencial</label>
            <input
              type="text"
              value={cCredential}
              onChange={(e) => setCCredential(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCertOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold"
            >
              Salvar Certificação
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Aumento / Promoção */}
      <Modal
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        title={`Registrar Aumento / Promoção — ${selectedEmployee?.name || ''}`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveRaise} className="space-y-4 text-base">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Novo Salário (R$) *</label>
              <input
                type="text"
                required
                value={rNewSalaryInput}
                onChange={(e) => setRNewSalaryInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vigência</label>
              <input
                type="date"
                required
                value={rEffectiveDate}
                onChange={(e) => setREffectiveDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          {selectedTrack && (
            <div>
              <label className="block text-secondary-theme mb-1">
                Promoção para Nível da Trilha (opcional)
              </label>
              <select
                value={rTargetLevelOrder}
                onChange={(e) =>
                  setRTargetLevelOrder(e.target.value === '' ? '' : Number(e.target.value))
                }
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Apenas reajuste (mesmo nível)</option>
                {selectedTrack.levels.map((l) => (
                  <option key={l.order} value={l.order}>
                    {l.order}. {l.name} (mín. +{l.minRaisePercent}%)
                  </option>
                ))}
              </select>
            </div>
          )}

          {raisePreview && (
            <div
              className={`rounded-xl p-3 border ${
                raisePreview.metMinimumRaise
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              Variação calculada: <strong>+{raisePreview.raisePercent}%</strong>
              {raisePreview.minRequiredPercent !== null && !raisePreview.metMinimumRaise && (
                <div className="flex items-center gap-1.5 mt-1">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Abaixo do mínimo da trilha (+{raisePreview.minRequiredPercent}%).
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-secondary-theme mb-1">Motivo *</label>
            <input
              type="text"
              required
              value={rReason}
              onChange={(e) => setRReason(e.target.value)}
              placeholder="Mérito, promoção para Pleno, dissídio..."
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRaiseOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Aplicar Reajuste
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Nova Trilha de Carreira */}
      <Modal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        title="Criar Trilha de Carreira"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveTrack} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Nome da Trilha *</label>
              <input
                type="text"
                required
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="Ex.: Engenharia / Operações / Comercial"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Área / Departamento</label>
              <input
                type="text"
                value={tDept}
                onChange={(e) => setTDept(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-primary-theme">Níveis &amp; Aumento Mínimo (%)</div>
            {tLevels.map((lvl, idx) => (
              <div key={idx} className="surface-elevated rounded-xl p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={lvl.name}
                    onChange={(e) =>
                      setTLevels((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                      )
                    }
                    placeholder="Nome do nível"
                    className="sm:col-span-2 surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                  <input
                    type="number"
                    min={0}
                    value={lvl.minRaisePercent}
                    onChange={(e) =>
                      setTLevels((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, minRaisePercent: Number(e.target.value) || 0 } : x
                        )
                      )
                    }
                    placeholder="% mín."
                    className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                </div>
                <input
                  type="text"
                  value={lvl.qualifications.join('; ')}
                  onChange={(e) =>
                    setTLevels((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? {
                              ...x,
                              qualifications: e.target.value
                                .split(';')
                                .map((s) => s.trim())
                                .filter(Boolean)
                            }
                          : x
                      )
                    )
                  }
                  placeholder="Qualificações separadas por ; (ponto e vírgula)"
                  className="w-full surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTrackOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Trilha
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
