import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  PackageCheck,
  PackageSearch,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Truck,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import {
  analyzeMlSearchResults,
  checkOverprice,
  computeMaxTrackingDeliveryDate,
  extractMlItemIdFromUrl,
  type MlListing
} from '../lib/mercadoLivre';
import {
  areAllPurchaseItemsReceived,
  buildMercadoLivreListUrl,
  computePurchaseOrderTotalCents,
  computeStockAndCostUpdates,
  countItemsMissingThreeQuotes,
  generatePayablesFromPurchaseOrder
} from '../lib/purchasing';
import { formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import type {
  BankAccount,
  CatalogItem,
  Category,
  PurchaseItemProductQuote,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseTrackingCode
} from '../types/finance';

const STEPS = [
  { id: 'quotation', label: '1. Em Cotação' },
  { id: 'pending_approval', label: '2. Aguardando Aprovação' },
  { id: 'ordered', label: '3. Pedido Realizado & Rastreio' },
  { id: 'received', label: '4. Recebido / Baixado' }
] as const;

function getStepIndex(status: PurchaseOrder['status']): number {
  if (status === 'quotation') return 0;
  if (status === 'pending_approval') return 1;
  if (status === 'ordered' || status === 'approved') return 2;
  if (status === 'received') return 3;
  return -1;
}

export function PurchaseOrderWorkflowModal({
  po,
  catalogItems,
  accounts,
  categories,
  userEmail,
  canApprove,
  onFeedback
}: {
  po: PurchaseOrder;
  catalogItems: CatalogItem[];
  accounts: BankAccount[];
  categories: Category[];
  userEmail: string;
  canApprove: boolean;
  onFeedback: (msg: string) => void;
}) {
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);
  const [mlTopSuggestions, setMlTopSuggestions] = useState<Record<string, MlListing[]>>({});
  const [mlError, setMlError] = useState<string | null>(null);

  // Inputs por item para adicionar código + preço
  const [codeInputs, setCodeInputs] = useState<Record<string, string>>({});
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});

  // Rastreio
  const [trackCode, setTrackCode] = useState('');
  const [trackCarrier, setTrackCarrier] = useState('Mercado Envios');
  const [trackDate, setTrackDate] = useState(po.expectedDeliveryDate || todayISO());

  // Cancelamento auditado
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const currentStepIdx = getStepIndex(po.status);
  const missingThreeCount = countItemsMissingThreeQuotes(po.items);
  const trackingCodes = po.trackingCodes || [];

  async function saveUpdatedItems(nextItems: PurchaseOrderItem[]) {
    const nextTotal = computePurchaseOrderTotalCents(
      nextItems,
      po.freightCents,
      po.discountCents
    );
    await db.purchaseOrders.update(po.id, {
      items: nextItems,
      totalCents: nextTotal,
      updatedAt: new Date().toISOString()
    });
  }

  async function handleConsultMercadoLivre(item: PurchaseOrderItem) {
    setLoadingItemId(item.id);
    setMlError(null);
    try {
      const res = await fetch(`/api/mercadolivre/search?q=${encodeURIComponent(item.name)}`);
      const data = (await res.json()) as { listings?: MlListing[]; error?: string };
      if (!res.ok) {
        setMlError(data.error || `Erro HTTP ${res.status} ao consultar Mercado Livre.`);
        return;
      }

      const listings = data.listings || [];
      const analysis = analyzeMlSearchResults(listings);
      if (analysis.filteredCount === 0) {
        setMlError(`Nenhum anúncio encontrado para "${item.name}". Use o link de busca ou adicione manualmente.`);
        return;
      }

      setMlTopSuggestions((prev) => ({
        ...prev,
        [item.id]: analysis.top3.map((t) => t.listing)
      }));

      const nextItems = po.items.map((it) =>
        it.id === item.id
          ? {
              ...it,
              marketStats: {
                minCents: analysis.minPriceCents,
                avgCents: analysis.averagePriceCents,
                maxCents: analysis.maxPriceCents,
                checkedAt: new Date().toISOString()
              }
            }
          : it
      );
      await saveUpdatedItems(nextItems);
      onFeedback(`Preços ML atualizados para "${item.name}".`);
    } catch {
      setMlError('Servidor offline ou sem acesso ao Mercado Livre. Adicione os códigos manualmente abaixo.');
    } finally {
      setLoadingItemId(null);
    }
  }

  async function handleAddProductQuote(item: PurchaseOrderItem, preset?: MlListing) {
    const rawCode = preset ? preset.id : (codeInputs[item.id] || '').trim();
    const manualPriceCents = preset ? preset.priceCents : parseBRLInput(priceInputs[item.id] || '');
    if (!rawCode) {
      setMlError('Informe o código ou link do produto.');
      return;
    }

    let finalCode = rawCode;
    let finalTitle = preset?.title;
    let finalUrl = preset?.permalink;
    let finalPrice = manualPriceCents;
    let source: 'mercadolivre' | 'manual' = preset ? 'mercadolivre' : 'manual';

    const mlId = extractMlItemIdFromUrl(rawCode);
    if (!preset && mlId && finalPrice <= 0) {
      setLoadingItemId(item.id);
      try {
        const res = await fetch(`/api/mercadolivre/item/${mlId}`);
        const data = (await res.json()) as { listing?: MlListing; error?: string };
        if (res.ok && data.listing) {
          finalCode = data.listing.id;
          finalTitle = data.listing.title;
          finalUrl = data.listing.permalink;
          finalPrice = data.listing.priceCents;
          source = 'mercadolivre';
        } else {
          setMlError(data.error || 'Não foi possível ler o preço do link ML; informe o preço ao lado.');
          setLoadingItemId(null);
          return;
        }
      } catch {
        setMlError('Servidor offline. Informe o código e o preço manualmente ao lado.');
        setLoadingItemId(null);
        return;
      } finally {
        setLoadingItemId(null);
      }
    } else if (!preset && mlId) {
      finalCode = mlId;
      finalUrl = `https://produto.mercadolivre.com.br/${mlId}`;
      source = 'mercadolivre';
    }

    if (finalPrice <= 0) {
      setMlError('Informe um preço válido maior que zero para o código cotado.');
      return;
    }

    const newQuote: PurchaseItemProductQuote = {
      id: crypto.randomUUID(),
      code: finalCode,
      title: finalTitle,
      url: finalUrl,
      priceCents: finalPrice,
      source,
      selected: (item.productQuotes?.length || 0) === 0
    };

    const nextItems = po.items.map((it) => {
      if (it.id !== item.id) return it;
      const nextQuotes = [...(it.productQuotes || []), newQuote];
      return {
        ...it,
        productQuotes: nextQuotes,
        unitCostCents: newQuote.selected ? newQuote.priceCents : it.unitCostCents
      };
    });

    await saveUpdatedItems(nextItems);
    if (!preset) {
      setCodeInputs((p) => ({ ...p, [item.id]: '' }));
      setPriceInputs((p) => ({ ...p, [item.id]: '' }));
    }
    setMlError(null);
  }

  async function handleSelectProductQuote(itemId: string, quoteId: string) {
    const nextItems = po.items.map((it) => {
      if (it.id !== itemId) return it;
      const nextQuotes = (it.productQuotes || []).map((q) => ({
        ...q,
        selected: q.id === quoteId
      }));
      const chosen = nextQuotes.find((q) => q.id === quoteId);
      return {
        ...it,
        productQuotes: nextQuotes,
        unitCostCents: chosen ? chosen.priceCents : it.unitCostCents
      };
    });
    await saveUpdatedItems(nextItems);
  }

  async function handleRemoveProductQuote(itemId: string, quoteId: string) {
    const nextItems = po.items.map((it) =>
      it.id === itemId
        ? { ...it, productQuotes: (it.productQuotes || []).filter((q) => q.id !== quoteId) }
        : it
    );
    await saveUpdatedItems(nextItems);
  }

  async function handleMoveToApproval() {
    await db.purchaseOrders.update(po.id, {
      status: 'pending_approval',
      updatedAt: new Date().toISOString()
    });
    onFeedback(`Pedido ${po.code} enviado para Aguardando Aprovação.`);
  }

  async function handleApproveOrder() {
    if (!canApprove) return;
    await db.purchaseOrders.update(po.id, {
      status: 'ordered',
      approvedBy: userEmail || 'admin',
      updatedAt: new Date().toISOString()
    });
    onFeedback(`Pedido ${po.code} aprovado e realizado! Adicione os códigos de rastreio se houver.`);
  }

  async function handleAddTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!trackCode.trim() || !trackDate) return;
    const now = new Date().toISOString();
    const newEntry: PurchaseTrackingCode = {
      id: crypto.randomUUID(),
      code: trackCode.trim().toUpperCase(),
      carrier: trackCarrier.trim() || undefined,
      estimatedDeliveryDate: trackDate,
      addedAt: now
    };
    const nextTracking = [...trackingCodes, newEntry];
    const maxDate = computeMaxTrackingDeliveryDate(nextTracking) || po.expectedDeliveryDate;

    await db.purchaseOrders.update(po.id, {
      trackingCodes: nextTracking,
      expectedDeliveryDate: maxDate,
      updatedAt: now
    });
    setTrackCode('');
    onFeedback(`Rastreio ${newEntry.code} salvo. Previsão atualizada para ${formatDateBR(maxDate)}.`);
  }

  async function handleRemoveTracking(id: string) {
    const nextTracking = trackingCodes.filter((t) => t.id !== id);
    const maxDate = computeMaxTrackingDeliveryDate(nextTracking) || po.expectedDeliveryDate;
    await db.purchaseOrders.update(po.id, {
      trackingCodes: nextTracking,
      expectedDeliveryDate: maxDate,
      updatedAt: new Date().toISOString()
    });
  }

  async function handleToggleItemReceived(itemId: string) {
    const now = new Date().toISOString();
    const today = todayISO();
    const nextItems = po.items.map((it) =>
      it.id === itemId
        ? { ...it, received: !it.received, receivedAt: !it.received ? today : undefined }
        : it
    );

    const allReceived = areAllPurchaseItemsReceived(nextItems);
    if (!allReceived) {
      await db.purchaseOrders.update(po.id, {
        items: nextItems,
        updatedAt: now
      });
      return;
    }

    // Todos os itens recebidos -> baixa automática do pedido + estoque + financeiro
    const defaultAccountId = accounts.find((a) => a.active)?.id || accounts[0]?.id || 'acc-principal';
    const updatedPo: PurchaseOrder = {
      ...po,
      items: nextItems,
      status: 'received',
      actualDeliveryDate: today,
      receivedAt: now
    };
    const stockUpdates = computeStockAndCostUpdates(updatedPo, catalogItems);
    const generatedTxs = !po.convertedToFinanceAt
      ? generatePayablesFromPurchaseOrder({
          po: updatedPo,
          accountId: defaultAccountId,
          categories,
          receivedDate: today
        })
      : [];

    await db.transaction('rw', [db.purchaseOrders, db.catalogItems, db.transactions], async () => {
      await db.purchaseOrders.update(po.id, {
        items: nextItems,
        status: 'received',
        actualDeliveryDate: today,
        receivedAt: now,
        convertedToFinanceAt: po.convertedToFinanceAt || now,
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

    onFeedback(
      `Todos os itens recebidos! Pedido ${po.code} baixado, estoque atualizado e Contas a Pagar gerado.`
    );
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelReason.trim()) return;
    const now = new Date().toISOString();
    await db.purchaseOrders.update(po.id, {
      status: 'cancelled',
      cancelledBy: userEmail || 'usuário',
      cancelledAt: now,
      cancellationReason: cancelReason.trim(),
      updatedAt: now
    });
    setCancelOpen(false);
    setCancelReason('');
    onFeedback(`Pedido ${po.code} cancelado por ${userEmail || 'usuário'}.`);
  }

  return (
    <div className="space-y-5 text-base">
      {/* Stepper Visual */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

      {/* Banner Cancelamento Auditado */}
      {po.status === 'cancelled' && (
        <div className="rounded-2xl p-4 border border-rose-500/40 bg-rose-500/10 space-y-1">
          <div className="font-bold text-rose-400 flex items-center gap-2">
            <XCircle className="w-5 h-5" />
            Pedido Cancelado
          </div>
          <p className="text-primary-theme">
            <strong>Quem cancelou:</strong> {po.cancelledBy || 'Não registrado'} ·{' '}
            <strong>Quando:</strong> {po.cancelledAt ? formatDateBR(po.cancelledAt) : '—'}
          </p>
          <p className="text-secondary-theme">
            <strong>Motivo:</strong> {po.cancellationReason || 'Não informado'}
          </p>
        </div>
      )}

      {mlError && (
        <div className="rounded-xl p-3 border border-amber-500/30 bg-amber-500/10 text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{mlError}</span>
        </div>
      )}

      {/* Etapa 1: Em Cotação */}
      {po.status === 'quotation' && (
        <div className="space-y-4">
          {missingThreeCount > 0 && (
            <div className="rounded-xl p-3 border border-amber-500/30 bg-amber-500/10 text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                Alerta: {missingThreeCount} item(ns) ainda têm menos de 3 códigos de produto
                cotados.
              </span>
            </div>
          )}

          {po.items.map((item) => {
            const quotes = item.productQuotes || [];
            const suggestions = mlTopSuggestions[item.id] || [];
            return (
              <div key={item.id} className="surface-elevated rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-primary-theme">
                      {item.name} ({item.quantity}x)
                    </h4>
                    <p className="text-secondary-theme">
                      Preço selecionado: <strong>{formatBRL(item.unitCostCents)}/un.</strong> ·
                      Subtotal: {formatBRL(item.unitCostCents * item.quantity)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildMercadoLivreListUrl(item.name)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-card text-cyan-400 font-semibold"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Buscar no ML
                    </a>
                    <button
                      type="button"
                      disabled={loadingItemId === item.id}
                      onClick={() => void handleConsultMercadoLivre(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${loadingItemId === item.id ? 'animate-spin' : ''}`}
                      />
                      Consultar Preços ML
                    </button>
                  </div>
                </div>

                {item.marketStats && (
                  <div className="grid grid-cols-3 gap-2 surface-card rounded-xl p-3 text-center">
                    <div>
                      <div className="text-secondary-theme">Mais Baixo</div>
                      <div className="font-bold text-emerald-400">
                        {formatBRL(item.marketStats.minCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-secondary-theme">Preço Médio</div>
                      <div className="font-bold text-amber-400">
                        {formatBRL(item.marketStats.avgCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-secondary-theme">Mais Alto</div>
                      <div className="font-bold text-rose-400">
                        {formatBRL(item.marketStats.maxCents)}
                      </div>
                    </div>
                  </div>
                )}

                {suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((sug) => (
                      <button
                        key={sug.id}
                        type="button"
                        onClick={() => void handleAddProductQuote(item, sug)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 font-semibold"
                      >
                        <Plus className="w-4 h-4" />
                        {sug.id} ({formatBRL(sug.priceCents)})
                      </button>
                    ))}
                  </div>
                )}

                {/* Lista de códigos cotados + preço ao lado */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-secondary-theme">
                      Códigos / Links Cotados ({quotes.length}/3 recomendados)
                    </span>
                    {quotes.length < 3 && (
                      <span className="text-amber-400 font-semibold">
                        Falta(m) {3 - quotes.length} código(s)
                      </span>
                    )}
                  </div>

                  {quotes.map((q) => (
                    <div
                      key={q.id}
                      className={`surface-card rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 border ${
                        q.selected ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-bold text-primary-theme">{q.code}</span>
                        {q.title && (
                          <span className="text-secondary-theme ml-2">{q.title}</span>
                        )}
                        {q.url && (
                          <a
                            href={q.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-400 ml-2 underline"
                          >
                            Abrir <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <strong className="text-emerald-400">{formatBRL(q.priceCents)}</strong>
                        <button
                          type="button"
                          onClick={() => void handleSelectProductQuote(item.id, q.id)}
                          className={`px-2.5 py-1 rounded-lg font-semibold ${
                            q.selected
                              ? 'bg-emerald-500 text-slate-950'
                              : 'surface-elevated text-secondary-theme'
                          }`}
                        >
                          {q.selected ? 'Selecionado' : 'Usar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveProductQuote(item.id, q.id)}
                          className="p-1 text-secondary-theme hover:text-rose-400"
                          aria-label="Remover código"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Adicionar código + preço ao lado */}
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Código MLB ou link do Mercado Livre / fornecedor"
                      value={codeInputs[item.id] || ''}
                      onChange={(e) =>
                        setCodeInputs((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[200px] surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                    <input
                      type="text"
                      placeholder="Preço R$ (opcional p/ link ML)"
                      value={priceInputs[item.id] || ''}
                      onChange={(e) =>
                        setPriceInputs((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="w-44 surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddProductQuote(item)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                      Adicionar Código
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => void handleMoveToApproval()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Enviar para Aprovação
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Etapa 2: Aguardando Aprovação */}
      {po.status === 'pending_approval' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-2xl p-4 space-y-3">
            <h4 className="font-bold text-primary-theme flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
              Revisão para Aprovação — Total: {formatBRL(po.totalCents)}
            </h4>
            {po.items.map((item) => {
              const over = item.marketStats
                ? checkOverprice(item.unitCostCents, item.marketStats.avgCents, 15)
                : null;
              return (
                <div key={item.id} className="surface-card rounded-xl p-3 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>
                      {item.name} ({item.quantity}x)
                    </strong>
                    <span>
                      Unitário: <strong>{formatBRL(item.unitCostCents)}</strong>
                    </span>
                  </div>
                  {item.marketStats && (
                    <div className="text-secondary-theme flex flex-wrap gap-3">
                      <span>Mais Baixo: {formatBRL(item.marketStats.minCents)}</span>
                      <span>Médio ML: {formatBRL(item.marketStats.avgCents)}</span>
                      <span>Mais Alto: {formatBRL(item.marketStats.maxCents)}</span>
                      {over?.isOverpriced && (
                        <span className="text-rose-400 font-semibold">
                          Sobrepreço: +{over.diffPercent}%
                        </span>
                      )}
                    </div>
                  )}
                  {(item.productQuotes || []).length > 0 && (
                    <div className="text-secondary-theme">
                      Códigos cotados:{' '}
                      {(item.productQuotes || [])
                        .map((q) => `${q.code} (${formatBRL(q.priceCents)})`)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            {canApprove ? (
              <button
                type="button"
                onClick={() => void handleApproveOrder()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
              >
                <CheckCircle2 className="w-5 h-5" />
                Aprovar &amp; Realizar Pedido
              </button>
            ) : (
              <span className="text-amber-400 font-semibold">
                Aguardando usuário com permissão de aprovação.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Etapa 3: Pedido Realizado (Rastreio + Recebimento por item) */}
      {(po.status === 'ordered' || po.status === 'approved') && (
        <div className="space-y-4">
          {/* Rastreios */}
          <div className="surface-elevated rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-bold text-primary-theme flex items-center gap-2">
                <Truck className="w-5 h-5 text-cyan-400" />
                Códigos de Rastreio (se existir)
              </span>
              <span className="text-cyan-400 font-semibold">
                Previsão (maior data): {formatDateBR(po.expectedDeliveryDate)}
              </span>
            </div>

            <form onSubmit={(e) => void handleAddTracking(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                placeholder="Código de rastreio"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                className="flex-1 min-w-[180px] surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <input
                type="text"
                placeholder="Transportadora"
                value={trackCarrier}
                onChange={(e) => setTrackCarrier(e.target.value)}
                className="w-40 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <input
                type="date"
                required
                value={trackDate}
                onChange={(e) => setTrackDate(e.target.value)}
                className="surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                + Rastreio
              </button>
            </form>

            {trackingCodes.map((t) => (
              <div
                key={t.id}
                className="surface-card rounded-xl px-3 py-2 flex items-center justify-between"
              >
                <span>
                  <strong className="font-mono">{t.code}</strong> ({t.carrier || 'Entrega'}) ·
                  Prev: {formatDateBR(t.estimatedDeliveryDate)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveTracking(t.id)}
                  className="text-secondary-theme hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Recebimento Item a Item */}
          <div className="surface-elevated rounded-2xl p-4 space-y-3">
            <h4 className="font-bold text-primary-theme flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-400" />
              Recebimento dos Itens (baixa automática ao receber todos)
            </h4>
            {po.items.map((item) => (
              <div
                key={item.id}
                className="surface-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div>
                  <span className="font-semibold text-primary-theme">
                    {item.name} ({item.quantity}x)
                  </span>
                  <span className="text-secondary-theme ml-2">
                    {formatBRL(item.unitCostCents * item.quantity)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleItemReceived(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-semibold ${
                    item.received
                      ? 'bg-emerald-500 text-slate-950'
                      : 'surface-elevated text-secondary-theme hover:text-primary-theme'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {item.received ? 'Recebido' : 'Marcar Recebido'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Etapa 4: Recebido */}
      {po.status === 'received' && (
        <div className="surface-elevated rounded-2xl p-4 space-y-2 border border-emerald-500/30">
          <div className="font-bold text-emerald-400 flex items-center gap-2">
            <PackageSearch className="w-5 h-5" />
            Pedido Recebido e Baixado em {formatDateBR(po.actualDeliveryDate)}
          </div>
          <p className="text-secondary-theme">
            Aprovado por: {po.approvedBy || '—'} · Total: {formatBRL(po.totalCents)} · Estoque e
            Contas a Pagar atualizados.
          </p>
        </div>
      )}

      {/* Cancelamento com Motivo Obrigatório */}
      {po.status !== 'received' && po.status !== 'cancelled' && (
        <div className="pt-2 border-t border-theme">
          {!cancelOpen ? (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-400 font-semibold"
            >
              <XCircle className="w-4 h-4" />
              Cancelar Pedido
            </button>
          ) : (
            <form onSubmit={(e) => void handleConfirmCancel(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                placeholder="Informe o motivo do cancelamento (obrigatório)"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="flex-1 min-w-[240px] surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-500 text-slate-950 font-semibold"
              >
                Confirmar Cancelamento
              </button>
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="px-3 py-2 rounded-xl surface-elevated text-secondary-theme"
              >
                Voltar
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
