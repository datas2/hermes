import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, LifeBuoy, Plus, Star, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { addDaysISO, formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { SupportTicket, TicketPriority, TicketStatus } from '../types/finance';

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  critical: 'Crítica'
};

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Aberto',
  in_progress: 'Em Atendimento',
  waiting_customer: 'Aguardando Cliente',
  resolved: 'Resolvido'
};

export function TicketsPage() {
  const { tickets, partners, workOrders, employees } = useFinanceData();
  const nowIso = new Date().toISOString();
  const today = todayISO();

  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [resolveTicket, setResolveTicket] = useState<SupportTicket | null>(null);
  const [csatScore, setCsatScore] = useState(5);

  // Form
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [workOrderId, setWorkOrderId] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('duvida');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [assignee, setAssignee] = useState('');
  const [slaDate, setSlaDate] = useState(addDaysISO(today, 2));
  const [description, setDescription] = useState('');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const customers = useMemo(() => partners.filter((p) => p.role !== 'supplier'), [partners]);

  const overdueSla = useMemo(
    () => tickets.filter((t) => t.status !== 'resolved' && t.slaDueAt < nowIso),
    [tickets, nowIso]
  );

  const filtered = useMemo(
    () => tickets.filter((t) => statusFilter === 'all' || t.status === statusFilter),
    [tickets, statusFilter]
  );

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !partnerId) return;
    const now = new Date().toISOString();
    const code = `CH-${String(tickets.length + 1).padStart(3, '0')}`;
    await db.tickets.put({
      id: crypto.randomUUID(),
      code,
      title: title.trim(),
      partnerId,
      workOrderId: workOrderId || null,
      category,
      priority,
      status: 'open',
      assignee: assignee.trim() || undefined,
      slaDueAt: `${slaDate}T18:00:00`,
      description: description.trim() || undefined,
      createdAt: now,
      updatedAt: now
    });
    setTitle('');
    setDescription('');
    setModalOpen(false);
  };

  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTicket) return;
    const now = new Date().toISOString();
    await db.tickets.update(resolveTicket.id, {
      status: 'resolved',
      resolvedAt: now,
      csatScore,
      updatedAt: now
    });
    setResolveTicket(null);
  };

  return (
    <div className="space-y-6">
      {overdueSla.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center gap-3 text-base text-rose-300">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>
            <strong>{overdueSla.length}</strong> chamado(s) com prazo de SLA vencido!
          </span>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['all', 'open', 'in_progress', 'waiting_customer', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-base font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme'
              }`}
            >
              {st === 'all' ? 'Todos' : STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setPartnerId(customers[0]?.id || '');
            setAssignee(employees[0]?.name || '');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Chamado
        </button>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Chamado</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Prioridade</th>
                <th className="py-3 px-4">SLA Limite</th>
                <th className="py-3 px-4">Status / CSAT</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-secondary-theme">
                    <LifeBuoy className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
                    Nenhum chamado registrado.
                  </td>
                </tr>
              ) : (
                filtered.map((tk) => {
                  const p = partnerMap.get(tk.partnerId);
                  const slaOver = tk.status !== 'resolved' && tk.slaDueAt < nowIso;
                  return (
                    <tr key={tk.id} className="hover:bg-slate-800/20">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-primary-theme">
                          {tk.code} — {tk.title}
                        </p>
                        <p className="text-muted-theme">
                          {tk.category} {tk.assignee ? `• ${tk.assignee}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">{p?.name || '—'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                            tk.priority === 'critical' || tk.priority === 'high'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-cyan-500/15 text-cyan-400'
                          }`}
                        >
                          {PRIORITY_LABELS[tk.priority]}
                        </span>
                      </td>
                      <td className={`py-3 px-4 ${slaOver ? 'text-rose-400 font-semibold' : 'text-secondary-theme'}`}>
                        {formatDateBR(tk.slaDueAt)} {slaOver ? '(Atrasado)' : ''}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-primary-theme font-medium">
                          {STATUS_LABELS[tk.status]}
                        </span>
                        {tk.csatScore && (
                          <span className="ml-2 inline-flex items-center gap-1 text-amber-400">
                            <Star className="w-3.5 h-3.5" />
                            {tk.csatScore}/5
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {tk.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCsatScore(5);
                              setResolveTicket(tk);
                            }}
                            title="Resolver Chamado"
                            className="p-1.5 text-emerald-400 mr-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.tickets.delete(tk.id)}
                          className="p-1.5 text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Novo Chamado */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Abrir Chamado / Ticket">
        <form onSubmit={(e) => void handleSaveTicket(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Assunto / Título</label>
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
                required
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Selecione...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">OS Vinculada (opcional)</label>
              <select
                value={workOrderId}
                onChange={(e) => setWorkOrderId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Nenhuma</option>
                {workOrders.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="duvida">Dúvida</option>
                <option value="problema">Problema / Bug</option>
                <option value="solicitacao">Solicitação</option>
                <option value="campo">Atendimento em Campo</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Prioridade</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="low">Baixa</option>
                <option value="medium">Média</option>
                <option value="high">Alta</option>
                <option value="critical">Crítica</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Prazo SLA</label>
              <input
                type="date"
                value={slaDate}
                onChange={(e) => setSlaDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Responsável</label>
              <input
                type="text"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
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
              Abrir Chamado
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Resolver + CSAT */}
      <Modal
        open={Boolean(resolveTicket)}
        onClose={() => setResolveTicket(null)}
        title="Resolver Chamado & Registrar CSAT"
        subtitle={resolveTicket?.title}
      >
        <form onSubmit={(e) => void handleConfirmResolve(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Nota de Satisfação do Cliente (CSAT 1 a 5)
            </label>
            <select
              value={csatScore}
              onChange={(e) => setCsatScore(Number(e.target.value))}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value={5}>5 — Muito Satisfeito</option>
              <option value={4}>4 — Satisfeito</option>
              <option value={3}>3 — Neutro</option>
              <option value={2}>2 — Insatisfeito</option>
              <option value={1}>1 — Muito Insatisfeito</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveTicket(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Confirmar Resolução
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
