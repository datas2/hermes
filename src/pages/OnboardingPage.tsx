import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, Rocket, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { addDaysISO, formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { OnboardingChecklist } from '../types/finance';

const DEFAULT_STEPS = [
  'Boas-vindas e alinhamento de kickoff',
  'Envio de acessos e credenciais',
  'Configuração inicial / importação de dados',
  'Treinamento da equipe do cliente',
  'Validação final e Go-Live'
];

export function OnboardingPage() {
  const { onboardings, partners, employees } = useFinanceData();
  const today = todayISO();
  const [modalOpen, setModalOpen] = useState(false);
  const [partnerId, setPartnerId] = useState('');
  const [title, setTitle] = useState('Implantação 30 Dias');
  const [assignee, setAssignee] = useState('');
  const [hoursSpent, setHoursSpent] = useState(0);
  const [targetDate, setTargetDate] = useState(addDaysISO(today, 30));

  const customers = useMemo(() => partners.filter((p) => p.role !== 'supplier'), [partners]);
  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId || !title.trim()) return;
    const now = new Date().toISOString();
    await db.onboardings.put({
      id: crypto.randomUUID(),
      partnerId,
      title: title.trim(),
      assignee: assignee.trim() || undefined,
      hoursSpent,
      steps: DEFAULT_STEPS.map((label) => ({
        id: crypto.randomUUID(),
        label,
        done: false
      })),
      startDate: today,
      targetDate,
      status: 'active',
      createdAt: now,
      updatedAt: now
    });
    setModalOpen(false);
  };

  const handleToggleStep = async (ob: OnboardingChecklist, stepId: string) => {
    const nextSteps = ob.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
    const allDone = nextSteps.every((s) => s.done);
    await db.onboardings.update(ob.id, {
      steps: nextSteps,
      status: allDone ? 'completed' : 'active',
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Rocket className="w-5 h-5 text-emerald-400" />
            Onboarding de Novos Clientes (Primeiros 30 Dias)
          </h3>
          <p className="text-base text-secondary-theme">
            Garanta que todo cliente novo conclua as etapas de implantação sem risco de abandono
            precoce.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPartnerId(customers[0]?.id || '');
            setAssignee(employees[0]?.name || '');
            setHoursSpent(0);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Onboarding
        </button>
      </div>

      {onboardings.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center text-secondary-theme">
          Nenhum onboarding ativo no momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {onboardings.map((ob) => {
            const p = partnerMap.get(ob.partnerId);
            const doneCount = ob.steps.filter((s) => s.done).length;
            const pct = ob.steps.length > 0 ? Math.round((doneCount / ob.steps.length) * 100) : 0;

            return (
              <div key={ob.id} className="surface-card rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-primary-theme">{p?.name || 'Cliente'}</p>
                    <p className="text-secondary-theme">
                      {ob.title} • Meta: {formatDateBR(ob.targetDate)}
                      {ob.assignee ? ` • Resp.: ${ob.assignee}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        ob.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-cyan-500/15 text-cyan-400'
                      }`}
                    >
                      {pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => void db.onboardings.delete(ob.id)}
                      className="p-1 text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </div>

                <div className="space-y-1.5 pt-1">
                  {ob.steps.map((st) => (
                    <label
                      key={st.id}
                      className="flex items-center gap-2.5 cursor-pointer text-primary-theme"
                    >
                      <input
                        type="checkbox"
                        checked={st.done}
                        onChange={() => void handleToggleStep(ob, st.id)}
                      />
                      <span className={st.done ? 'line-through text-muted-theme' : ''}>
                        {st.label}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-theme">
                  <span className="text-muted-theme inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {ob.hoursSpent || 0}h gastas
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void db.onboardings.update(ob.id, {
                        hoursSpent: (ob.hoursSpent || 0) + 1,
                        updatedAt: new Date().toISOString()
                      })
                    }
                    className="px-2.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-semibold"
                  >
                    +1h
                  </button>
                </div>

                {ob.status === 'completed' && (
                  <p className="text-emerald-400 font-semibold flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Cliente em Go-Live!
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Iniciar Onboarding">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Cliente</label>
            <select
              required
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Título</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Prazo Go-Live</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Responsável / Treinador</label>
              <input
                type="text"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Horas Iniciais</label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={hoursSpent}
                onChange={(e) => setHoursSpent(Number(e.target.value) || 0)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Iniciar Checklist
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
