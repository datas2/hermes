import React, { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  CheckCircle2,
  ClipboardList,
  Plus,
  Trash2,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { appendPurchaseAuditEvent } from '../lib/purchasing';
import { formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type {
  PurchaseOrder,
  PurchaseOrderStatus,
  PurchaseRequisition,
  PurchaseRequisitionStatus,
  PurchaseRequisitionUrgency
} from '../types/finance';

const PO_STAGE_META: Record<PurchaseOrderStatus, { label: string; cls: string }> = {
  quotation: { label: 'Em Cotação', cls: 'bg-amber-500/15 text-amber-400' },
  pending_approval: { label: 'Aguardando Aprovação', cls: 'bg-cyan-500/15 text-cyan-400' },
  approved: { label: 'Aprovado', cls: 'bg-sky-500/15 text-sky-400' },
  ordered: { label: 'Pedido Realizado', cls: 'bg-sky-500/15 text-sky-400' },
  received: { label: 'Recebido / Baixado', cls: 'bg-emerald-500/15 text-emerald-400' },
  cancelled: { label: 'Cancelado', cls: 'bg-rose-500/15 text-rose-400' }
};

const STATUS_LABELS: Record<PurchaseRequisitionStatus, string> = {
  pending: 'Pendente',
  approved: 'Aceita',
  rejected: 'Rejeitada',
  converted: 'Convertida em Pedido'
};

const URGENCY_LABELS: Record<PurchaseRequisitionUrgency, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta'
};

interface RequisitionsPageProps {
  onConvertedToPo?: () => void;
}

export function RequisitionsPage({ onConvertedToPo }: RequisitionsPageProps) {
  const { user } = useAuth();
  const { purchaseRequisitions, purchaseOrders, catalogItems, costCenters, employees } =
    useFinanceData();
  const today = todayISO();

  const userDefaultCostCenterId = useMemo(() => {
    const emailLower = user?.email?.trim().toLowerCase();
    const emp = employees.find(
      (e) => e.active && emailLower && e.email?.trim().toLowerCase() === emailLower
    );
    return emp?.costCenterId || costCenters[0]?.id || 'cc-operacoes';
  }, [employees, user?.email, costCenters]);

  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseRequisitionStatus>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [catalogItemId, setCatalogItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [urgency, setUrgency] = useState<PurchaseRequisitionUrgency>('medium');
  const [costCenterId, setCostCenterId] = useState(userDefaultCostCenterId);
  const [requester, setRequester] = useState(user?.name || user?.email || '');
  const [neededByDate, setNeededByDate] = useState(today);
  const [justification, setJustification] = useState('');

  // Cancelamento / Rejeição auditada (até 120 caracteres)
  const [rejectingReq, setRejectingReq] = useState<PurchaseRequisition | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const catalogMap = useMemo(() => new Map(catalogItems.map((c) => [c.id, c])), [catalogItems]);
  const costCenterMap = useMemo(() => new Map(costCenters.map((c) => [c.id, c])), [costCenters]);
  const poById = useMemo(() => new Map(purchaseOrders.map((p) => [p.id, p])), [purchaseOrders]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return purchaseRequisitions;
    return purchaseRequisitions.filter((r) => r.status === statusFilter);
  }, [purchaseRequisitions, statusFilter]);

  const kpis = useMemo(() => {
    const pending = purchaseRequisitions.filter((r) => r.status === 'pending').length;
    const approved = purchaseRequisitions.filter((r) => r.status === 'approved').length;
    const converted = purchaseRequisitions.filter((r) => r.status === 'converted').length;
    const urgent = purchaseRequisitions.filter(
      (r) => r.urgency === 'high' && (r.status === 'pending' || r.status === 'approved')
    ).length;
    return { pending, approved, converted, urgent };
  }, [purchaseRequisitions]);

  const openCreateModal = () => {
    setTitle('');
    setCatalogItemId('');
    setQuantity(1);
    setUrgency('medium');
    setCostCenterId(costCenters[0]?.id || 'cc-operacoes');
    setRequester(user?.name || '');
    setNeededByDate(today);
    setJustification('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !requester.trim()) return;
    const now = new Date().toISOString();
    const nextCode = `REQ-${String(purchaseRequisitions.length + 1).padStart(3, '0')}`;

    const req: PurchaseRequisition = {
      id: crypto.randomUUID(),
      code: nextCode,
      title: title.trim(),
      catalogItemId: catalogItemId || null,
      quantity: Math.max(1, quantity),
      urgency,
      costCenterId: costCenterId || null,
      requester: requester.trim(),
      neededByDate: neededByDate || today,
      justification: justification.trim() || undefined,
      status: 'pending',
      createdAt: now,
      updatedAt: now
    };

    await db.purchaseRequisitions.put(req);
    setModalOpen(false);
    setFeedback(`Requisição ${nextCode} registrada e enviada para análise de Compras.`);
  };

  const handleConvertToPo = async (req: PurchaseRequisition) => {
    const now = new Date().toISOString();
    const item = req.catalogItemId ? catalogMap.get(req.catalogItemId) : undefined;
    const unitCostCents = item ? (item.costCents > 0 ? item.costCents : item.priceCents) : 0;
    const poId = crypto.randomUUID();
    const poCode = `PC-${String(purchaseOrders.length + 1).padStart(3, '0')}`;

    const poDiscountCents =
      item?.discountType === 'percent' && (item.paymentDiscountPercent || 0) > 0
        ? Math.round((req.quantity * unitCostCents * (item.paymentDiscountPercent || 0)) / 100)
        : (item?.discountCents || 0) +
          Math.round((req.quantity * unitCostCents * (item?.paymentDiscountPercent || 0)) / 100);
    const poFreightCents = item?.freightCents || 0;

    const po: PurchaseOrder = {
      id: poId,
      code: poCode,
      title: req.title,
      supplierId: item?.supplierId || null,
      status: 'quotation',
      items: [
        {
          id: crypto.randomUUID(),
          catalogItemId: req.catalogItemId || null,
          name: item?.name || req.title,
          quantity: req.quantity,
          unitCostCents,
          freightCents: poFreightCents,
          productUrl: item?.productUrl
        }
      ],
      quotes: [],
      deliveryDays: item?.deliveryDays,
      freightCents: poFreightCents,
      discountCents: poDiscountCents,
      totalCents: Math.max(0, req.quantity * unitCostCents + poFreightCents - poDiscountCents),
      paymentType: item?.paymentType || 'cash',
      installmentsCount: item?.installmentsCount || 1,
      expectedDeliveryDate: req.neededByDate,
      costCenterId: req.costCenterId || null,
      requisitionId: req.id,
      notes: `Origem: ${req.code} (${req.requester})${req.justification ? ` — ${req.justification}` : ''}`,
      createdBy: user?.email || req.requester,
      auditTrail: appendPurchaseAuditEvent(undefined, {
        step: 'quotation',
        action: `Convertido da Requisição ${req.code}`,
        actor: user?.email || req.requester,
        details: `${req.quantity}x ${item?.name || req.title}`
      }),
      createdAt: now,
      updatedAt: now
    };

    await db.transaction('rw', [db.purchaseOrders, db.purchaseRequisitions], async () => {
      await db.purchaseOrders.put(po);
      await db.purchaseRequisitions.update(req.id, {
        status: 'converted',
        purchaseOrderId: poId,
        updatedAt: now
      });
    });

    setFeedback(`Requisição ${req.code} aceita e aberta como Pedido Interno ${poCode} em Pedidos e Cotações!`);
    onConvertedToPo?.();
  };

  const handleConfirmRejectReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingReq || !rejectReason.trim()) return;
    const now = new Date().toISOString();
    const actor = user?.name || user?.email || 'usuário';
    await db.purchaseRequisitions.update(rejectingReq.id, {
      status: 'rejected',
      rejectedBy: actor,
      rejectedAt: now,
      rejectionReason: rejectReason.trim().slice(0, 120),
      updatedAt: now
    });
    setFeedback(`Requisição ${rejectingReq.code} cancelada por ${actor}.`);
    setRejectingReq(null);
    setRejectReason('');
  };

  return (
    <div className="space-y-6">
      {/* Guia Visual do Fluxo Interno */}
      <div className="surface-card rounded-2xl p-4 border-cyan-500/30 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base font-semibold text-cyan-400">
            Fluxo Interno (Sem fornecedor e sem impacto financeiro)
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 text-base font-medium">
            Demanda Interna
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-base text-secondary-theme">
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-amber-400 font-medium">
            1. Pendente
          </span>
          <span>&rarr;</span>
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-cyan-400 font-medium">
            2. Aceitar ou Rejeitar
          </span>
          <span>&rarr;</span>
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-emerald-400 font-medium">
            3. Gerar Pedido Externo (vai para Cotações)
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Pendentes</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">{kpis.pending}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Aceitas</p>
          <p className="text-2xl font-bold text-cyan-400 mt-1">{kpis.approved}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Convertidas em PO</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{kpis.converted}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Urgência Alta</p>
          <p className="text-2xl font-bold text-rose-400 mt-1">{kpis.urgent}</p>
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

      {/* Filtros & Ação */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['all', 'pending', 'approved', 'converted', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-base font-medium ${
                statusFilter === st
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'surface-elevated text-secondary-theme'
              }`}
            >
              {st === 'all' ? 'Todas' : STATUS_LABELS[st]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
        >
          <Plus className="w-4 h-4" />
          Nova Requisição Interna
        </button>
      </div>

      {/* Lista */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Código / Item</th>
                <th className="px-4 py-3 font-semibold">Solicitante / Centro</th>
                <th className="px-4 py-3 font-semibold">Qtd</th>
                <th className="px-4 py-3 font-semibold">Necessidade</th>
                <th className="px-4 py-3 font-semibold">Urgência</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-secondary-theme">
                    <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    Nenhuma requisição interna encontrada.
                  </td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-800/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-primary-theme">
                        {req.code} • {req.title}
                      </div>
                      {req.justification && (
                        <div className="text-secondary-theme">{req.justification}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-secondary-theme">
                      <div>{req.requester}</div>
                      <div>{req.costCenterId ? costCenterMap.get(req.costCenterId)?.name || '—' : '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-primary-theme">{req.quantity}</td>
                    <td className="px-4 py-3 text-secondary-theme">{formatDateBR(req.neededByDate)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          req.urgency === 'high'
                            ? 'bg-rose-500/20 text-rose-400'
                            : req.urgency === 'medium'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {URGENCY_LABELS[req.urgency]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          req.status === 'converted'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : req.status === 'approved'
                              ? 'bg-cyan-500/20 text-cyan-400'
                              : req.status === 'rejected'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {STATUS_LABELS[req.status]}
                      </span>
                      {req.status === 'rejected' && req.rejectionReason && (
                        <div className="text-rose-400 mt-1 max-w-xs">
                          Por {req.rejectedBy || '—'} em{' '}
                          {req.rejectedAt ? formatDateBR(req.rejectedAt) : '—'}:{' '}
                          {req.rejectionReason}
                        </div>
                      )}
                      {req.status === 'converted' &&
                        req.purchaseOrderId &&
                        (() => {
                          const linkedPo = poById.get(req.purchaseOrderId);
                          if (!linkedPo) return null;
                          const stage = PO_STAGE_META[linkedPo.status];
                          return (
                            <div className="mt-1.5 space-y-0.5">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full font-semibold ${stage.cls}`}
                              >
                                {linkedPo.code}: {stage.label}
                              </span>
                              {linkedPo.status === 'cancelled' && linkedPo.cancellationReason && (
                                <div className="text-rose-400">
                                  Cancelado por {linkedPo.cancelledBy || '—'}:{' '}
                                  {linkedPo.cancellationReason}
                                </div>
                              )}
                              {(linkedPo.trackingCodes?.length || 0) > 0 &&
                                linkedPo.status !== 'cancelled' && (
                                  <div className="text-cyan-400">
                                    {linkedPo.trackingCodes?.length} rastreio(s) · Prev:{' '}
                                    {formatDateBR(linkedPo.expectedDeliveryDate)}
                                  </div>
                                )}
                            </div>
                          );
                        })()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {req.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleConvertToPo(req)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-600"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Aceitar &amp; Abrir Pedido
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingReq(req);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 font-semibold hover:bg-rose-500/30"
                            >
                              <XCircle className="w-4 h-4" />
                              Cancelar
                            </button>
                          </>
                        )}
                        {req.status === 'approved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleConvertToPo(req)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-600"
                            >
                              <ArrowRightCircle className="w-4 h-4" />
                              Gerar Pedido Externo
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void db.purchaseRequisitions.update(req.id, {
                                  status: 'rejected',
                                  updatedAt: new Date().toISOString()
                                });
                                setFeedback(`Requisição ${req.code} rejeitada.`);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 font-semibold hover:bg-rose-500/30"
                            >
                              <XCircle className="w-4 h-4" />
                              Rejeitar
                            </button>
                          </>
                        )}
                        {req.status === 'rejected' && (
                          <button
                            type="button"
                            onClick={() => {
                              void db.purchaseRequisitions.update(req.id, {
                                status: 'pending',
                                updatedAt: new Date().toISOString()
                              });
                              setFeedback(`Requisição ${req.code} reaberta como Pendente.`);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg surface-elevated text-cyan-400 font-semibold"
                          >
                            Reabrir
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.purchaseRequisitions.delete(req.id)}
                          title="Excluir"
                          className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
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

      {/* Modal Nova Requisição */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova Requisição Interna de Compra"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Item do Catálogo (opcional)</label>
            <select
              value={catalogItemId}
              onChange={(e) => {
                const id = e.target.value;
                setCatalogItemId(id);
                const found = catalogMap.get(id);
                if (found && !title.trim()) {
                  setTitle(`Reposição: ${found.name}`);
                }
              }}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            >
              <option value="">Item avulso / não cadastrado</option>
              {catalogItems
                .filter((i) => i.active)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} (estoque: {i.stockQty})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">O que precisa ser comprado? *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Licenças de software, Notebooks, Insumos..."
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Quantidade</label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Urgência</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as PurchaseRequisitionUrgency)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              >
                <option value="low">Baixa</option>
                <option value="medium">Média</option>
                <option value="high">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Precisa até</label>
              <input
                type="date"
                required
                value={neededByDate}
                onChange={(e) => setNeededByDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Solicitante *</label>
              <input
                type="text"
                required
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Centro de Custo</label>
              <select
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Justificativa</label>
            <textarea
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Por que essa compra é necessária agora?"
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
              Enviar Requisição
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cancelamento de Requisição (até 120 chars) */}
      <Modal
        open={Boolean(rejectingReq)}
        onClose={() => setRejectingReq(null)}
        title={rejectingReq ? `Cancelar Requisição ${rejectingReq.code}` : 'Cancelar Requisição'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmRejectReq(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Motivo do cancelamento (máx. 120 caracteres) *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex.: Item já disponível no estoque"
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
            <div className="text-secondary-theme text-right mt-1">
              {rejectReason.length}/120
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectingReq(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Voltar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-500 text-slate-950 font-semibold"
            >
              Confirmar Cancelamento
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
