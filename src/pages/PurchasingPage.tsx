import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  MessageCircle,
  PackageCheck,
  PackageSearch,
  Pencil,
  Plus,
  Printer,
  Send,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  appendPurchaseAuditEvent,
  buildSupplierPoWhatsAppUrl,
  computePurchaseOrderTotalCents,
  computeQuoteSaving,
  computeStockAndCostUpdates,
  computeTotalOrdersSavingsBenchmarkCents,
  filterIntermediatePurchaseOrders,
  generatePayablesFromPurchaseOrder,
  resolvePoSupplierName
} from '../lib/purchasing';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { addDaysISO, formatBRL, formatDateBR, formatPercent, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import { MercadoLivrePoPanel } from '../components/MercadoLivrePoPanel';
import { PurchaseOrderWorkflowModal } from '../components/PurchaseOrderWorkflowModal';
import type {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  PurchaseQuote
} from '../types/finance';

const STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  quotation: 'Em Cotação',
  pending_approval: 'Aguardando Aprovação',
  approved: 'Aprovado',
  ordered: 'Pedido Enviado',
  received: 'Baixado',
  cancelled: 'Cancelado'
};

export function PurchasingPage() {
  const { user } = useAuth();
  const {
    purchaseOrders,
    purchaseRequisitions,
    partners,
    catalogItems,
    costCenters,
    employees,
    accounts,
    categories,
    financeSettings
  } = useFinanceData();
  const today = todayISO();
  const approvalLimitCents = financeSettings?.purchaseApprovalLimitCents ?? 500_000; // R$ 5.000,00

  const userDefaultCostCenterId = useMemo(() => {
    const emailLower = user?.email?.trim().toLowerCase();
    const emp = employees.find(
      (e) => e.active && emailLower && e.email?.trim().toLowerCase() === emailLower
    );
    return emp?.costCenterId || costCenters[0]?.id || 'cc-operacoes';
  }, [employees, user?.email, costCenters]);

  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseOrderStatus>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // PO Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
  const [poPrefix, setPoPrefix] = useState<'INT' | 'INS' | 'EME'>('INS');
  const [title, setTitle] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState<PurchaseOrderItem[]>([]);
  const [quotes, setQuotes] = useState<PurchaseQuote[]>([]);
  const [freightInput, setFreightInput] = useState('0,00');
  const [discountInput, setDiscountInput] = useState('0,00');
  const [paymentType, setPaymentType] = useState<'cash' | 'installments'>('cash');
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(addDaysISO(today, 7));
  const [costCenterId, setCostCenterId] = useState('cc-operacoes');
  const [notes, setNotes] = useState('');

  // Quick Item builder
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [customItemName, setCustomItemName] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customUnitCost, setCustomUnitCost] = useState('');
  const [customProductUrl, setCustomProductUrl] = useState('');

  // PO PDF Modal
  const [pdfPo, setPdfPo] = useState<PurchaseOrder | null>(null);

  // Mercado Livre & Rastreio Modal
  const [mlPoId, setMlPoId] = useState<string | null>(null);
  const activeMlPo = useMemo(
    () => (mlPoId ? purchaseOrders.find((p) => p.id === mlPoId) || null : null),
    [mlPoId, purchaseOrders]
  );

  // Fluxo Guiado do Pedido (Cotação -> Aprovação -> Rastreio -> Baixa)
  const [workflowPoId, setWorkflowPoId] = useState<string | null>(null);
  const activeWorkflowPo = useMemo(
    () => (workflowPoId ? purchaseOrders.find((p) => p.id === workflowPoId) || null : null),
    [workflowPoId, purchaseOrders]
  );

  // Receipt Evaluation Modal
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [receiptDeliveryDate, setReceiptDeliveryDate] = useState(today);
  const [receiptQualityRating, setReceiptQualityRating] = useState(5);
  const [receiptPartial, setReceiptPartial] = useState(false);
  const [receiptNotes, setReceiptNotes] = useState('');

  // Cancelamento Modal (somente em quotation / pending_approval)
  const [cancellingPo, setCancellingPo] = useState<PurchaseOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const lowStockProducts = useMemo(
    () => catalogItems.filter((i) => i.type === 'product' && i.trackStock && i.stockQty <= i.minStockQty),
    [catalogItems]
  );

  const pendingApprovals = useMemo(
    () => purchaseOrders.filter((p) => p.status === 'pending_approval'),
    [purchaseOrders]
  );

  const filtered = useMemo(
    () =>
      statusFilter === 'all'
        ? filterIntermediatePurchaseOrders(purchaseOrders)
        : purchaseOrders.filter((p) => p.status === statusFilter),
    [purchaseOrders, statusFilter]
  );

  const totalBenchmarkSavedCents = useMemo(
    () => computeTotalOrdersSavingsBenchmarkCents(purchaseOrders),
    [purchaseOrders]
  );

  const nextSequentialCode = useMemo(() => {
    let maxNum = 0;
    const re = new RegExp(`^${poPrefix}-(\\d+)$`, 'i');
    for (const o of purchaseOrders) {
      const m = o.code.match(re);
      if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
    }
    return `${poPrefix}-${maxNum + 1}`;
  }, [poPrefix, purchaseOrders]);

  const anyItemHasLink = useMemo(
    () => items.some((i) => Boolean(i.productUrl?.trim())),
    [items]
  );

  const openNewPo = (prefillItem?: { catalogItemId: string; name: string; qty: number; unitCostCents: number }) => {
    setEditingPoId(null);
    setPoPrefix(prefillItem ? 'INS' : 'INS');
    setTitle(prefillItem ? `Reposição: ${prefillItem.name}` : '');
    setSupplierId('');
    setItems(
      prefillItem
        ? [
            {
              id: crypto.randomUUID(),
              catalogItemId: prefillItem.catalogItemId,
              name: prefillItem.name,
              quantity: prefillItem.qty,
              unitCostCents: prefillItem.unitCostCents
            }
          ]
        : []
    );
    setQuotes([]);
    setFreightInput('0,00');
    setDiscountInput('0,00');
    setPaymentType('cash');
    setInstallmentsCount(1);
    setExpectedDeliveryDate(addDaysISO(today, 7));
    setCostCenterId(userDefaultCostCenterId);
    setNotes('');
    setCustomItemName('');
    setCustomUnitCost('');
    setCustomProductUrl('');
    setCustomQty(1);
    setModalOpen(true);
  };

  const openEditPo = (po: PurchaseOrder) => {
    setEditingPoId(po.id);
    setTitle(po.title);
    setSupplierId(po.supplierId || '');
    setItems(po.items);
    setQuotes(po.quotes);
    setFreightInput((po.freightCents / 100).toFixed(2).replace('.', ','));
    setDiscountInput((po.discountCents / 100).toFixed(2).replace('.', ','));
    setPaymentType(po.paymentType);
    setInstallmentsCount(po.installmentsCount);
    setExpectedDeliveryDate(po.expectedDeliveryDate);
    setCostCenterId(po.costCenterId || 'cc-operacoes');
    setNotes(po.notes || '');
    setModalOpen(true);
  };

  const handleAddItem = () => {
    const trimmedLink = customProductUrl.trim();
    const linkPriceCents = trimmedLink ? parseBRLInput(customUnitCost) : 0;

    if (selectedCatalogId) {
      const cat = catalogItems.find((c) => c.id === selectedCatalogId);
      if (!cat) return;
      const qty = Math.max(1, customQty);
      const unitCost = linkPriceCents > 0 ? linkPriceCents : cat.costCents > 0 ? cat.costCents : cat.priceCents;
      const effectiveUrl = trimmedLink || cat.productUrl;

      setItems((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          catalogItemId: cat.id,
          name: cat.name,
          quantity: qty,
          unitCostCents: unitCost,
          freightCents: cat.freightCents || 0,
          productUrl: effectiveUrl || undefined
        }
      ]);

      // Preenche dados do pedido a partir do catálogo
      if (cat.supplierId && !supplierId) setSupplierId(cat.supplierId);
      if (typeof cat.deliveryDays === 'number' && cat.deliveryDays > 0) {
        setExpectedDeliveryDate(addDaysISO(today, cat.deliveryDays));
      }
      if ((cat.freightCents || 0) > 0 && parseBRLInput(freightInput) === 0) {
        setFreightInput(((cat.freightCents || 0) / 100).toFixed(2).replace('.', ','));
      }
      if (cat.paymentType) {
        setPaymentType(cat.paymentType);
        if (cat.installmentsCount) setInstallmentsCount(cat.installmentsCount);
      }
      const catalogDiscount =
        cat.discountType === 'percent' && (cat.paymentDiscountPercent || 0) > 0
          ? Math.round((unitCost * qty * (cat.paymentDiscountPercent || 0)) / 100)
          : (cat.discountCents || 0) +
            Math.round((unitCost * qty * (cat.paymentDiscountPercent || 0)) / 100);
      if (catalogDiscount > 0 && parseBRLInput(discountInput) === 0) {
        setDiscountInput((catalogDiscount / 100).toFixed(2).replace('.', ','));
      }

      setSelectedCatalogId('');
      setCustomProductUrl('');
      setCustomUnitCost('');
      setCustomQty(1);
      return;
    }

    if (!customItemName.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: customItemName.trim(),
        quantity: Math.max(1, customQty),
        unitCostCents: linkPriceCents > 0 ? linkPriceCents : 0,
        productUrl: trimmedLink || undefined
      }
    ]);
    setCustomItemName('');
    setCustomUnitCost('');
    setCustomProductUrl('');
    setCustomQty(1);
  };

  const handleSavePo = async (e: React.FormEvent, targetStatus: PurchaseOrderStatus = 'quotation') => {
    e.preventDefault();
    if (!title.trim() || items.length === 0) {
      setFeedback('Informe o motivo do pedido e adicione ao menos um item.');
      return;
    }
    const freightCents = anyItemHasLink ? parseBRLInput(freightInput) : 0;
    const discountCents = anyItemHasLink ? parseBRLInput(discountInput) : 0;
    const totalCents = computePurchaseOrderTotalCents(items, freightCents, discountCents);

    let finalStatus = targetStatus;
    if (targetStatus === 'ordered' && totalCents > approvalLimitCents && user?.role !== 'admin') {
      finalStatus = 'pending_approval';
    }

    const now = new Date().toISOString();
    if (editingPoId) {
      await db.purchaseOrders.update(editingPoId, {
        title: title.trim().slice(0, 120),
        supplierId: supplierId || null,
        status: finalStatus,
        items,
        quotes,
        freightCents,
        discountCents,
        totalCents,
        paymentType,
        installmentsCount,
        expectedDeliveryDate,
        costCenterId: costCenterId || null,
        notes: notes.trim() || undefined,
        updatedAt: now
      });
    } else {
      const newId = crypto.randomUUID();
      const code = nextSequentialCode;
      await db.purchaseOrders.put({
        id: newId,
        code,
        title: title.trim().slice(0, 120),
        supplierId: supplierId || null,
        status: finalStatus,
        items,
        quotes: [],
        freightCents,
        discountCents,
        totalCents,
        paymentType: anyItemHasLink ? paymentType : 'cash',
        installmentsCount: anyItemHasLink ? installmentsCount : 1,
        expectedDeliveryDate,
        costCenterId: costCenterId || null,
        notes: title.trim().slice(0, 120),
        createdBy: user?.name || user?.email,
        auditTrail: appendPurchaseAuditEvent(undefined, {
          step: finalStatus,
          action: 'Cotação Criada',
          actor: user?.email || user?.name || 'usuário',
          details: `${code} · ${items.length} item(ns)`
        }),
        createdAt: now,
        updatedAt: now
      });
      if (finalStatus === 'quotation') {
        setWorkflowPoId(newId);
      }
    }

    if (finalStatus === 'pending_approval') {
      setFeedback(
        `Pedido acima da alçada (${formatBRL(approvalLimitCents)}) enviado para aprovação do Admin.`
      );
    }
    setModalOpen(false);
  };

  const handleApprovePo = async (po: PurchaseOrder) => {
    if (user?.role !== 'admin') return;
    await db.purchaseOrders.update(po.id, {
      status: 'ordered',
      approvedBy: user.name || user.email,
      updatedAt: new Date().toISOString()
    });
    setFeedback(`Pedido ${po.code} aceito por ${user.name || user.email} e enviado para execução!`);
  };

  const openCancelPoModal = (po: PurchaseOrder) => {
    setCancellingPo(po);
    setCancelReason('');
  };

  const handleConfirmCancelPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingPo || !cancelReason.trim()) return;
    const now = new Date().toISOString();
    const actor = user?.email || user?.name || 'usuário';
    const reason120 = cancelReason.trim().slice(0, 120);
    await db.purchaseOrders.update(cancellingPo.id, {
      status: 'cancelled',
      cancelledBy: actor,
      cancelledAt: now,
      cancellationReason: reason120,
      auditTrail: appendPurchaseAuditEvent(cancellingPo.auditTrail, {
        step: 'cancelled',
        action: 'Pedido Cancelado',
        actor,
        details: reason120
      }),
      updatedAt: now
    });
    setFeedback(`Pedido ${cancellingPo.code} cancelado por ${actor}.`);
    setCancellingPo(null);
    setCancelReason('');
  };

  const handleSendPo = async (po: PurchaseOrder) => {
    const needsApproval = po.totalCents > approvalLimitCents && user?.role !== 'admin';
    const nextStatus: PurchaseOrderStatus = needsApproval ? 'pending_approval' : 'ordered';
    await db.purchaseOrders.update(po.id, {
      status: nextStatus,
      updatedAt: new Date().toISOString()
    });
    setFeedback(
      needsApproval
        ? `Pedido ${po.code} acima da alçada (${formatBRL(approvalLimitCents)}) enviado para aprovação do Admin.`
        : `Pedido ${po.code} enviado ao fornecedor!`
    );
  };

  const openReceiveModal = (po: PurchaseOrder) => {
    setReceivingPo(po);
    setReceiptDeliveryDate(today);
    setReceiptQualityRating(po.qualityRating || 5);
    setReceiptPartial(Boolean(po.partialReceipt));
    setReceiptNotes(po.receiptNotes || '');
  };

  const handleConfirmReceivePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingPo) return;
    const po = receivingPo;
    const now = new Date().toISOString();
    const accountId = accounts[0]?.id || 'acc-principal';
    const payables = generatePayablesFromPurchaseOrder({
      po,
      accountId,
      categories,
      receivedDate: receiptDeliveryDate || today
    });
    const updates = computeStockAndCostUpdates(po, catalogItems);

    await db.transaction(
      'rw',
      [db.purchaseOrders, db.transactions, db.catalogItems],
      async () => {
        if (payables.length > 0 && !po.convertedToFinanceAt) {
          await db.transactions.bulkPut(payables);
        }
        for (const u of updates) {
          await db.catalogItems.update(u.id, {
            stockQty: u.newStockQty,
            costCents: u.newCostCents,
            updatedAt: now
          });
        }
        await db.purchaseOrders.update(po.id, {
          status: 'received',
          actualDeliveryDate: receiptDeliveryDate || today,
          receivedAt: now,
          convertedToFinanceAt: po.convertedToFinanceAt || now,
          qualityRating: receiptQualityRating,
          partialReceipt: receiptPartial,
          receiptNotes: receiptNotes.trim() || undefined,
          updatedAt: now
        });
      }
    );

    setReceivingPo(null);
    setFeedback(
      `Pedido ${po.code} recebido! ${payables.length} conta(s) a pagar gerada(s) no Financeiro e ${updates.length} item(ns) atualizados no Catálogo/Estoque.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Guia Visual do Fluxo Externo */}
      <div className="surface-card rounded-2xl p-4 border-emerald-500/30 space-y-3 no-print">
        <div className="text-base font-semibold text-emerald-400">
          Fluxo de Compra Externa (Fornecedor &amp; Contas a Pagar)
        </div>
        <div className="flex flex-wrap items-center gap-2 text-base text-secondary-theme">
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-cyan-400 font-medium">
            1. Em Cotação
          </span>
          <span>&rarr;</span>
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-amber-400 font-medium">
            2. Aprovação Admin (se &gt; alçada)
          </span>
          <span>&rarr;</span>
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-cyan-300 font-medium">
            3. Pedido Enviado
          </span>
          <span>&rarr;</span>
          <span className="px-2.5 py-1 rounded-lg surface-elevated text-emerald-400 font-medium">
            4. Baixado (Estoque + Financeiro + Ordem de Cobrança)
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-theme">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-base font-medium">
            Alçada sem aprovação Admin: até {formatBRL(approvalLimitCents)}
          </span>
          <span className="px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-base font-bold">
            Economia acumulada nas cotações: {formatBRL(totalBenchmarkSavedCents)}
          </span>
        </div>
      </div>

      {/* Alertas de Estoque Mínimo */}
      {lowStockProducts.length > 0 && (
        <div className="surface-card rounded-2xl p-4 space-y-2.5 border-amber-500/30 no-print">
          <div className="flex items-center gap-2 text-base font-semibold text-amber-400">
            <AlertTriangle className="w-5 h-5" />
            Produtos Abaixo do Estoque Mínimo ({lowStockProducts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {lowStockProducts.map((prod) => (
              <div
                key={prod.id}
                className="surface-elevated rounded-xl px-3.5 py-2 flex items-center gap-3 text-base"
              >
                <span className="text-primary-theme font-medium">
                  {prod.name}: <strong className="text-rose-400">{prod.stockQty}</strong> / mín.{' '}
                  {prod.minStockQty}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openNewPo({
                      catalogItemId: prod.id,
                      name: prod.name,
                      qty: Math.max(1, prod.minStockQty * 2 - prod.stockQty),
                      unitCostCents: prod.costCents > 0 ? prod.costCents : prod.priceCents
                    })
                  }
                  className="text-cyan-400 hover:underline font-semibold"
                >
                  + Cotar Reposição
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Aguardando Aprovação (Alçada) */}
      {pendingApprovals.length > 0 && (
        <div className="surface-card rounded-2xl p-4 space-y-2.5 border-cyan-500/30 no-print">
          <div className="flex items-center gap-2 text-base font-semibold text-cyan-400">
            <ShieldCheck className="w-5 h-5" />
            Pedidos Aguardando Aprovação por Alçada (&gt; {formatBRL(approvalLimitCents)})
          </div>
          <div className="space-y-2">
            {pendingApprovals.map((po) => (
              <div
                key={po.id}
                className="surface-elevated rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-base"
              >
                <span>
                  <strong>{po.code}</strong> — {po.title} ({formatBRL(po.totalCents)})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMlPoId(po.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 font-semibold"
                  >
                    <PackageSearch className="w-4 h-4" />
                    Consultar Mercado Livre
                  </button>
                  {user?.role === 'admin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleApprovePo(po)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Aceitar Pedido
                      </button>
                      <button
                        type="button"
                        onClick={() => openCancelPoModal(po)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-400 font-semibold"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancelar Pedido
                      </button>
                    </>
                  ) : (
                    <span className="text-muted-theme">Aguardando Admin</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between text-base text-emerald-300 no-print">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'quotation', 'pending_approval', 'ordered', 'received', 'cancelled'] as const).map((st) => (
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

        {statusFilter === 'all' && (
          <button
            type="button"
            onClick={() => openNewPo()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Plus className="w-4 h-4" />
            Nova Cotação
          </button>
        )}
      </div>

      {/* Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Código / Título</th>
                <th className="py-3 px-4">Fornecedor</th>
                <th className="py-3 px-4">Entrega Prev.</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total / Saving</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-secondary-theme">
                    <ShoppingCart className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
                    Nenhum pedido de compra ou cotação encontrado.
                  </td>
                </tr>
              ) : (
                filtered.map((po) => {
                  const supplierName = resolvePoSupplierName(po, partnerMap);
                  const sav = computeQuoteSaving(po.quotes, po.totalCents);
                  return (
                    <tr
                      key={po.id}
                      onClick={() => setWorkflowPoId(po.id)}
                      className="hover:bg-slate-800/20 cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-primary-theme">
                          {po.code} — {po.title}
                        </p>
                        <p className="text-muted-theme">
                          {po.items.length} item(ns) • {po.quotes.length} cotação(ões) •{' '}
                          <span className={po.notes?.startsWith('Origem: REQ-') ? 'text-cyan-400' : 'text-emerald-400'}>
                            {po.notes?.startsWith('Origem: REQ-') ? 'Origem: Requisição Interna' : 'Compra Externa Direta'}
                          </span>
                        </p>
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">{supplierName}</td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {formatDateBR(po.expectedDeliveryDate)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                            po.status === 'received'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : po.status === 'pending_approval'
                                ? 'bg-amber-500/15 text-amber-400'
                                : po.status === 'cancelled'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-cyan-500/15 text-cyan-400'
                          }`}
                        >
                          {STATUS_LABELS[po.status]}
                        </span>
                        {po.status === 'cancelled' && (
                          <div className="text-rose-400 mt-1 max-w-xs whitespace-normal">
                            Por {po.cancelledBy || '—'} em{' '}
                            {po.cancelledAt ? formatDateBR(po.cancelledAt) : '—'}:{' '}
                            {po.cancellationReason || 'Sem motivo'}
                          </div>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="font-semibold text-primary-theme">{formatBRL(po.totalCents)}</p>
                        {sav.savingCents > 0 && (
                          <p className="text-emerald-400">
                            Saving: {formatBRL(sav.savingCents)} ({formatPercent(sav.savingPercent, 1)})
                          </p>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setWorkflowPoId(po.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400"
                          >
                            Abrir Fluxo
                          </button>
                          <button
                            type="button"
                            onClick={() => setMlPoId(po.id)}
                            title="Consultar Mercado Livre e Rastreios"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 font-semibold hover:bg-amber-500/25"
                          >
                            <PackageSearch className="w-3.5 h-3.5" />
                            ML / Rastreio
                          </button>
                          {po.status === 'quotation' && (
                            <button
                              type="button"
                              onClick={() => void handleSendPo(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-600"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Enviar Pedido
                            </button>
                          )}
                          {po.status === 'pending_approval' && user?.role === 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleApprovePo(po)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-600"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Aceitar
                              </button>
                              <button
                                type="button"
                                onClick={() => openCancelPoModal(po)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 font-semibold hover:bg-rose-500/30"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Cancelar
                              </button>
                            </>
                          )}
                          {(po.status === 'ordered' || po.status === 'approved') && (
                            <button
                              type="button"
                              onClick={() => openReceiveModal(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-600"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Receber
                            </button>
                          )}
                          {po.status === 'quotation' && (
                            <button
                              type="button"
                              onClick={() => openCancelPoModal(po)}
                              title="Cancelar Pedido"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 font-semibold hover:bg-rose-500/25"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Cancelar
                            </button>
                          )}
                          {po.status !== 'received' && po.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => openEditPo(po)}
                              title="Editar"
                              className="p-1.5 rounded-lg text-secondary-theme hover:text-primary-theme"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPdfPo(po)}
                            title="Ordem de Compra / Cobrança PDF"
                            className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit PO Modal (Enxuto: Nova Cotação) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPoId ? 'Editar Pedido' : 'Nova Cotação'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={(e) => void handleSavePo(e, 'quotation')} className="space-y-4 text-base">
          {/* Linha 1: Código do pedido e Tipo de pedido */}
          {!editingPoId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Código do Pedido</label>
                <div className="w-full surface-elevated rounded-xl px-3 py-2 font-mono font-bold text-cyan-400">
                  {nextSequentialCode}
                </div>
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Tipo de Pedido</label>
                <select
                  value={poPrefix}
                  onChange={(e) => setPoPrefix(e.target.value as 'INT' | 'INS' | 'EME')}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="INT">Pedido Interno (INT)</option>
                  <option value="INS">Insumo (INS)</option>
                  <option value="EME">Emergencial (EME)</option>
                </select>
              </div>
            </div>
          )}

          {/* Linha 2: Motivo do pedido (120 caracteres) */}
          <div>
            <label className="block text-secondary-theme mb-1">
              Motivo do Pedido (máx. 120 caracteres) *
            </label>
            <input
              required
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Reposição de insumos da operação"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          {/* Linha 3: Centro de custo e Previsão de entrega */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Centro de Custo</label>
              <select
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {cc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Previsão de Entrega</label>
              <input
                type="date"
                value={expectedDeliveryDate}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          {/* Linha 4: Itens do pedido (quantidade, descrição, link, preço) */}
          <div className="surface-elevated rounded-xl p-4 space-y-3">
            <h4 className="font-semibold text-primary-theme">Itens do Pedido</h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Qtd"
                  value={customQty}
                  onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div className={customProductUrl.trim() ? 'sm:col-span-4' : 'sm:col-span-6'}>
                <div className="flex gap-2">
                  <select
                    value={selectedCatalogId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setSelectedCatalogId(cid);
                      const cat = catalogItems.find((c) => c.id === cid);
                      if (cat) {
                        if (cat.productUrl) setCustomProductUrl(cat.productUrl);
                        const baseCents = cat.costCents > 0 ? cat.costCents : cat.priceCents;
                        if (baseCents > 0) {
                          setCustomUnitCost((baseCents / 100).toFixed(2).replace('.', ','));
                        }
                      }
                    }}
                    className="w-40 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="">Avulso...</option>
                    {catalogItems.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {!selectedCatalogId && (
                    <input
                      type="text"
                      placeholder="Descrição do item"
                      value={customItemName}
                      onChange={(e) => setCustomItemName(e.target.value)}
                      className="flex-1 min-w-0 surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                  )}
                </div>
              </div>
              <div className={customProductUrl.trim() ? 'sm:col-span-4' : 'sm:col-span-4'}>
                <input
                  type="url"
                  placeholder="Link do produto (opcional)"
                  value={customProductUrl}
                  onChange={(e) => setCustomProductUrl(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              {customProductUrl.trim() && (
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    placeholder="Preço R$"
                    value={customUnitCost}
                    onChange={(e) => setCustomUnitCost(e.target.value)}
                    className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
              )}
            </div>

            {/* Linha n: Adicionar item */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                <Plus className="w-4 h-4" />
                Adicionar Item
              </button>
            </div>

            {items.map((it) => (
              <div
                key={it.id}
                className="flex flex-wrap items-center justify-between gap-2 surface-card rounded-lg px-3 py-2"
              >
                <span className="text-primary-theme">
                  {it.quantity}x {it.name}
                  {it.productUrl && (
                    <span className="text-cyan-400 ml-2">({it.productUrl})</span>
                  )}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-400">
                    {it.unitCostCents > 0 ? formatBRL(it.quantity * it.unitCostCents) : 'A cotar'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                    className="text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Frete, Desconto e Pagamento: somente se algum item tiver link */}
          {anyItemHasLink && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Frete (R$)</label>
                <input
                  type="text"
                  value={freightInput}
                  onChange={(e) => setFreightInput(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Desconto (R$)</label>
                <input
                  type="text"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Pagamento</label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value as 'cash' | 'installments')}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="cash">À vista</option>
                  <option value="installments">Parcelado</option>
                </select>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Salvar Pedido
            </button>
          </div>
        </form>
      </Modal>

      {/* PO PDF & WhatsApp Modal */}
      <Modal
        open={Boolean(pdfPo)}
        onClose={() => setPdfPo(null)}
        title="Ordem de Compra (PO)"
        maxWidthClass="max-w-2xl"
      >
        {pdfPo && (() => {
          const sup = pdfPo.supplierId ? partnerMap.get(pdfPo.supplierId) : undefined;
          return (
            <div className="space-y-5 text-base">
              <div className="surface-elevated rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between border-b border-theme pb-3">
                  <div>
                    <h4 className="text-lg font-bold text-primary-theme">
                      {pdfPo.code} — {pdfPo.title}
                    </h4>
                    <p className="text-secondary-theme">
                      Fornecedor: {sup?.name || '—'}{' '}
                      {sup?.contactPerson ? `(A/C: ${sup.contactPerson})` : ''}
                    </p>
                  </div>
                  <span className="text-muted-theme">
                    Entrega: {formatDateBR(pdfPo.expectedDeliveryDate)}
                  </span>
                </div>

                <div className="space-y-2">
                  {pdfPo.items.map((it) => (
                    <div key={it.id} className="flex justify-between border-b border-theme/50 pb-1.5">
                      <span>
                        {it.quantity}x {it.name} ({formatBRL(it.unitCostCents)}/un.)
                      </span>
                      <span className="font-semibold">
                        {formatBRL(it.quantity * it.unitCostCents)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-right space-y-1 pt-2">
                  {pdfPo.freightCents > 0 && <p>Frete: {formatBRL(pdfPo.freightCents)}</p>}
                  {pdfPo.discountCents > 0 && (
                    <p className="text-rose-400">Desconto: -{formatBRL(pdfPo.discountCents)}</p>
                  )}
                  <p className="text-lg font-bold text-emerald-400">
                    Total do Pedido: {formatBRL(pdfPo.totalCents)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 no-print">
                <a
                  href={buildSupplierPoWhatsAppUrl(pdfPo, sup)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 px-4 py-2 font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar p/ Fornecedor (WhatsApp)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const html = buildFormattedDocumentHtml({
                      settings: financeSettings,
                      kind: 'purchase_order',
                      documentSubtitle: `${pdfPo.code} — ${pdfPo.title}`,
                      metaPairs: [
                        { label: 'Fornecedor', value: sup?.name || 'A definir' },
                        {
                          label: 'Entrega Prevista',
                          value: formatDateBR(pdfPo.expectedDeliveryDate)
                        },
                        {
                          label: 'Pagamento',
                          value:
                            pdfPo.paymentType === 'installments'
                              ? `${pdfPo.installmentsCount}x`
                              : 'À vista'
                        },
                        { label: 'Status', value: STATUS_LABELS[pdfPo.status] }
                      ],
                      columns: ['Item', 'Qtd', 'Custo Unit.', 'Subtotal'],
                      rows: pdfPo.items.map((it) => [
                        it.name,
                        String(it.quantity),
                        formatBRL(it.unitCostCents),
                        formatBRL(it.quantity * it.unitCostCents)
                      ]),
                      totals: [
                        ...(pdfPo.freightCents > 0
                          ? [{ label: 'Frete', value: formatBRL(pdfPo.freightCents) }]
                          : []),
                        ...(pdfPo.discountCents > 0
                          ? [{ label: 'Desconto', value: `-${formatBRL(pdfPo.discountCents)}` }]
                          : []),
                        { label: 'Total do Pedido', value: formatBRL(pdfPo.totalCents), highlight: true }
                      ],
                      extraNotes: pdfPo.notes,
                      vars: {
                        fornecedor: sup?.name || 'Fornecedor',
                        codigo: pdfPo.code
                      }
                    });
                    openFormattedPdfWindow(html);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 text-slate-950 px-4 py-2 font-semibold"
                >
                  <Printer className="w-4 h-4" />
                  Gerar PDF
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal de Recebimento & Avaliação do Fornecedor */}
      <Modal
        open={Boolean(receivingPo)}
        onClose={() => setReceivingPo(null)}
        title={`Receber Pedido ${receivingPo?.code || ''}`}
        maxWidthClass="max-w-lg"
      >
        {receivingPo && (
          <form onSubmit={handleConfirmReceivePo} className="space-y-4 text-base">
            <div className="surface-elevated rounded-xl p-3 space-y-1">
              <div className="font-semibold text-primary-theme">{receivingPo.title}</div>
              <div className="text-secondary-theme">
                Total: <strong className="text-primary-theme">{formatBRL(receivingPo.totalCents)}</strong> •
                Previsão: {formatDateBR(receivingPo.expectedDeliveryDate)}
              </div>
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Data real da entrega</label>
              <input
                type="date"
                required
                value={receiptDeliveryDate}
                onChange={(e) => setReceiptDeliveryDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1.5">
                Avaliação de qualidade do fornecedor (1 a 5)
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReceiptQualityRating(star)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl font-semibold ${
                      star <= receiptQualityRating
                        ? 'bg-amber-500 text-slate-950'
                        : 'surface-elevated text-secondary-theme'
                    }`}
                  >
                    <Star className="w-4 h-4" />
                    {star}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={receiptPartial}
                onChange={(e) => setReceiptPartial(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-primary-theme">Recebimento parcial / com divergência na entrega</span>
            </label>

            <div>
              <label className="block text-secondary-theme mb-1">Observações do recebimento</label>
              <textarea
                rows={2}
                value={receiptNotes}
                onChange={(e) => setReceiptNotes(e.target.value)}
                placeholder="Ex.: Embalagem íntegra, nota fiscal conferida..."
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReceivingPo(null)}
                className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                Confirmar Recebimento
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Mercado Livre & Rastreios */}
      <Modal
        open={Boolean(activeMlPo)}
        onClose={() => setMlPoId(null)}
        title={
          activeMlPo
            ? `Mercado Livre & Rastreios — ${activeMlPo.code}`
            : 'Mercado Livre & Rastreios'
        }
        maxWidthClass="max-w-4xl"
      >
        {activeMlPo && (
          <MercadoLivrePoPanel
            po={activeMlPo}
            catalogItems={catalogItems}
            onUpdated={(msg) => setFeedback(msg)}
          />
        )}
      </Modal>

      {/* Modal Fluxo Guiado do Pedido */}
      <Modal
        open={Boolean(activeWorkflowPo)}
        onClose={() => setWorkflowPoId(null)}
        title={
          activeWorkflowPo
            ? `Fluxo do Pedido ${activeWorkflowPo.code} — ${activeWorkflowPo.title}`
            : 'Fluxo do Pedido'
        }
        maxWidthClass="max-w-4xl"
      >
        {activeWorkflowPo && (
          <PurchaseOrderWorkflowModal
            po={activeWorkflowPo}
            pastOrders={purchaseOrders}
            supplierName={resolvePoSupplierName(activeWorkflowPo, partnerMap)}
            originRequisition={
              purchaseRequisitions.find(
                (r) =>
                  (activeWorkflowPo.requisitionId && r.id === activeWorkflowPo.requisitionId) ||
                  r.purchaseOrderId === activeWorkflowPo.id
              ) || null
            }
            costCenterName={
              costCenters.find((c) => c.id === activeWorkflowPo.costCenterId)?.name || undefined
            }
            costCenters={costCenters}
            catalogItems={catalogItems}
            accounts={accounts}
            categories={categories}
            financeSettings={financeSettings}
            userEmail={user?.email || user?.name || 'usuário'}
            canApprove={user?.role === 'admin'}
            onFeedback={(msg) => setFeedback(msg)}
          />
        )}
      </Modal>

      {/* Modal Cancelamento de Pedido (somente em Cotação / Aguardando Aprovação) */}
      <Modal
        open={Boolean(cancellingPo)}
        onClose={() => setCancellingPo(null)}
        title={cancellingPo ? `Cancelar Pedido ${cancellingPo.code}` : 'Cancelar Pedido'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmCancelPo(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Motivo do cancelamento (máx. 120 caracteres) *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Descreva o motivo do cancelamento"
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
            <div className="text-secondary-theme text-right mt-1">
              {cancelReason.length}/120
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancellingPo(null)}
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
