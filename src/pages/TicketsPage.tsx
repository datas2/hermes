import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  ImagePlus,
  LayoutGrid,
  LifeBuoy,
  List,
  MessageSquare,
  Pencil,
  Plus,
  Star,
  Trash2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { filesToInlineImages } from '../lib/imageFiles';
import { formatDateBR } from '../lib/format';
import { Modal } from '../components/Modal';
import type {
  InlineImage,
  SupportTicket,
  TicketPriority,
  TicketStatus,
  TicketStatusEntry
} from '../types/finance';

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  critical: 'Crítica'
};

const STATUS_COLUMNS: Array<{ id: TicketStatus; label: string; color: string }> = [
  { id: 'open', label: 'Aberto', color: 'border-slate-600' },
  { id: 'in_progress', label: 'Em Atendimento', color: 'border-cyan-500/40' },
  { id: 'waiting_customer', label: 'Aguardando Cliente', color: 'border-amber-500/40' },
  { id: 'resolved', label: 'Resolvido', color: 'border-emerald-500/40' }
];

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Aberto',
  in_progress: 'Em Atendimento',
  waiting_customer: 'Aguardando Cliente',
  resolved: 'Resolvido'
};

export function TicketsPage() {
  const { user } = useAuth();
  const { tickets, partners, workOrders, employees, financeSettings, knowledgeArticles } =
    useFinanceData();
  const nowIso = new Date().toISOString();

  const slaPolicy = financeSettings?.slaPolicy ?? {
    criticalHours: 4,
    highHours: 8,
    mediumHours: 24,
    lowHours: 48
  };

  const getSlaHoursForPriority = (prio: TicketPriority): number => {
    if (prio === 'critical') return slaPolicy.criticalHours;
    if (prio === 'high') return slaPolicy.highHours;
    if (prio === 'medium') return slaPolicy.mediumHours;
    return slaPolicy.lowHours;
  };

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [detailTicketId, setDetailTicketId] = useState<string | null>(null);
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [newCommentText, setNewCommentText] = useState('');
  const [resolveTicket, setResolveTicket] = useState<SupportTicket | null>(null);
  const [csatScore, setCsatScore] = useState(5);

  // Create form
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [workOrderId, setWorkOrderId] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('duvida');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [assignee, setAssignee] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<InlineImage[]>([]);

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const customers = useMemo(() => partners.filter((p) => p.role !== 'supplier'), [partners]);
  const detailTicket = useMemo(
    () => tickets.find((t) => t.id === detailTicketId) || null,
    [tickets, detailTicketId]
  );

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
    const now = new Date();
    const nowStr = now.toISOString();
    const slaHours = getSlaHoursForPriority(priority);
    const slaDueAt = new Date(now.getTime() + slaHours * 3600_000).toISOString();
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
      statusHistory: [{ status: 'open', enteredAt: nowStr }],
      assignee: assignee.trim() || undefined,
      slaDueAt,
      slaHoursApplied: slaHours,
      description: description.trim() || undefined,
      images,
      createdAt: nowStr,
      updatedAt: nowStr
    });
    setTitle('');
    setDescription('');
    setImages([]);
    setModalOpen(false);
  };

  const buildNextStatusHistory = (
    ticket: SupportTicket,
    nextStatus: TicketStatus,
    nowStr: string
  ): TicketStatusEntry[] => {
    const history = (ticket.statusHistory || [{ status: ticket.status, enteredAt: ticket.createdAt }]).map(
      (entry, idx, arr) =>
        idx === arr.length - 1 && !entry.exitedAt ? { ...entry, exitedAt: nowStr } : entry
    );
    return [...history, { status: nextStatus, enteredAt: nowStr }];
  };

  const handleChangeStatus = async (ticket: SupportTicket, nextStatus: TicketStatus) => {
    if (nextStatus === 'resolved') {
      setCsatScore(5);
      setResolveTicket(ticket);
      return;
    }
    const nowStr = new Date().toISOString();
    await db.tickets.update(ticket.id, {
      status: nextStatus,
      statusHistory: buildNextStatusHistory(ticket, nextStatus, nowStr),
      resolvedAt: undefined,
      updatedAt: nowStr
    });
  };

  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTicket) return;
    const nowStr = new Date().toISOString();
    await db.tickets.update(resolveTicket.id, {
      status: 'resolved',
      statusHistory: buildNextStatusHistory(resolveTicket, 'resolved', nowStr),
      resolvedAt: nowStr,
      csatScore,
      updatedAt: nowStr
    });
    setResolveTicket(null);
  };

  const handleSaveDescription = async () => {
    if (!detailTicket) return;
    await db.tickets.update(detailTicket.id, {
      description: descDraft.trim() || undefined,
      updatedAt: new Date().toISOString()
    });
    setEditingDesc(false);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTicket || !newCommentText.trim()) return;
    const now = new Date().toISOString();
    const comment = {
      id: crypto.randomUUID(),
      author: user?.name || user?.email || 'Equipe',
      text: newCommentText.trim(),
      createdAt: now
    };
    await db.tickets.update(detailTicket.id, {
      comments: [...(detailTicket.comments || []), comment],
      updatedAt: now
    });
    setNewCommentText('');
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

      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-base font-semibold ${
              viewMode === 'kanban'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-base font-semibold ${
              viewMode === 'list'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            <List className="w-4 h-4" />
            Lista
          </button>

          {viewMode === 'list' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
              className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
            >
              <option value="all">Todos os status</option>
              {STATUS_COLUMNS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setPartnerId(customers[0]?.id || '');
            setAssignee(employees[0]?.name || '');
            setImages([]);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Chamado
        </button>
        </div>
        <p className="text-muted-theme">
          Política de SLA vigente ({financeSettings?.slaPolicy?.updatedBy ? `definida por ${financeSettings.slaPolicy.updatedBy}` : 'padrão'} — editável pelo Admin em Configurações): Crítica {slaPolicy.criticalHours}h • Alta {slaPolicy.highHours}h • Média {slaPolicy.mediumHours}h • Baixa {slaPolicy.lowHours}h
        </p>
      </div>

      {/* Kanban or List */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {STATUS_COLUMNS.map((col, idx) => {
            const colTickets = tickets.filter((t) => t.status === col.id);
            const nextCol = STATUS_COLUMNS[idx + 1];

            return (
              <div
                key={col.id}
                className={`surface-card rounded-2xl p-3.5 border-t-4 ${col.color} space-y-3`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-primary-theme">{col.label}</h4>
                  <span className="px-2 py-0.5 rounded-full surface-elevated text-secondary-theme">
                    {colTickets.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colTickets.map((tk) => {
                    const p = partnerMap.get(tk.partnerId);
                    const slaOver = tk.status !== 'resolved' && tk.slaDueAt < nowIso;

                    return (
                      <div key={tk.id} className="surface-elevated rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailTicketId(tk.id)}
                            className="text-left min-w-0 hover:text-cyan-400 transition-colors"
                          >
                            <p className="font-semibold text-primary-theme truncate">
                              {tk.code} — {tk.title}
                            </p>
                            <p className="text-muted-theme truncate">{p?.name || 'Cliente'}</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailTicketId(tk.id)}
                            title="Ler / Abrir chamado"
                            className="p-1 text-cyan-400 shrink-0"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full font-medium ${
                              tk.priority === 'critical' || tk.priority === 'high'
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-cyan-500/15 text-cyan-400'
                            }`}
                          >
                            {PRIORITY_LABELS[tk.priority]}
                          </span>
                          <span className={slaOver ? 'text-rose-400 font-semibold' : 'text-muted-theme'}>
                            SLA: {formatDateBR(tk.slaDueAt)}
                          </span>
                        </div>

                        {tk.csatScore && (
                          <p className="text-amber-400 inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5" />
                            CSAT: {tk.csatScore}/5
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-theme">
                          <button
                            type="button"
                            onClick={() => void db.tickets.delete(tk.id)}
                            className="p-1 text-secondary-theme hover:text-rose-400"
                            title="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          {nextCol && (
                            <button
                              type="button"
                              onClick={() => void handleChangeStatus(tk, nextCol.id)}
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
      ) : (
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
                          <button
                            type="button"
                            onClick={() => setDetailTicketId(tk.id)}
                            className="text-left hover:text-cyan-400"
                          >
                            <p className="font-semibold text-primary-theme">
                              {tk.code} — {tk.title}
                            </p>
                            <p className="text-muted-theme">
                              {tk.category} {tk.assignee ? `• ${tk.assignee}` : ''}
                            </p>
                          </button>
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
                        <td
                          className={`py-3 px-4 ${
                            slaOver ? 'text-rose-400 font-semibold' : 'text-secondary-theme'
                          }`}
                        >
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
                          <button
                            type="button"
                            onClick={() => setDetailTicketId(tk.id)}
                            title="Ler Chamado"
                            className="p-1.5 text-cyan-400 mr-1"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {tk.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() => void handleChangeStatus(tk, 'resolved')}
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
      )}

      {/* Modal Novo Chamado */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Abrir Chamado / Ticket"
        maxWidthClass="max-w-2xl"
      >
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
              <label className="block text-secondary-theme mb-1">SLA Calculado pela Política</label>
              <div className="surface-elevated rounded-xl px-3 py-2 text-cyan-400 font-semibold">
                {getSlaHoursForPriority(priority)}h a partir da abertura
              </div>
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

          <div>
            <label className="block text-secondary-theme mb-1">Descrição / Detalhes</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva o problema, solicitação ou passos para reproduzir..."
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Prints / Imagens (opcional)</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={async (e) => {
                if (!e.target.files) return;
                const added = await filesToInlineImages(e.target.files);
                setImages((prev) => [...prev, ...added]);
              }}
              className="w-full text-secondary-theme file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-primary-theme"
            />
            {images.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {images.map((img) => (
                  <img
                    key={img.id}
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-16 h-16 object-cover rounded-lg border border-theme"
                  />
                ))}
              </div>
            )}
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

      {/* Modal Leitura / Detalhes do Chamado */}
      <Modal
        open={Boolean(detailTicket)}
        onClose={() => {
          setDetailTicketId(null);
          setEditingDesc(false);
        }}
        title={detailTicket ? `${detailTicket.code} — ${detailTicket.title}` : 'Chamado'}
        subtitle={
          detailTicket
            ? `Cliente: ${partnerMap.get(detailTicket.partnerId)?.name || '—'} • SLA: ${formatDateBR(detailTicket.slaDueAt)}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {detailTicket && (
          <div className="space-y-4 text-base">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 surface-elevated rounded-xl p-4">
              <div>
                <span className="text-muted-theme block">Status Atual</span>
                <select
                  value={detailTicket.status}
                  onChange={(e) =>
                    void handleChangeStatus(detailTicket, e.target.value as TicketStatus)
                  }
                  className="mt-1 w-full surface-card rounded-lg px-2.5 py-1.5 text-primary-theme font-semibold"
                >
                  {STATUS_COLUMNS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="text-muted-theme block">Prioridade</span>
                <span className="font-semibold text-primary-theme">
                  {PRIORITY_LABELS[detailTicket.priority]}
                </span>
              </div>
              <div>
                <span className="text-muted-theme block">Responsável</span>
                <span className="font-semibold text-primary-theme">
                  {detailTicket.assignee || 'Não atribuído'}
                </span>
              </div>
              <div className="sm:col-span-3">
                <span className="text-muted-theme block mb-1">
                  POP / FAQ usado no atendimento (rastreio de uso)
                </span>
                <select
                  value={detailTicket.linkedArticleId || ''}
                  onChange={(e) =>
                    void db.tickets.update(detailTicket.id, {
                      linkedArticleId: e.target.value || null,
                      updatedAt: new Date().toISOString()
                    })
                  }
                  className="w-full surface-card rounded-lg px-2.5 py-1.5 text-primary-theme"
                >
                  <option value="">Nenhum POP/FAQ vinculado</option>
                  {knowledgeArticles.map((art) => (
                    <option key={art.id} value={art.id}>
                      {art.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="surface-elevated rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-primary-theme">Descrição</p>
                {!editingDesc && (
                  <button
                    type="button"
                    onClick={() => {
                      setDescDraft(detailTicket.description || '');
                      setEditingDesc(true);
                    }}
                    className="inline-flex items-center gap-1 text-cyan-400 hover:underline font-medium"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar descrição
                  </button>
                )}
              </div>
              {editingDesc ? (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingDesc(false)}
                      className="px-3 py-1.5 rounded-lg surface-card text-secondary-theme"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveDescription()}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                    >
                      Salvar Descrição
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-secondary-theme whitespace-pre-line">
                  {detailTicket.description || 'Nenhuma descrição detalhada informada.'}
                </p>
              )}
            </div>

            {/* Comentários do Chamado */}
            <div className="surface-elevated rounded-xl p-4 space-y-3">
              <p className="font-semibold text-primary-theme flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-cyan-400" />
                Comentários ({detailTicket.comments?.length || 0})
              </p>

              <form onSubmit={(e) => void handleAddComment(e)} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Adicionar comentário ou atualização..."
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  className="flex-1 surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
                >
                  Enviar
                </button>
              </form>

              {detailTicket.comments && detailTicket.comments.length > 0 && (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {detailTicket.comments.map((cm) => (
                    <div key={cm.id} className="surface-card rounded-lg p-3 space-y-1">
                      <div className="flex justify-between text-muted-theme">
                        <span className="font-semibold text-cyan-400">{cm.author}</span>
                        <span>{formatDateBR(cm.createdAt)}</span>
                      </div>
                      <p className="text-primary-theme whitespace-pre-line">{cm.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailTicket.images && detailTicket.images.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-primary-theme">Imagens Anexadas</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detailTicket.images.map((img) => (
                    <a
                      key={img.id}
                      href={img.dataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl overflow-hidden border border-theme"
                    >
                      <img src={img.dataUrl} alt={img.name} className="w-full max-h-64 object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold px-3.5 py-2">
                <ImagePlus className="w-4 h-4" />
                Anexar Imagem
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    if (!e.target.files) return;
                    const added = await filesToInlineImages(e.target.files);
                    await db.tickets.update(detailTicket.id, {
                      images: [...(detailTicket.images || []), ...added],
                      updatedAt: new Date().toISOString()
                    });
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setDetailTicketId(null)}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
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
