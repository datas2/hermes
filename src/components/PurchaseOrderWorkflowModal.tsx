import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  PackageCheck,
  PackageSearch,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { logAuditEvent } from '../lib/auditLogger';
import { extractMlItemIdFromUrl, type MlListing } from '../lib/mercadoLivre';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { Modal } from './Modal';
import {
  appendPurchaseAuditEvent,
  areAllPurchaseItemsReceived,
  computeOrderSavingsBenchmarkCents,
  computePurchaseOrderTotalCents,
  computeStockAndCostUpdates,
  detectStoreFromUrl,
  findSimilarPreviousItemQuotes,
  generatePayablesFromPurchaseOrder,
  isValidCorreiosTrackingCode,
  validateThreeDistinctPriceLinks
} from '../lib/purchasing';
import { addDaysISO, formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import type {
  BankAccount,
  CatalogItem,
  Category,
  CostCenter,
  FinanceSettings,
  MlDeliveryType,
  PurchaseItemProductQuote,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseRequisition
} from '../types/finance';

const STEPS = [
  { id: 'quotation', label: '1. Cotação' },
  { id: 'pending_approval', label: '2. Aprovação' },
  { id: 'order_sent', label: '3. Pedido Enviado' },
  { id: 'tracking', label: '4. Rastreio' },
  { id: 'receiving', label: '5. Recebimento' },
  { id: 'received', label: '6. Baixado' }
] as const;

function getStepIndex(po: PurchaseOrder): number {
  if (po.status === 'quotation') return 0;
  if (po.status === 'pending_approval') return 1;
  if (po.status === 'ordered' || po.status === 'approved') {
    if (po.postApprovalStage === 'receiving') return 4;
    if (po.postApprovalStage === 'tracking') return 3;
    return 2;
  }
  if (po.status === 'received') return 5;
  return -1;
}

export function PurchaseOrderWorkflowModal({
  po,
  pastOrders,
  supplierName,
  originRequisition,
  costCenterName,
  costCenters,
  catalogItems,
  accounts,
  categories,
  financeSettings,
  userEmail,
  canApprove,
  onFeedback
}: {
  po: PurchaseOrder;
  pastOrders: PurchaseOrder[];
  supplierName: string;
  originRequisition?: PurchaseRequisition | null;
  costCenterName?: string;
  costCenters: CostCenter[];
  catalogItems: CatalogItem[];
  accounts: BankAccount[];
  categories: Category[];
  financeSettings?: FinanceSettings;
  userEmail: string;
  canApprove: boolean;
  onFeedback: (msg: string) => void;
}) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Etapa 1: Cotação (campos do pedido)
  const [quoteSupplierName, setQuoteSupplierName] = useState(
    po.supplierName || (supplierName !== 'A definir' ? supplierName : '')
  );
  const [quoteDeliveryDays, setQuoteDeliveryDays] = useState(po.deliveryDays || 7);
  const [quoteOrderFreightInput, setQuoteOrderFreightInput] = useState(
    (po.freightCents / 100).toFixed(2).replace('.', ',')
  );
  const [quoteDiscountInput, setQuoteDiscountInput] = useState(
    (po.discountCents / 100).toFixed(2).replace('.', ',')
  );
  const [quotePaymentType, setQuotePaymentType] = useState<'cash' | 'installments'>(po.paymentType);
  const [quoteInstallments, setQuoteInstallments] = useState(po.installmentsCount || 1);
  const [quoteCostCenterId, setQuoteCostCenterId] = useState(
    po.costCenterId || costCenters[0]?.id || 'cc-operacoes'
  );
  const [exceptionReason, setExceptionReason] = useState(po.quotationExceptionReason || '');
  const [showExceptionBox, setShowExceptionBox] = useState(Boolean(po.quotationExceptionReason));

  // Inputs por item para adicionar link + preço + frete do item
  const [linkInputs, setLinkInputs] = useState<Record<string, string>>({});
  const [linkPriceInputs, setLinkPriceInputs] = useState<Record<string, string>>({});
  const [itemFreightInputs, setItemFreightInputs] = useState<Record<string, string>>({});
  const [loadingLinkItemId, setLoadingLinkItemId] = useState<string | null>(null);

  // Etapa 2: Motivo da escolha por item (120 chars)
  const [selectionReasons, setSelectionReasons] = useState<Record<string, string>>({});

  // Etapa 3 & 4: Rastreio & Previsão por item + Tipo entrega ML
  const [sameTrackingForAll, setSameTrackingForAll] = useState(Boolean(po.sameTrackingForAll));
  const [sharedTrackCode, setSharedTrackCode] = useState(po.items[0]?.trackingCode || '');
  const [sharedTrackDate, setSharedTrackDate] = useState(
    po.items[0]?.estimatedDeliveryDate || po.expectedDeliveryDate || todayISO()
  );
  const [itemTrackCodes, setItemTrackCodes] = useState<Record<string, string>>({});
  const [itemTrackDates, setItemTrackDates] = useState<Record<string, string>>({});
  const [itemMlTypes, setItemMlTypes] = useState<Record<string, MlDeliveryType>>({});

  // Etapa 4: Conferência / Recebimento / Baixa
  const [draftItems, setDraftItems] = useState<PurchaseOrderItem[]>(po.items);
  const [invoiceNumber, setInvoiceNumber] = useState(po.invoiceNumber || '');
  const [adjustPayable, setAdjustPayable] = useState(Boolean(po.payableAdjustment));
  const [adjustedTotalInput, setAdjustedTotalInput] = useState(
    ((po.payableAdjustment?.adjustedTotalCents ?? po.totalCents) / 100)
      .toFixed(2)
      .replace('.', ',')
  );
  const [adjustHow, setAdjustHow] = useState(po.payableAdjustment?.how || 'Abatimento por divergência');
  const [adjustReason, setAdjustReason] = useState(po.payableAdjustment?.reason || '');

  // Cancelamento auditado (120 chars)
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    setDraftItems(po.items);
    const reasons: Record<string, string> = {};
    const tCodes: Record<string, string> = {};
    const tDates: Record<string, string> = {};
    const mlTypes: Record<string, MlDeliveryType> = {};
    const iFreights: Record<string, string> = {};

    for (const it of po.items) {
      reasons[it.id] = it.selectionReason || '';
      tCodes[it.id] = it.trackingCode || '';
      tDates[it.id] = it.estimatedDeliveryDate || po.expectedDeliveryDate || todayISO();
      mlTypes[it.id] = it.mlDeliveryType || 'envios';
      iFreights[it.id] = ((it.freightCents || 0) / 100).toFixed(2).replace('.', ',');
    }
    setSelectionReasons(reasons);
    setItemTrackCodes(tCodes);
    setItemTrackDates(tDates);
    setItemMlTypes(mlTypes);
    setItemFreightInputs(iFreights);
    setInvoiceNumber(po.invoiceNumber || '');
  }, [po]);

  const currentStepIdx = getStepIndex(po);
  const orderSavingsCents = useMemo(() => computeOrderSavingsBenchmarkCents(po), [po]);
  const allDraftReceived = useMemo(() => areAllPurchaseItemsReceived(draftItems), [draftItems]);
  const hasAnyDivergence = useMemo(
    () => draftItems.some((i) => Boolean(i.partialOrDivergent)),
    [draftItems]
  );

  const previewQuoteTotalCents = useMemo(() => {
    const itemsWithFreight = po.items.map((it) => ({
      ...it,
      freightCents: parseBRLInput(itemFreightInputs[it.id] || '0')
    }));
    return computePurchaseOrderTotalCents(
      itemsWithFreight,
      parseBRLInput(quoteOrderFreightInput),
      parseBRLInput(quoteDiscountInput)
    );
  }, [po.items, itemFreightInputs, quoteOrderFreightInput, quoteDiscountInput]);

  async function handleAddLinkToItem(
    item: PurchaseOrderItem,
    preset?: { url: string; priceCents: number; title?: string }
  ) {
    const rawUrl = preset ? preset.url : (linkInputs[item.id] || '').trim();
    let priceCents = preset ? preset.priceCents : parseBRLInput(linkPriceInputs[item.id] || '');
    if (!rawUrl) {
      setErrorMsg('Informe o link do produto (de qualquer site de compras).');
      return;
    }

    let finalTitle = preset?.title;
    const mlId = extractMlItemIdFromUrl(rawUrl);
    if (!preset && mlId && priceCents <= 0) {
      setLoadingLinkItemId(item.id);
      try {
        const res = await fetch(`/api/mercadolivre/item/${mlId}`);
        const data = (await res.json()) as { listing?: MlListing };
        if (res.ok && data.listing) {
          priceCents = data.listing.priceCents;
          finalTitle = data.listing.title;
        }
      } catch {
        // segue para exigir preço manual abaixo
      } finally {
        setLoadingLinkItemId(null);
      }
    }

    if (priceCents <= 0) {
      setErrorMsg('Informe o preço do produto ao lado do link.');
      return;
    }

    const existingQuotes = item.productQuotes || [];
    if (existingQuotes.some((q) => q.priceCents === priceCents)) {
      setErrorMsg('Os 3 links do item devem ter preços distintos entre si.');
      return;
    }

    const storeName = detectStoreFromUrl(rawUrl);
    const isMl = storeName === 'Mercado Livre';
    const newQuote: PurchaseItemProductQuote = {
      id: crypto.randomUUID(),
      code: mlId || storeName,
      storeName,
      title: finalTitle,
      url: rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`,
      priceCents,
      source: isMl ? 'mercadolivre' : 'web',
      selected: false
    };

    const nextItems = po.items.map((it) =>
      it.id === item.id ? { ...it, productQuotes: [...existingQuotes, newQuote] } : it
    );
    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: po.status,
      action: `Link cotado (${item.name})`,
      actor: userEmail,
      details: `${storeName} — ${formatBRL(priceCents)}`
    });

    await db.purchaseOrders.update(po.id, {
      items: nextItems,
      auditTrail: nextTrail,
      updatedAt: new Date().toISOString()
    });

    if (!preset) {
      setLinkInputs((p) => ({ ...p, [item.id]: '' }));
      setLinkPriceInputs((p) => ({ ...p, [item.id]: '' }));
    }
    setErrorMsg(null);
  }

  async function handleRemoveLinkFromItem(itemId: string, quoteId: string) {
    const nextItems = po.items.map((it) =>
      it.id === itemId
        ? { ...it, productQuotes: (it.productQuotes || []).filter((q) => q.id !== quoteId) }
        : it
    );
    await db.purchaseOrders.update(po.id, {
      items: nextItems,
      updatedAt: new Date().toISOString()
    });
  }

  async function handleSaveQuotation(advanceToApproval: boolean) {
    if (advanceToApproval) {
      const check = validateThreeDistinctPriceLinks(po.items, exceptionReason);
      if (!check.ok) {
        setShowExceptionBox(true);
        setErrorMsg(
          `Adicione 3 links com preços distintos para: ${check.itemsMissing.join(', ')} (ou informe uma justificativa de exceção).`
        );
        return;
      }
    }

    const freightCents = parseBRLInput(quoteOrderFreightInput);
    const discountCents = parseBRLInput(quoteDiscountInput);
    const nextItems = po.items.map((it) => ({
      ...it,
      freightCents: parseBRLInput(itemFreightInputs[it.id] || '0')
    }));
    const totalCents = computePurchaseOrderTotalCents(nextItems, freightCents, discountCents);
    const now = new Date().toISOString();
    const nextStatus = advanceToApproval ? 'pending_approval' : 'quotation';

    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: nextStatus,
      action: advanceToApproval ? 'Cotação Salva e Enviada p/ Aprovação' : 'Cotação Salva',
      actor: userEmail,
      details: `Fornecedor: ${quoteSupplierName.trim() || 'A definir'} · Total: ${formatBRL(totalCents)}`
    });

    await db.purchaseOrders.update(po.id, {
      status: nextStatus,
      supplierName: quoteSupplierName.trim() || undefined,
      deliveryDays: Math.max(1, quoteDeliveryDays),
      expectedDeliveryDate: addDaysISO(todayISO(), Math.max(1, quoteDeliveryDays)),
      freightCents,
      discountCents,
      paymentType: quotePaymentType,
      installmentsCount: quotePaymentType === 'installments' ? Math.max(1, quoteInstallments) : 1,
      costCenterId: quoteCostCenterId || null,
      items: nextItems,
      totalCents,
      quotationExceptionReason: exceptionReason.trim() || undefined,
      ...(advanceToApproval ? { sentToApprovalBy: userEmail, sentToApprovalAt: now } : {}),
      auditTrail: nextTrail,
      updatedAt: now
    });

    setErrorMsg(null);
    onFeedback(
      advanceToApproval
        ? `Pedido ${po.code} enviado para Aguardando Aprovação.`
        : `Cotação do pedido ${po.code} salva.`
    );
  }

  // Etapa 2: Selecionar / Deselecionar opção de compra do item
  async function handleToggleSelectOption(itemId: string, quoteId: string) {
    const nextItems = po.items.map((it) => {
      if (it.id !== itemId) return it;
      const currentSelected = (it.productQuotes || []).find((q) => q.selected);
      const isDeselecting = currentSelected?.id === quoteId;
      const nextQuotes = (it.productQuotes || []).map((q) => ({
        ...q,
        selected: isDeselecting ? false : q.id === quoteId
      }));
      const chosen = nextQuotes.find((q) => q.selected);
      return {
        ...it,
        productQuotes: nextQuotes,
        unitCostCents: chosen ? chosen.priceCents : it.unitCostCents,
        selectionReason: (selectionReasons[it.id] || '').slice(0, 120) || it.selectionReason
      };
    });

    const totalCents = computePurchaseOrderTotalCents(nextItems, po.freightCents, po.discountCents);
    await db.purchaseOrders.update(po.id, {
      items: nextItems,
      totalCents,
      updatedAt: new Date().toISOString()
    });
  }

  async function handleSendApprovedOrder() {
    if (!canApprove) return;
    const now = new Date().toISOString();
    const nextItems = po.items.map((it) => ({
      ...it,
      selectionReason: (selectionReasons[it.id] || '').trim().slice(0, 120) || undefined
    }));
    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: 'ordered',
      action: 'Aprovado e Pedido Enviado',
      actor: userEmail,
      details: `Total: ${formatBRL(po.totalCents)} · Economia benchmark: ${formatBRL(
        computeOrderSavingsBenchmarkCents({ ...po, items: nextItems })
      )}`
    });

    await db.purchaseOrders.update(po.id, {
      status: 'ordered',
      postApprovalStage: 'order_sent',
      items: nextItems,
      approvedBy: userEmail,
      approvedAt: now,
      auditTrail: nextTrail,
      updatedAt: now
    });
    logAuditEvent({
      category: 'purchasing',
      action: 'PO_APPROVED_AND_SENT',
      target: po.code,
      details: `${po.title} aprovado e enviado por ${userEmail}`,
      actorEmail: userEmail
    });
    onFeedback(`Pedido ${po.code} aprovado e enviado! Imprima a Ordem de Compra ou avance para o rastreio.`);
  }

  async function handleAdvancePostApprovalStage(targetStage: 'tracking' | 'receiving') {
    const now = new Date().toISOString();
    const actionLabel =
      targetStage === 'tracking'
        ? 'Avançou para Rastreio e Previsão'
        : 'Avançou para Recebimento e Conferência (sem rastreio)';
    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: po.status,
      action: actionLabel,
      actor: userEmail
    });
    await db.purchaseOrders.update(po.id, {
      postApprovalStage: targetStage,
      auditTrail: nextTrail,
      updatedAt: now
    });
  }

  // Etapa 4: Salvar rastreio & previsão por item (validando padrão Correios)
  async function handleSaveTrackingPerItem() {
    if (sameTrackingForAll) {
      const code = sharedTrackCode.trim().toUpperCase();
      if (!isValidCorreiosTrackingCode(code)) {
        setErrorMsg('Código de rastreio inválido. Use o padrão dos Correios (ex.: AB123456789BR).');
        return;
      }
    } else {
      for (const it of po.items) {
        const code = (itemTrackCodes[it.id] || '').trim().toUpperCase();
        if (code && !isValidCorreiosTrackingCode(code)) {
          setErrorMsg(
            `Código de rastreio inválido para "${it.name}". Use o padrão dos Correios (ex.: AB123456789BR).`
          );
          return;
        }
      }
    }

    const now = new Date().toISOString();
    const nextItems = po.items.map((it) => ({
      ...it,
      trackingCode: sameTrackingForAll
        ? sharedTrackCode.trim().toUpperCase()
        : (itemTrackCodes[it.id] || '').trim().toUpperCase() || undefined,
      estimatedDeliveryDate: sameTrackingForAll
        ? sharedTrackDate || po.expectedDeliveryDate
        : itemTrackDates[it.id] || po.expectedDeliveryDate,
      mlDeliveryType: itemMlTypes[it.id] || undefined
    }));
    const dates = nextItems
      .map((i) => i.estimatedDeliveryDate)
      .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
      .sort();
    const maxDate = dates.length > 0 ? dates[dates.length - 1] : po.expectedDeliveryDate;

    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: po.status,
      action: 'Rastreios e Previsões Salvos',
      actor: userEmail,
      details: `${sameTrackingForAll ? `Código único ${sharedTrackCode.trim().toUpperCase()} · ` : ''}Maior previsão: ${formatDateBR(maxDate)}`
    });

    await db.purchaseOrders.update(po.id, {
      items: nextItems,
      sameTrackingForAll,
      postApprovalStage: 'receiving',
      expectedDeliveryDate: maxDate,
      auditTrail: nextTrail,
      updatedAt: now
    });
    setErrorMsg(null);
    onFeedback(`Rastreios salvos. Previsão do pedido atualizada para ${formatDateBR(maxDate)}.`);
  }

  // Etapa 4: Salvar conferência parcial OU Baixar pedido completo
  async function handleSaveOrSettleReceipt(settleNow: boolean) {
    if (settleNow && !allDraftReceived) {
      setErrorMsg('Todos os itens precisam estar marcados como recebidos para baixar o pedido.');
      return;
    }

    const now = new Date().toISOString();
    const today = todayISO();

    const finalPayableAdjustment =
      adjustPayable && hasAnyDivergence
        ? {
            adjustedTotalCents: Math.max(0, parseBRLInput(adjustedTotalInput)),
            who: userEmail,
            how: adjustHow.trim() || 'Ajuste por divergência',
            reason: adjustReason.trim().slice(0, 120) || 'Divergência no recebimento',
            adjustedAt: now
          }
        : po.payableAdjustment;

    if (!settleNow) {
      const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
        step: po.status,
        action: 'Conferência Parcial Salva',
        actor: userEmail,
        details: `${draftItems.filter((i) => i.received).length}/${draftItems.length} item(ns) conferido(s)`
      });
      await db.purchaseOrders.update(po.id, {
        items: draftItems,
        invoiceNumber: invoiceNumber.trim() || undefined,
        payableAdjustment: finalPayableAdjustment,
        auditTrail: nextTrail,
        updatedAt: now
      });
      onFeedback(`Conferência parcial salva no pedido ${po.code}.`);
      return;
    }

    // Baixa final -> estoque + Contas a Pagar
    const effectiveTotal = finalPayableAdjustment
      ? finalPayableAdjustment.adjustedTotalCents
      : po.totalCents;
    const defaultAccountId = accounts.find((a) => a.active)?.id || accounts[0]?.id || 'acc-principal';
    const settledPo: PurchaseOrder = {
      ...po,
      items: draftItems,
      totalCents: effectiveTotal,
      status: 'received',
      actualDeliveryDate: today,
      receivedAt: now,
      settledAt: now,
      settledBy: userEmail
    };
    const stockUpdates = computeStockAndCostUpdates(settledPo, catalogItems);
    const generatedTxs = !po.convertedToFinanceAt
      ? generatePayablesFromPurchaseOrder({
          po: settledPo,
          accountId: defaultAccountId,
          categories,
          receivedDate: today
        })
      : [];

    const finalTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: 'received',
      action: 'Pedido Baixado (Recebido & Conferido)',
      actor: userEmail,
      details: `NF-e: ${invoiceNumber.trim() || '—'} · Valor final: ${formatBRL(effectiveTotal)}`
    });

    await db.transaction('rw', [db.purchaseOrders, db.catalogItems, db.transactions], async () => {
      await db.purchaseOrders.update(po.id, {
        items: draftItems,
        status: 'received',
        invoiceNumber: invoiceNumber.trim() || undefined,
        payableAdjustment: finalPayableAdjustment,
        totalCents: effectiveTotal,
        actualDeliveryDate: today,
        receivedAt: now,
        settledAt: now,
        settledBy: userEmail,
        convertedToFinanceAt: po.convertedToFinanceAt || now,
        auditTrail: finalTrail,
        updatedAt: now
      });
      for (const upd of stockUpdates) {
        await db.catalogItems.update(upd.id, {
          stockQty: upd.newStockQty,
          costCents: upd.newCostCents,
          updatedAt: now
        });
      }
      if (generatedTxs.length > 0) {
        await db.transactions.bulkPut(generatedTxs);
      }
    });

    onFeedback(`Pedido ${po.code} baixado com sucesso! Ordem de Cobrança liberada.`);
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelReason.trim()) return;
    const now = new Date().toISOString();
    const reason120 = cancelReason.trim().slice(0, 120);
    const nextTrail = appendPurchaseAuditEvent(po.auditTrail, {
      step: 'cancelled',
      action: 'Pedido Cancelado',
      actor: userEmail,
      details: reason120
    });
    await db.purchaseOrders.update(po.id, {
      status: 'cancelled',
      cancelledBy: userEmail,
      cancelledAt: now,
      cancellationReason: reason120,
      auditTrail: nextTrail,
      updatedAt: now
    });
    logAuditEvent({
      category: 'purchasing',
      severity: 'warning',
      action: 'PO_CANCELLED',
      target: po.code,
      details: `Motivo: ${reason120}`,
      actorEmail: userEmail
    });
    setCancelOpen(false);
    setCancelReason('');
    onFeedback(`Pedido ${po.code} cancelado por ${userEmail}.`);
  }

  function handlePrintApprovedOrderPdf() {
    const html = buildFormattedDocumentHtml({
      settings: financeSettings,
      kind: 'purchase_order',
      documentSubtitle: `Ordem de Compra — ${po.code} · Aprovada por ${po.approvedBy || 'Admin'} em ${formatDateBR(po.approvedAt)}`,
      metaPairs: [
        { label: 'Pedido', value: `${po.code} — ${po.title}` },
        { label: 'Fornecedor', value: supplierName },
        { label: 'Centro de Custo', value: costCenterName || '—' },
        { label: 'Solicitante / Emissor', value: originRequisition?.requester || po.createdBy || '—' },
        { label: 'Aprovado por', value: `${po.approvedBy || '—'} (${formatDateBR(po.approvedAt)})` },
        { label: 'Previsão de Entrega', value: formatDateBR(po.expectedDeliveryDate) },
        {
          label: 'Pagamento',
          value: po.paymentType === 'installments' ? `${po.installmentsCount}x parcelado` : 'À vista'
        }
      ],
      columns: ['Item', 'Qtd', 'Unitário', 'Subtotal', 'Motivo da Escolha'],
      rows: po.items.map((it) => [
        it.name,
        String(it.quantity),
        formatBRL(it.unitCostCents),
        formatBRL(it.quantity * it.unitCostCents),
        it.selectionReason || '—'
      ]),
      totals: [
        { label: 'Frete + Desconto', value: `${formatBRL(po.freightCents)} / -${formatBRL(po.discountCents)}` },
        { label: 'Total Aprovado', value: formatBRL(po.totalCents), highlight: true }
      ]
    });
    openFormattedPdfWindow(html);
  }

  function handlePrintBillingOrder() {
    const sortedTrail = [...(po.auditTrail || [])].sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp)
    );
    const isCancelled = po.status === 'cancelled';

    const itemRows = po.items.map((it) => [
      `[Item] ${it.name} (${it.quantity}x)`,
      formatBRL(it.unitCostCents),
      it.trackingCode || '—',
      `${it.selectionReason ? `Escolha: ${it.selectionReason}. ` : ''}${
        it.received
          ? `Recebido ${formatDateBR(it.actualDeliveryDate)} (${it.qualityRating || 5}★)${
              it.partialOrDivergent ? ' [Divergente]' : ''
            }`
          : isCancelled
            ? 'Cancelado'
            : 'Pendente'
      }${it.receiptNotes ? ` · Obs: ${it.receiptNotes}` : ''}`
    ]);

    const trailRows = sortedTrail.map((ev, idx) => [
      `[${idx + 1}] ${formatDateBR(ev.timestamp)}`,
      ev.actor,
      ev.action,
      ev.details || '—'
    ]);

    const html = buildFormattedDocumentHtml({
      settings: financeSettings,
      kind: 'purchase_order',
      documentSubtitle: isCancelled
        ? `Dossiê de Cancelamento — ${po.code} · Cancelado por ${po.cancelledBy || '—'} em ${formatDateBR(po.cancelledAt)}`
        : `Ordem de Cobrança & Dossiê Completo — ${po.code} · Baixado em ${formatDateBR(po.settledAt || po.actualDeliveryDate)}`,
      metaPairs: [
        { label: 'Pedido', value: `${po.code} — ${po.title}` },
        { label: 'Status Final', value: isCancelled ? 'CANCELADO' : 'BAIXADO / RECEBIDO' },
        { label: 'Fornecedor', value: supplierName },
        { label: 'NF-e / Cupom', value: po.invoiceNumber || 'Não informada' },
        { label: 'Centro de Custo', value: costCenterName || '—' },
        { label: 'Solicitante / Emissor', value: originRequisition?.requester || po.createdBy || '—' },
        ...(isCancelled
          ? [
              {
                label: 'Cancelamento',
                value: `${po.cancelledBy || '—'} em ${formatDateBR(po.cancelledAt)} — Motivo: ${po.cancellationReason || '—'}`
              }
            ]
          : [
              { label: 'Aprovado por', value: `${po.approvedBy || '—'} (${formatDateBR(po.approvedAt)})` },
              { label: 'Baixado por', value: `${po.settledBy || userEmail} (${formatDateBR(po.settledAt)})` }
            ])
      ],
      columns: ['Data / Item', 'Valor / Autor', 'Rastreio / Ação', 'Detalhes, Motivos & Conferência'],
      rows: [...itemRows, ...trailRows],
      totals: [
        { label: 'Frete + Desconto', value: `${formatBRL(po.freightCents)} / -${formatBRL(po.discountCents)}` },
        ...(po.quotationExceptionReason
          ? [{ label: 'Exceção de Cotação', value: po.quotationExceptionReason }]
          : []),
        ...(po.payableAdjustment
          ? [
              {
                label: `Ajuste (${po.payableAdjustment.who})`,
                value: `${po.payableAdjustment.how}: ${po.payableAdjustment.reason}`
              }
            ]
          : []),
        {
          label: isCancelled ? 'Valor Previsto (Cancelado)' : 'Total Autorizado para Cobrança',
          value: formatBRL(po.totalCents),
          highlight: true
        }
      ]
    });
    openFormattedPdfWindow(html);
  }

  return (
    <div className="space-y-5 text-base">
      {/* Stepper Visual (6 Etapas) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {STEPS.map((st, idx) => {
          const isCurrent = idx === currentStepIdx;
          const isDone = currentStepIdx > idx;
          return (
            <div
              key={st.id}
              className={`rounded-xl px-3 py-2.5 border font-semibold text-center ${
                isCurrent
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                  : isDone
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                    : 'border-theme surface-elevated text-secondary-theme'
              }`}
            >
              {st.label}
            </div>
          );
        })}
      </div>

      {/* Detalhes Gerais do Pedido */}
      <div className="surface-elevated rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border border-theme">
        <div>
          <div className="text-secondary-theme">Fornecedor</div>
          <div className="font-bold text-primary-theme">{supplierName}</div>
        </div>
        <div>
          <div className="text-secondary-theme">Total do Pedido</div>
          <div className="font-bold text-emerald-400">{formatBRL(po.totalCents)}</div>
        </div>
        <div>
          <div className="text-secondary-theme">Pagamento / Economia</div>
          <div className="font-semibold text-primary-theme">
            {po.paymentType === 'installments' ? `${po.installmentsCount}x` : 'À vista'}
            {orderSavingsCents > 0 && (
              <span className="text-emerald-400 ml-2">(-{formatBRL(orderSavingsCents)})</span>
            )}
          </div>
        </div>
        <div>
          <div className="text-secondary-theme">Previsão de Entrega</div>
          <div className="font-semibold text-cyan-400">{formatDateBR(po.expectedDeliveryDate)}</div>
        </div>
      </div>

      {/* Origem: Requisição Interna */}
      {originRequisition && (
        <div className="surface-elevated rounded-2xl p-4 space-y-2 border border-cyan-500/30 bg-cyan-500/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-cyan-400">
              Origem: Requisição Interna {originRequisition.code}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold">
              Solicitante: {originRequisition.requester}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <span className="text-secondary-theme">Qtd. Solicitada: </span>
              <strong>{originRequisition.quantity}</strong>
            </div>
            <div>
              <span className="text-secondary-theme">Necessário até: </span>
              <strong>{formatDateBR(originRequisition.neededByDate)}</strong>
            </div>
            <div>
              <span className="text-secondary-theme">Centro de Custo: </span>
              <strong>{costCenterName || '—'}</strong>
            </div>
          </div>
          {originRequisition.justification && (
            <p className="text-secondary-theme">
              <strong className="text-primary-theme">Motivo:</strong>{' '}
              {originRequisition.justification}
            </p>
          )}
        </div>
      )}

      {/* Cancelamento Auditado */}
      {po.status === 'cancelled' && (
        <div className="rounded-2xl p-4 border border-rose-500/40 bg-rose-500/10 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold text-rose-400 flex items-center gap-2">
              <XCircle className="w-5 h-5" />
              Pedido Cancelado
            </div>
            <p className="text-primary-theme">
              <strong>Quem cancelou:</strong> {po.cancelledBy || '—'} · <strong>Quando:</strong>{' '}
              {po.cancelledAt ? formatDateBR(po.cancelledAt) : '—'}
            </p>
            <p className="text-secondary-theme">
              <strong>Motivo:</strong> {po.cancellationReason || 'Não informado'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintBillingOrder}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 text-rose-300 font-bold hover:bg-rose-500/30"
          >
            <Printer className="w-4 h-4" />
            Imprimir Dossiê (PDF)
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl p-3 border border-amber-500/30 bg-amber-500/10 text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ETAPA 1: EM COTAÇÃO */}
      {po.status === 'quotation' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-2xl p-4 space-y-3">
            <h4 className="font-bold text-primary-theme">Dados da Cotação do Pedido</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Nome do Fornecedor</label>
                <input
                  type="text"
                  value={quoteSupplierName}
                  onChange={(e) => setQuoteSupplierName(e.target.value)}
                  placeholder="Ex.: Mercado Livre, Amazon, Distribuidora..."
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Tempo de Entrega (dias)</label>
                <input
                  type="number"
                  min={1}
                  value={quoteDeliveryDays}
                  onChange={(e) => setQuoteDeliveryDays(Number(e.target.value) || 1)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Centro de Custo</label>
                <select
                  value={quoteCostCenterId}
                  onChange={(e) => setQuoteCostCenterId(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  {costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Frete Total (R$)</label>
                <input
                  type="text"
                  value={quoteOrderFreightInput}
                  onChange={(e) => setQuoteOrderFreightInput(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Desconto (R$)</label>
                <input
                  type="text"
                  value={quoteDiscountInput}
                  onChange={(e) => setQuoteDiscountInput(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Pagamento</label>
                <select
                  value={quotePaymentType}
                  onChange={(e) => setQuotePaymentType(e.target.value as 'cash' | 'installments')}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="cash">À vista</option>
                  <option value="installments">Parcelado</option>
                </select>
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Total Estimado</label>
                <div className="surface-card rounded-xl px-3 py-2 font-bold text-emerald-400">
                  {formatBRL(previewQuoteTotalCents)}
                </div>
              </div>
            </div>
            {quotePaymentType === 'installments' && (
              <div className="w-40">
                <label className="block text-secondary-theme mb-1">Parcelas</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={quoteInstallments}
                  onChange={(e) => setQuoteInstallments(Number(e.target.value) || 1)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            )}
          </div>

          {po.items.map((item) => {
            const quotes = item.productQuotes || [];
            const similarHistory = findSimilarPreviousItemQuotes(item.name, pastOrders, po.id);
            return (
              <div key={item.id} className="surface-elevated rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-primary-theme">
                      {item.name} ({item.quantity}x)
                    </h4>
                    <p className="text-secondary-theme">
                      Custo atual: {formatBRL(item.unitCostCents)}/un.
                      {item.productUrl && (
                        <a
                          href={item.productUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 text-cyan-400 underline"
                        >
                          Link sugerido
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-secondary-theme">Frete item (R$):</label>
                    <input
                      type="text"
                      value={itemFreightInputs[item.id] || '0,00'}
                      onChange={(e) =>
                        setItemFreightInputs((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="w-24 surface-card rounded-lg px-2 py-1 text-primary-theme text-right"
                    />
                  </div>
                </div>

                {/* Sugestões de compras anteriores parecidas */}
                {similarHistory.length > 0 && (
                  <div className="surface-card rounded-xl p-3 space-y-1.5 border border-cyan-500/30">
                    <div className="text-cyan-400 font-semibold flex items-center gap-1.5">
                      <History className="w-4 h-4" />
                      Itens parecidos comprados anteriormente:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {similarHistory.map((h, idx) => (
                        <button
                          key={`${h.poCode}-${idx}`}
                          type="button"
                          onClick={() =>
                            h.url &&
                            void handleAddLinkToItem(item, {
                              url: h.url,
                              priceCents: h.priceCents,
                              title: `${h.itemName} (${h.poCode})`
                            })
                          }
                          className="px-3 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 font-semibold hover:bg-cyan-500/25"
                        >
                          {h.poCode}: {h.itemName} — {formatBRL(h.priceCents)}
                          {h.url ? ' (+ Usar link)' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3 links de qualquer site com preços distintos */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-secondary-theme">
                      Links Cotados ({quotes.length}/3 obrigatórios com preços distintos)
                    </span>
                    {quotes.length < 3 && (
                      <span className="text-amber-400 font-semibold">
                        Faltam {3 - quotes.length} link(s)
                      </span>
                    )}
                  </div>

                  {quotes.map((q) => (
                    <div
                      key={q.id}
                      className="surface-card rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="px-2 py-0.5 rounded-full bg-slate-700/50 text-cyan-300 font-semibold mr-2">
                          {q.storeName || q.code}
                        </span>
                        {q.url && (
                          <a
                            href={q.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-400 underline break-all"
                          >
                            {q.title || q.url} <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <strong className="text-emerald-400">{formatBRL(q.priceCents)}</strong>
                        <button
                          type="button"
                          onClick={() => void handleRemoveLinkFromItem(item.id, q.id)}
                          className="p-1 text-secondary-theme hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      placeholder="Link do produto (qualquer site: ML, Amazon, Kabum...)"
                      value={linkInputs[item.id] || ''}
                      onChange={(e) =>
                        setLinkInputs((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[220px] surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                    <input
                      type="text"
                      placeholder="Preço (R$)"
                      value={linkPriceInputs[item.id] || ''}
                      onChange={(e) =>
                        setLinkPriceInputs((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="w-32 surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                    <button
                      type="button"
                      disabled={loadingLinkItemId === item.id}
                      onClick={() => void handleAddLinkToItem(item)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                      Adicionar Link
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {showExceptionBox && (
            <div className="surface-elevated rounded-xl p-3 border border-amber-500/40">
              <label className="block text-amber-300 font-semibold mb-1">
                Justificativa de exceção (caso não haja 3 links distintos)
              </label>
              <input
                type="text"
                maxLength={120}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="Ex.: Fornecedor exclusivo / item sob encomenda"
                className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleSaveQuotation(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl surface-elevated text-cyan-400 font-semibold"
            >
              <Save className="w-4 h-4" />
              Salvar Cotação
            </button>
            <button
              type="button"
              onClick={() => void handleSaveQuotation(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Enviar para Aprovação
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ETAPA 2: AGUARDANDO APROVAÇÃO */}
      {po.status === 'pending_approval' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-2xl p-4 space-y-4">
            <h4 className="font-bold text-primary-theme flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
              Aprovação — Escolha 1 opção por item (ao selecionar, as outras ficam bloqueadas)
            </h4>

            {po.items.map((item) => {
              const quotes = item.productQuotes || [];
              const selectedQuote = quotes.find((q) => q.selected);
              return (
                <div key={item.id} className="surface-card rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>
                      {item.name} ({item.quantity}x)
                    </strong>
                    <span>
                      Subtotal:{' '}
                      <strong className="text-emerald-400">
                        {formatBRL(item.unitCostCents * item.quantity)}
                      </strong>
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {quotes.map((q) => {
                      const lockedByOther = Boolean(selectedQuote && selectedQuote.id !== q.id);
                      return (
                        <div
                          key={q.id}
                          className={`rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 border ${
                            q.selected
                              ? 'border-emerald-500 bg-emerald-500/10'
                              : lockedByOther
                                ? 'opacity-45 border-theme'
                                : 'surface-elevated border-theme'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-cyan-300 mr-2">
                              {q.storeName || q.code}
                            </span>
                            {q.url && (
                              <a
                                href={q.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-cyan-400 underline break-all"
                              >
                                {q.title || q.url}
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <strong className="text-emerald-400">{formatBRL(q.priceCents)}</strong>
                            <button
                              type="button"
                              disabled={!canApprove || lockedByOther}
                              onClick={() => void handleToggleSelectOption(item.id, q.id)}
                              className={`px-3 py-1 rounded-lg font-semibold disabled:cursor-not-allowed ${
                                q.selected
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'surface-card text-secondary-theme hover:text-primary-theme'
                              }`}
                            >
                              {q.selected ? 'Selecionada (Deselecionar)' : 'Selecionar'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-secondary-theme mb-1">
                      Motivo da escolha do item (opcional, máx. 120 caracteres)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      disabled={!canApprove}
                      value={selectionReasons[item.id] || ''}
                      onChange={(e) =>
                        setSelectionReasons((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      placeholder="Ex.: Melhor prazo de entrega e frete grátis"
                      className="w-full surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            {canApprove ? (
              <button
                type="button"
                onClick={() => void handleSendApprovedOrder()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
              >
                <CheckCircle2 className="w-5 h-5" />
                Enviar Pedido
              </button>
            ) : (
              <span className="text-amber-400 font-semibold">
                Aguardando aprovação de um administrador.
              </span>
            )}
          </div>
        </div>
      )}

      {/* ETAPA 3: PEDIDO ENVIADO (IMPRIMIR ORDEM DE COMPRA OU PULAR ETAPA) */}
      {currentStepIdx === 2 && (
        <div className="surface-elevated rounded-2xl p-5 space-y-4 border border-cyan-500/30">
          <div>
            <h4 className="text-lg font-bold text-cyan-400">
              3. Pedido Enviado — Ordem de Compra (PDF)
            </h4>
            <p className="text-secondary-theme mt-1">
              Aprovada por {po.approvedBy || 'Admin'} em {formatDateBR(po.approvedAt)}. Imprima a
              Ordem de Compra ou pule para a etapa de Rastreio e Previsão de Entrega.
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={handlePrintApprovedOrderPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold"
            >
              <Printer className="w-4 h-4" />
              Imprimir Ordem de Compra (PDF)
            </button>
            <button
              type="button"
              onClick={() => void handleAdvancePostApprovalStage('tracking')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Pular / Ir para Rastreio
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ETAPA 4: RASTREIO E PREVISÃO POR PRODUTO */}
      {currentStepIdx === 3 && (
        <div className="surface-elevated rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-primary-theme flex items-center gap-2">
              <Truck className="w-5 h-5 text-cyan-400" />
              4. Rastreio &amp; Previsão por Produto (Padrão Correios: AA123456789BR)
            </span>
            {orderSavingsCents > 0 && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">
                Economizado nesta compra: {formatBRL(orderSavingsCents)}
              </span>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-primary-theme font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={sameTrackingForAll}
              onChange={(e) => setSameTrackingForAll(e.target.checked)}
              className="w-4 h-4"
            />
            Mesmo código para todos os produtos?
          </label>

          {sameTrackingForAll ? (
            <div className="surface-card rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">
                  Código de Rastreio Único (Correios)
                </label>
                <input
                  type="text"
                  placeholder="Ex.: AB123456789BR"
                  value={sharedTrackCode}
                  onChange={(e) => setSharedTrackCode(e.target.value.toUpperCase())}
                  className="w-full surface-elevated rounded-lg px-3 py-2 text-primary-theme font-mono"
                />
                {sharedTrackCode.trim() && (
                  <span
                    className={`text-sm font-semibold ${
                      isValidCorreiosTrackingCode(sharedTrackCode)
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {isValidCorreiosTrackingCode(sharedTrackCode)
                      ? 'Padrão Correios válido'
                      : 'Formato esperado: 2 letras + 9 números + 2 letras'}
                  </span>
                )}
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Data de Entrega Prevista</label>
                <input
                  type="date"
                  value={sharedTrackDate}
                  onChange={(e) => setSharedTrackDate(e.target.value)}
                  className="w-full surface-elevated rounded-lg px-3 py-2 text-primary-theme"
                />
              </div>
            </div>
          ) : (
            po.items.map((item) => {
              const isMl =
                (item.productQuotes || []).some((q) => q.selected && q.source === 'mercadolivre') ||
                supplierName === 'Mercado Livre';
              const codeVal = (itemTrackCodes[item.id] || '').trim().toUpperCase();
              const validCode = !codeVal || isValidCorreiosTrackingCode(codeVal);
              return (
                <div key={item.id} className="surface-card rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 font-semibold text-primary-theme">
                    <span>
                      {item.name} ({item.quantity}x)
                    </span>
                    {codeVal && (
                      <span className={validCode ? 'text-emerald-400' : 'text-rose-400'}>
                        {validCode ? 'Padrão Correios válido' : 'Fora do padrão Correios (AB123456789BR)'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Código de rastreio (ex.: AB123456789BR)"
                      value={itemTrackCodes[item.id] || ''}
                      onChange={(e) =>
                        setItemTrackCodes((p) => ({
                          ...p,
                          [item.id]: e.target.value.toUpperCase()
                        }))
                      }
                      className="flex-1 min-w-[200px] surface-elevated rounded-lg px-3 py-1.5 text-primary-theme font-mono"
                    />
                    <input
                      type="date"
                      value={itemTrackDates[item.id] || po.expectedDeliveryDate}
                      onChange={(e) =>
                        setItemTrackDates((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                    />
                    {isMl && (
                      <select
                        value={itemMlTypes[item.id] || 'envios'}
                        onChange={(e) =>
                          setItemMlTypes((p) => ({
                            ...p,
                            [item.id]: e.target.value as MlDeliveryType
                          }))
                        }
                        className="surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                      >
                        <option value="full">ML Full</option>
                        <option value="flex">ML Flex</option>
                        <option value="envios">ML Envios / Correios</option>
                        <option value="retira">Retira</option>
                      </select>
                    )}
                  </div>
                </div>
              );
            })
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleAdvancePostApprovalStage('receiving')}
              className="px-4 py-2 rounded-xl surface-card text-secondary-theme font-semibold"
            >
              Sem rastreio / Ir para Recebimento
            </button>
            <button
              type="button"
              disabled={sameTrackingForAll && !isValidCorreiosTrackingCode(sharedTrackCode)}
              onClick={() => void handleSaveTrackingPerItem()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold disabled:opacity-40"
            >
              <Save className="w-4 h-4" />
              Salvar Rastreios
            </button>
          </div>
        </div>
      )}

      {/* ETAPA 5: RECEBIMENTO E CONFERÊNCIA POR ITEM -> BAIXA */}
      {currentStepIdx === 4 && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-2xl p-4 space-y-3">
            <h4 className="font-bold text-primary-theme flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-400" />
              5. Recebimento &amp; Conferência por Item
            </h4>

            {draftItems.map((item) => (
              <div key={item.id} className="surface-card rounded-xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-bold text-primary-theme cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(item.received)}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((d) =>
                            d.id === item.id
                              ? {
                                  ...d,
                                  received: e.target.checked,
                                  actualDeliveryDate:
                                    d.actualDeliveryDate || (e.target.checked ? todayISO() : undefined)
                                }
                              : d
                          )
                        )
                      }
                      className="w-4 h-4"
                    />
                    {item.name} ({item.quantity}x) — {item.received ? 'Recebido' : 'Pendente'}
                  </label>

                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) =>
                            prev.map((d) => (d.id === item.id ? { ...d, qualityRating: star } : d))
                          )
                        }
                        className={
                          (item.qualityRating || 5) >= star
                            ? 'text-amber-400'
                            : 'text-slate-600'
                        }
                      >
                        <Star className="w-4 h-4 fill-current" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-secondary-theme mb-1">Data real da entrega</label>
                    <input
                      type="date"
                      value={item.actualDeliveryDate || ''}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((d) =>
                            d.id === item.id ? { ...d, actualDeliveryDate: e.target.value } : d
                          )
                        )
                      }
                      className="w-full surface-elevated rounded-lg px-2.5 py-1.5 text-primary-theme"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(item.partialOrDivergent)}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((d) =>
                              d.id === item.id ? { ...d, partialOrDivergent: e.target.checked } : d
                            )
                          )
                        }
                      />
                      Parcial / com divergências
                    </label>
                  </div>
                  <div>
                    <label className="block text-secondary-theme mb-1">
                      Obs. recebimento (120 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={item.receiptNotes || ''}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((d) =>
                            d.id === item.id ? { ...d, receiptNotes: e.target.value } : d
                          )
                        )
                      }
                      placeholder="Opcional"
                      className="w-full surface-elevated rounded-lg px-2.5 py-1.5 text-primary-theme"
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-secondary-theme mb-1">
                  Nº da NF-e / Cupom (para Ordem de Cobrança)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Ex.: NF 004128"
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>

              {hasAnyDivergence && (
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-amber-300 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjustPayable}
                      onChange={(e) => setAdjustPayable(e.target.checked)}
                    />
                    Ajustar valor final a pagar por divergência
                  </label>
                </div>
              )}
            </div>

            {hasAnyDivergence && adjustPayable && (
              <div className="surface-card rounded-xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 border border-amber-500/40">
                <div>
                  <label className="block text-secondary-theme mb-1">Novo Valor Final (R$)</label>
                  <input
                    type="text"
                    value={adjustedTotalInput}
                    onChange={(e) => setAdjustedTotalInput(e.target.value)}
                    className="w-full surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Como foi ajustado</label>
                  <input
                    type="text"
                    value={adjustHow}
                    onChange={(e) => setAdjustHow(e.target.value)}
                    className="w-full surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Por quê (120 chars)</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Motivo da divergência"
                    className="w-full surface-elevated rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleSaveOrSettleReceipt(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                <Save className="w-4 h-4" />
                Salvar Conferência
              </button>
              <button
                type="button"
                disabled={!allDraftReceived}
                onClick={() => void handleSaveOrSettleReceipt(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PackageCheck className="w-5 h-5" />
                Baixar Compra
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ETAPA 6: BAIXADO -> IMPRIMIR HISTÓRICO DE COMPRA (PDF) */}
      {po.status === 'received' && (
        <div className="surface-elevated rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-emerald-500/30">
          <div>
            <div className="font-bold text-emerald-400 flex items-center gap-2">
              <PackageSearch className="w-5 h-5" />
              Pedido Baixado em {formatDateBR(po.settledAt || po.actualDeliveryDate)}
            </div>
            <p className="text-secondary-theme">
              NF-e: {po.invoiceNumber || 'Não informada'} · Conferido por: {po.settledBy || '—'} ·
              Economia: {formatBRL(orderSavingsCents)}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintBillingOrder}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold"
          >
            <Printer className="w-4 h-4" />
            Imprimir Histórico de Compra (PDF)
          </button>
        </div>
      )}

      {/* Resumo Cumulativo das Etapas Anteriores + Auditoria */}
      <div className="surface-elevated rounded-2xl p-4 space-y-3 border border-theme">
        <div className="flex items-center gap-2 font-bold text-primary-theme">
          <Clock className="w-5 h-5 text-cyan-400" />
          <span>Histórico Cumulativo &amp; Auditoria do Pedido</span>
        </div>

        {po.status !== 'quotation' && (
          <div className="space-y-2">
            {po.items.map((item) => (
              <div key={item.id} className="surface-card rounded-xl p-3 space-y-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    {item.name} ({item.quantity}x)
                  </strong>
                  <span>
                    {formatBRL(item.unitCostCents)}/un.
                    {item.trackingCode && (
                      <span className="ml-2 text-cyan-400 font-mono">[{item.trackingCode}]</span>
                    )}
                    {item.mlDeliveryType && (
                      <span className="ml-1 text-amber-300 uppercase">({item.mlDeliveryType})</span>
                    )}
                    {item.received && (
                      <span className="ml-2 text-emerald-400 font-semibold">
                        Recebido {formatDateBR(item.actualDeliveryDate)} ({item.qualityRating || 5}★)
                      </span>
                    )}
                  </span>
                </div>
                {(item.productQuotes || []).length > 0 && (
                  <div className="text-secondary-theme">
                    Links cotados:{' '}
                    {(item.productQuotes || [])
                      .map(
                        (q) =>
                          `${q.storeName || q.code} (${formatBRL(q.priceCents)})${
                            q.selected ? ' [Escolhido]' : ''
                          }`
                      )
                      .join(' · ')}
                  </div>
                )}
                {item.selectionReason && (
                  <div className="text-cyan-300">Motivo da escolha: {item.selectionReason}</div>
                )}
                {item.receiptNotes && (
                  <div className="text-amber-300">Obs. recebimento: {item.receiptNotes}</div>
                )}
              </div>
            ))}
          </div>
        )}

        {(po.auditTrail || []).length > 0 && (
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {[...(po.auditTrail || [])].reverse().map((ev) => (
              <div
                key={ev.id}
                className="surface-card rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <strong className="text-primary-theme">{ev.action}</strong>
                  {ev.details && <span className="text-secondary-theme ml-2">— {ev.details}</span>}
                </div>
                <div className="text-secondary-theme">
                  {ev.actor} · {formatDateBR(ev.timestamp)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cancelamento com Motivo Obrigatório (somente em Cotação ou Aguardando Aprovação) */}
      {(po.status === 'quotation' || po.status === 'pending_approval') && (
        <div className="pt-2 border-t border-theme">
          <button
            type="button"
            onClick={() => {
              setCancelReason('');
              setCancelOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-400 font-semibold"
          >
            <XCircle className="w-4 h-4" />
            Cancelar Pedido
          </button>
        </div>
      )}

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancelar Pedido ${po.code}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmCancel(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Motivo do cancelamento (máx. 120 caracteres) *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              placeholder="Descreva o motivo do cancelamento"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
            <div className="text-secondary-theme text-right mt-1">{cancelReason.length}/120</div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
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
