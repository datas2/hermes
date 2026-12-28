import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Link2,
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
  generatePayablesFromPurchaseOrder,
  resolvePoSupplierName
} from '../lib/purchasing';
import { rankQuotes } from '../lib/purchasingPlus';
import { extractMlItemIdFromUrl, type MlListing } from '../lib/mercadoLivre';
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
  received: 'Recebido',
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
    accounts,
    categories,
    financeSettings
  } = useFinanceData();
  const today = todayISO();
  const approvalLimitCents = financeSettings?.purchaseApprovalLimitCents ?? 500_000; // R$ 5.000,00

  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseOrderStatus>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // PO Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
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

  // Quick Quote builder
  const [quoteSupplierId, setQuoteSupplierId] = useState('');
  const [quoteSupplierName, setQuoteSupplierName] = useState('');
  const [quoteTotalInput, setQuoteTotalInput] = useState('');
  const [quoteFreightInput, setQuoteFreightInput] = useState('0,00');
  const [quoteDays, setQuoteDays] = useState(7);
  const [quoteTerms, setQuoteTerms] = useState('30 dias');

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

  // Importar link do ML na cotação
  const [mlQuoteUrl, setMlQuoteUrl] = useState('');
  const [mlQuoteLoading, setMlQuoteLoading] = useState(false);

  // Receipt Evaluation Modal
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [receiptDeliveryDate, setReceiptDeliveryDate] = useState(today);
  const [receiptQualityRating, setReceiptQualityRating] = useState(5);
  const [receiptPartial, setReceiptPartial] = useState(false);
  const [receiptNotes, setReceiptNotes] = useState('');

  const rankedQuotes = useMemo(() => rankQuotes(quotes), [quotes]);

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const suppliers = useMemo(
    () => partners.filter((p) => p.role === 'supplier' || p.role === 'both'),
    [partners]
  );

  const lowStockProducts = useMemo(
    () => catalogItems.filter((i) => i.type === 'product' && i.trackStock && i.stockQty <= i.minStockQty),
    [catalogItems]
  );

  const pendingApprovals = useMemo(
    () => purchaseOrders.filter((p) => p.status === 'pending_approval'),
    [purchaseOrders]
  );

  const filtered = useMemo(
    () => purchaseOrders.filter((p) => statusFilter === 'all' || p.status === statusFilter),
    [purchaseOrders, statusFilter]
  );

  const openNewPo = (prefillItem?: { catalogItemId: string; name: string; qty: number; unitCostCents: number }) => {
    setEditingPoId(null);
    setTitle(prefillItem ? `Reposição: ${prefillItem.name}` : '');
    setSupplierId(suppliers[0]?.id || '');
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
    setCostCenterId('cc-operacoes');
    setNotes('');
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
    if (selectedCatalogId) {
      const cat = catalogItems.find((c) => c.id === selectedCatalogId);
      if (!cat) return;
      setItems((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          catalogItemId: cat.id,
          name: cat.name,
          quantity: Math.max(1, customQty),
          unitCostCents: cat.costCents > 0 ? cat.costCents : cat.priceCents
        }
      ]);
      setSelectedCatalogId('');
      setCustomQty(1);
      return;
    }

    const unitCostCents = parseBRLInput(customUnitCost);
    if (!customItemName.trim() || unitCostCents <= 0) return;
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: customItemName.trim(),
        quantity: Math.max(1, customQty),
        unitCostCents
      }
    ]);
    setCustomItemName('');
    setCustomUnitCost('');
    setCustomQty(1);
  };

  const handleAddQuote = () => {
    const sup = quoteSupplierId ? partnerMap.get(quoteSupplierId) : undefined;
    const sName = sup?.name || quoteSupplierName.trim();
    const qTotal = parseBRLInput(quoteTotalInput);
    const qFreight = parseBRLInput(quoteFreightInput);
    if (!sName || qTotal <= 0) return;

    setQuotes((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        supplierId: sup?.id || null,
        supplierName: sName,
        totalCents: qTotal,
        freightCents: qFreight,
        deliveryDays: Math.max(1, quoteDays),
        paymentTerms: quoteTerms.trim() || 'À vista',
        selected: prev.length === 0
      }
    ]);
    setQuoteSupplierId('');
    setQuoteSupplierName('');
    setQuoteTotalInput('');
    setQuoteFreightInput('0,00');
  };

  const handleImportMlQuote = async () => {
    const itemId = extractMlItemIdFromUrl(mlQuoteUrl);
    if (!itemId) {
      setFeedback('Link inválido. Cole uma URL do Mercado Livre contendo MLB... (ex: MLB123456789).');
      return;
    }

    setMlQuoteLoading(true);
    try {
      const res = await fetch(`/api/mercadolivre/item/${itemId}`);
      const data = (await res.json()) as { listing?: MlListing; error?: string };
      if (!res.ok || !data.listing) {
        setFeedback(
          data.error ||
            'Não foi possível importar o anúncio do Mercado Livre. Preencha os campos da cotação manualmente.'
        );
        return;
      }

      const l = data.listing;
      setQuotes((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          supplierId: null,
          supplierName: `Mercado Livre (${l.sellerName})`,
          totalCents: l.priceCents,
          freightCents: 0,
          deliveryDays: l.estimatedDeliveryDays,
          paymentTerms: l.freeShipping ? 'Frete Grátis ML' : 'Mercado Livre',
          selected: prev.length === 0
        }
      ]);
      setMlQuoteUrl('');
      setFeedback(`Cotação importada do Mercado Livre: ${l.title} (${formatBRL(l.priceCents)}).`);
    } catch {
      setFeedback(
        'Servidor offline ou sem acesso ao Mercado Livre. Preencha a cotação manualmente abaixo.'
      );
    } finally {
      setMlQuoteLoading(false);
    }
  };

  const handleSelectWinnerQuote = (quoteId: string) => {
    setQuotes((prev) =>
      prev.map((q) => ({ ...q, selected: q.id === quoteId }))
    );
    const chosen = quotes.find((q) => q.id === quoteId);
    if (chosen?.supplierId) {
      setSupplierId(chosen.supplierId);
    }
    if (chosen) {
      setExpectedDeliveryDate(addDaysISO(today, chosen.deliveryDays));
      if ((chosen.freightCents || 0) > 0) {
        setFreightInput(((chosen.freightCents || 0) / 100).toFixed(2).replace('.', ','));
      }
    }
  };

  const handleSavePo = async (e: React.FormEvent, targetStatus: PurchaseOrderStatus = 'quotation') => {
    e.preventDefault();
    if (!title.trim()) return;
    const freightCents = parseBRLInput(freightInput);
    const discountCents = parseBRLInput(discountInput);
    const totalCents = computePurchaseOrderTotalCents(items, freightCents, discountCents);

    let finalStatus = targetStatus;
    if (targetStatus === 'ordered' && totalCents > approvalLimitCents && user?.role !== 'admin') {
      finalStatus = 'pending_approval';
    }

    const now = new Date().toISOString();
    if (editingPoId) {
      await db.purchaseOrders.update(editingPoId, {
        title: title.trim(),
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
      const code = `PO-${String(purchaseOrders.length + 1).padStart(3, '0')}`;
      await db.purchaseOrders.put({
        id: newId,
        code,
        title: title.trim(),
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
        createdBy: user?.name || user?.email,
        auditTrail: appendPurchaseAuditEvent(undefined, {
          step: finalStatus,
          action: 'Pedido Emitido',
          actor: user?.email || user?.name || 'usuário',
          details: `${items.length} item(ns) · ${formatBRL(totalCents)}`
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

  const handleRejectPo = async (po: PurchaseOrder) => {
    await db.purchaseOrders.update(po.id, {
      status: 'cancelled',
      updatedAt: new Date().toISOString()
    });
    setFeedback(`Pedido ${po.code} rejeitado/cancelado.`);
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
      <div className="surface-card rounded-2xl p-4 border-emerald-500/30 space-y-2 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base font-semibold text-emerald-400">
            Fluxo de Compra Externa (Fornecedor &amp; Contas a Pagar)
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-base font-medium">
            Alçada sem aprovação Admin: até {formatBRL(approvalLimitCents)}
          </span>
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
            4. Recebido (Estoque + Financeiro)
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
                        onClick={() => void handleRejectPo(po)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-400 font-semibold"
                      >
                        <XCircle className="w-4 h-4" />
                        Rejeitar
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

        <button
          type="button"
          onClick={() => openNewPo()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Nova Cotação / Pedido
        </button>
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
                                onClick={() => void handleRejectPo(po)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 font-semibold hover:bg-rose-500/30"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Rejeitar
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
                          {po.status !== 'received' && po.status !== 'cancelled' && (
                            <>
                              {po.status !== 'pending_approval' && (
                                <button
                                  type="button"
                                  onClick={() => void handleRejectPo(po)}
                                  title="Cancelar / Rejeitar Pedido"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 font-semibold hover:bg-rose-500/25"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Cancelar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditPo(po)}
                                title="Editar"
                                className="p-1.5 rounded-lg text-secondary-theme hover:text-primary-theme"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setPdfPo(po)}
                            title="Ordem de Compra PDF / WhatsApp"
                            className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void db.purchaseOrders.delete(po.id)}
                            title="Excluir"
                            className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* Create / Edit PO & Quotes Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPoId ? 'Editar Pedido / Cotação' : 'Nova Cotação / Pedido de Compra'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={(e) => void handleSavePo(e, 'quotation')} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Título do Pedido</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Reposição Terminais PDV"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Fornecedor Escolhido</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">A definir na cotação</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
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

          {/* Itens */}
          <div className="surface-elevated rounded-xl p-4 space-y-3">
            <h4 className="font-semibold text-primary-theme">Itens do Pedido</h4>
            <div className="flex flex-wrap gap-2">
              <select
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                className="flex-1 min-w-44 surface-card rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Item avulso...</option>
                {catalogItems.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Custo: {formatBRL(c.costCents || c.priceCents)})
                  </option>
                ))}
              </select>
              {!selectedCatalogId && (
                <>
                  <input
                    type="text"
                    placeholder="Nome do item"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    className="flex-1 min-w-36 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                  <input
                    type="text"
                    placeholder="Custo unit. R$"
                    value={customUnitCost}
                    onChange={(e) => setCustomUnitCost(e.target.value)}
                    className="w-32 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                </>
              )}
              <input
                type="number"
                min={1}
                value={customQty}
                onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                className="w-20 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="button"
                onClick={handleAddItem}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                + Item
              </button>
            </div>

            {items.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between gap-2 surface-card rounded-lg px-3 py-2"
              >
                <span className="text-primary-theme">
                  {it.quantity}x {it.name} ({formatBRL(it.unitCostCents)}/un.)
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-400">
                    {formatBRL(it.quantity * it.unitCostCents)}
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

          {/* Mapa Comparativo de Cotações */}
          <div className="surface-elevated rounded-xl p-4 space-y-3">
            <h4 className="font-semibold text-primary-theme">
              Mapa Comparativo de Cotações (calcula Saving)
            </h4>
            <div className="flex flex-wrap gap-2">
              <select
                value={quoteSupplierId}
                onChange={(e) => setQuoteSupplierId(e.target.value)}
                className="flex-1 min-w-36 surface-card rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Outro fornecedor...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {!quoteSupplierId && (
                <input
                  type="text"
                  placeholder="Nome fornecedor"
                  value={quoteSupplierName}
                  onChange={(e) => setQuoteSupplierName(e.target.value)}
                  className="flex-1 min-w-36 surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              )}
              <input
                type="text"
                placeholder="Total R$"
                value={quoteTotalInput}
                onChange={(e) => setQuoteTotalInput(e.target.value)}
                className="w-28 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <input
                type="text"
                placeholder="Frete R$"
                value={quoteFreightInput}
                onChange={(e) => setQuoteFreightInput(e.target.value)}
                className="w-24 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <input
                type="number"
                min={1}
                placeholder="Dias"
                value={quoteDays}
                onChange={(e) => setQuoteDays(Number(e.target.value) || 1)}
                className="w-20 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <input
                type="text"
                placeholder="Condição"
                value={quoteTerms}
                onChange={(e) => setQuoteTerms(e.target.value)}
                className="w-28 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="button"
                onClick={handleAddQuote}
                className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold"
              >
                + Cotação
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Ou cole o link de um anúncio do Mercado Livre (https://produto.mercadolivre.com.br/MLB-...)"
                value={mlQuoteUrl}
                onChange={(e) => setMlQuoteUrl(e.target.value)}
                className="flex-1 min-w-[240px] surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="button"
                disabled={mlQuoteLoading}
                onClick={() => void handleImportMlQuote()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 text-amber-300 font-semibold hover:bg-amber-500/30 disabled:opacity-50"
              >
                <Link2 className="w-4 h-4" />
                {mlQuoteLoading ? 'Importando...' : 'Importar Link ML'}
              </button>
            </div>

            {rankedQuotes.map(({ quote: q, effectiveTotalCents, costBenefitScore, isCheapest, isFastest, isBestCostBenefit }) => (
              <div
                key={q.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 border ${
                  q.selected
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : 'surface-card border-transparent'
                }`}
              >
                <div className="space-y-1">
                  <div>
                    <strong>{q.supplierName}</strong> • {formatBRL(effectiveTotalCents)}
                    {(q.freightCents || 0) > 0 && (
                      <span className="text-secondary-theme"> (frete {formatBRL(q.freightCents || 0)})</span>
                    )}{' '}
                    • {q.deliveryDays}d • {q.paymentTerms}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {isCheapest && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-semibold">
                        Mais Barato
                      </span>
                    )}
                    {isFastest && (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 font-semibold">
                        Mais Rápido
                      </span>
                    )}
                    {isBestCostBenefit && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-semibold">
                        Melhor Custo-Benefício ({costBenefitScore}/100)
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectWinnerQuote(q.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      q.selected
                        ? 'bg-emerald-500 text-slate-950'
                        : 'surface-elevated text-cyan-400'
                    }`}
                  >
                    {q.selected ? 'Vencedora' : 'Escolher'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotes((prev) => prev.filter((x) => x.id !== q.id))}
                    className="text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Frete, Desconto, Pagamento & Centro de Custo */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
            {paymentType === 'installments' ? (
              <div>
                <label className="block text-secondary-theme mb-1">Parcelas</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(Number(e.target.value) || 1)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            ) : (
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
            )}
          </div>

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
              className="px-4 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold"
            >
              Salvar Cotação
            </button>
            <button
              type="button"
              onClick={(e) => void handleSavePo(e, 'ordered')}
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Emitir Pedido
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
            catalogItems={catalogItems}
            accounts={accounts}
            categories={categories}
            userEmail={user?.email || user?.name || 'usuário'}
            canApprove={user?.role === 'admin'}
            onFeedback={(msg) => setFeedback(msg)}
          />
        )}
      </Modal>
    </div>
  );
}
