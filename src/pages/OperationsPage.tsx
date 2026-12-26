import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  ClipboardList,
  Clock,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { addDaysISO, formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { WorkOrder, WorkOrderStage, WorkOrderTask } from '../types/finance';

const STAGES: Array<{ id: WorkOrderStage; label: string; color: string }> = [
  { id: 'todo', label: 'A Fazer', color: 'border-slate-600' },
  { id: 'in_progress', label: 'Em Execução', color: 'border-cyan-500/40' },
  { id: 'review', label: 'Em Aprovação', color: 'border-amber-500/40' },
  { id: 'done', label: 'Concluído', color: 'border-emerald-500/40' }
];

export function OperationsPage() {
  const { workOrders, partners, employees } = useFinanceData();
  const today = todayISO();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState(addDaysISO(today, 10));
  const [budgetInput, setBudgetInput] = useState('0,00');
  const [actualInput, setActualInput] = useState('0,00');
  const [hourlyRateInput, setHourlyRateInput] = useState('120,00');
  const [tasks, setTasks] = useState<WorkOrderTask[]>([]);
  const [newTaskLabel, setNewTaskLabel] = useState('');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const overdueOrders = useMemo(
    () => workOrders.filter((w) => w.stage !== 'done' && w.dueDate < today),
    [workOrders, today]
  );

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setPartnerId(partners.find((p) => p.role !== 'supplier')?.id || '');
    setAssignee(employees[0]?.name || '');
    setDueDate(addDaysISO(today, 10));
    setBudgetInput('0,00');
    setActualInput('0,00');
    setHourlyRateInput('120,00');
    setTasks([]);
    setNewTaskLabel('');
    setModalOpen(true);
  };

  const openEdit = (w: WorkOrder) => {
    setEditingId(w.id);
    setTitle(w.title);
    setPartnerId(w.partnerId || '');
    setAssignee(w.assignee || '');
    setDueDate(w.dueDate);
    setBudgetInput((w.budgetedCostCents / 100).toFixed(2).replace('.', ','));
    setActualInput((w.actualCostCents / 100).toFixed(2).replace('.', ','));
    setHourlyRateInput(((w.hourlyRateCents ?? 120_00) / 100).toFixed(2).replace('.', ','));
    setTasks(w.tasks);
    setNewTaskLabel('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const payload = {
      title: title.trim(),
      partnerId: partnerId || null,
      assignee: assignee.trim() || undefined,
      dueDate,
      budgetedCostCents: parseBRLInput(budgetInput),
      actualCostCents: parseBRLInput(actualInput),
      hourlyRateCents: parseBRLInput(hourlyRateInput) || 120_00,
      tasks,
      updatedAt: now
    };

    if (editingId) {
      await db.workOrders.update(editingId, payload);
    } else {
      const code = `OS-${String(workOrders.length + 1).padStart(3, '0')}`;
      await db.workOrders.put({
        id: crypto.randomUUID(),
        code,
        stage: 'todo',
        ...payload,
        createdAt: now
      });
    }
    setModalOpen(false);
  };

  const handleToggleTask = async (w: WorkOrder, taskId: string) => {
    const nextTasks = w.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    await db.workOrders.update(w.id, {
      tasks: nextTasks,
      updatedAt: new Date().toISOString()
    });
  };

  const handleAdvance = async (w: WorkOrder, nextStage: WorkOrderStage) => {
    const now = new Date().toISOString();
    await db.workOrders.update(w.id, {
      stage: nextStage,
      completedAt: nextStage === 'done' ? today : undefined,
      updatedAt: now
    });
  };

  const handleLogHours = async (w: WorkOrder, hoursToAdd: number) => {
    const rate = w.hourlyRateCents ?? 120_00;
    const extraCost = Math.round(hoursToAdd * rate);
    await db.workOrders.update(w.id, {
      loggedHours: (w.loggedHours || 0) + hoursToAdd,
      actualCostCents: w.actualCostCents + extraCost,
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="space-y-6">
      {overdueOrders.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center gap-3 text-base text-rose-300">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>
            <strong>{overdueOrders.length}</strong> projeto(s) / OS com prazo de entrega vencido!
          </span>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-cyan-400" />
            Operações — Projetos &amp; Ordens de Serviço
          </h3>
          <p className="text-base text-secondary-theme">
            Acompanhe a entrega do que foi vendido: etapas, checklist, prazos e custo real vs.
            orçado.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Nova OS / Projeto
        </button>
      </div>

      {/* Kanban */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {STAGES.map((col, idx) => {
          const items = workOrders.filter((w) => w.stage === col.id);
          const nextCol = STAGES[idx + 1];
          return (
            <div
              key={col.id}
              className={`surface-card rounded-2xl p-3.5 border-t-4 ${col.color} space-y-3`}
            >
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-primary-theme">{col.label}</h4>
                <span className="px-2 py-0.5 rounded-full surface-elevated text-secondary-theme">
                  {items.length}
                </span>
              </div>

              <div className="space-y-3">
                {items.map((w) => {
                  const p = w.partnerId ? partnerMap.get(w.partnerId) : undefined;
                  const overdue = w.stage !== 'done' && w.dueDate < today;
                  const doneCount = w.tasks.filter((t) => t.done).length;
                  const overBudget =
                    w.budgetedCostCents > 0 && w.actualCostCents > w.budgetedCostCents;

                  return (
                    <div key={w.id} className="surface-elevated rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-primary-theme truncate">
                            {w.code} — {w.title}
                          </p>
                          <p className="text-muted-theme truncate">
                            {p?.name || 'Interno'} {w.assignee ? `• ${w.assignee}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEdit(w)}
                          className="p-1 text-secondary-theme hover:text-cyan-400"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>

                      <p className={overdue ? 'text-rose-400 font-semibold' : 'text-muted-theme'}>
                        Prazo: {formatDateBR(w.dueDate)} {overdue ? '(Atrasada)' : ''}
                      </p>

                      {w.budgetedCostCents > 0 && (
                        <p className={overBudget ? 'text-rose-400' : 'text-secondary-theme'}>
                          Custo: {formatBRL(w.actualCostCents)} / {formatBRL(w.budgetedCostCents)}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 text-base">
                        <span className="text-muted-theme inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {w.loggedHours || 0}h apontadas
                        </span>
                        {w.stage !== 'done' && (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => void handleLogHours(w, 1)}
                              className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-semibold"
                            >
                              +1h
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleLogHours(w, 2)}
                              className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-semibold"
                            >
                              +2h
                            </button>
                          </div>
                        )}
                      </div>

                      {w.tasks.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-theme">
                          <p className="text-muted-theme flex items-center gap-1">
                            <CheckSquare className="w-3.5 h-3.5" />
                            Checklist ({doneCount}/{w.tasks.length})
                          </p>
                          {w.tasks.slice(0, 3).map((t) => (
                            <label
                              key={t.id}
                              className="flex items-center gap-2 text-primary-theme cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={t.done}
                                onChange={() => void handleToggleTask(w, t.id)}
                              />
                              <span className={t.done ? 'line-through text-muted-theme' : ''}>
                                {t.label}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 border-t border-theme">
                        <button
                          type="button"
                          onClick={() => void db.workOrders.delete(w.id)}
                          className="p-1 text-secondary-theme hover:text-rose-400"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {nextCol && (
                          <button
                            type="button"
                            onClick={() => void handleAdvance(w, nextCol.id)}
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-semibold"
                          >
                            {nextCol.label}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Editar OS / Projeto' : 'Nova OS / Projeto'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Cliente</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Projeto Interno</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Responsável pela Entrega</label>
              <input
                type="text"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Prazo de Entrega</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-secondary-theme mb-1">Custo Orçado</label>
                <input
                  type="text"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Custo Real</label>
                <input
                  type="text"
                  value={actualInput}
                  onChange={(e) => setActualInput(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-secondary-theme mb-1">Valor Hora Técnica (R$/h)</label>
                <input
                  type="text"
                  value={hourlyRateInput}
                  onChange={(e) => setHourlyRateInput(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-2">
            <label className="block font-semibold text-primary-theme">Checklist de Entrega</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Nova tarefa..."
                value={newTaskLabel}
                onChange={(e) => setNewTaskLabel(e.target.value)}
                className="flex-1 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTaskLabel.trim()) return;
                  setTasks((prev) => [
                    ...prev,
                    { id: crypto.randomUUID(), label: newTaskLabel.trim(), done: false }
                  ]);
                  setNewTaskLabel('');
                }}
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                + Tarefa
              </button>
            </div>
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between surface-card rounded-lg px-3 py-1.5">
                <span>{t.label}</span>
                <button
                  type="button"
                  onClick={() => setTasks((prev) => prev.filter((x) => x.id !== t.id))}
                  className="text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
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
              Salvar OS
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
