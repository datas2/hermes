import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  PackageSearch,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Truck
} from 'lucide-react';
import { db } from '../db/database';
import {
  analyzeMlSearchResults,
  checkOverprice,
  computeMaxTrackingDeliveryDate,
  type MlListing,
  type MlMarketAnalysis
} from '../lib/mercadoLivre';
import { formatBRL, formatDateBR, todayISO } from '../lib/format';
import type { CatalogItem, PurchaseOrder, PurchaseTrackingCode } from '../types/finance';

interface ItemMlState {
  itemId: string;
  itemName: string;
  quantity: number;
  unitCostCents: number;
  catalogItemId?: string | null;
  listings: MlListing[];
  error?: string;
  cached?: boolean;
}

export function MercadoLivrePoPanel({
  po,
  catalogItems,
  onUpdated
}: {
  po: PurchaseOrder;
  catalogItems: CatalogItem[];
  onUpdated?: (msg: string) => void;
}) {
  const [onlyFull, setOnlyFull] = useState(false);
  const [onlyFreeShipping, setOnlyFreeShipping] = useState(false);
  const [onlyGreenReputation, setOnlyGreenReputation] = useState(true);
  const [overpriceThresholdPct, setOverpriceThresholdPct] = useState(15);

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [itemResults, setItemResults] = useState<ItemMlState[]>([]);

  // Rastreios pós-pedido
  const [trackCode, setTrackCode] = useState('');
  const [trackCarrier, setTrackCarrier] = useState('Mercado Envios');
  const [trackDate, setTrackDate] = useState(po.expectedDeliveryDate || todayISO());
  const [trackNotes, setTrackNotes] = useState('');

  const trackingCodes = po.trackingCodes || [];

  const analyzedItems = useMemo(() => {
    return itemResults.map((res) => {
      const analysis: MlMarketAnalysis = analyzeMlSearchResults(res.listings, {
        onlyFull,
        onlyFreeShipping,
        onlyGreenReputation
      });
      const overprice = checkOverprice(
        res.unitCostCents,
        analysis.averagePriceCents,
        overpriceThresholdPct
      );
      return { ...res, analysis, overprice };
    });
  }, [itemResults, onlyFull, onlyFreeShipping, onlyGreenReputation, overpriceThresholdPct]);

  const consolidated = useMemo(() => {
    const valid = analyzedItems.filter((i) => i.analysis.averagePriceCents > 0);
    if (valid.length === 0) return null;

    const totalMarketAvgCents = valid.reduce(
      (sum, i) => sum + i.analysis.averagePriceCents * i.quantity,
      0
    );
    const totalOrderQuotedCents = valid.reduce(
      (sum, i) => sum + i.unitCostCents * i.quantity,
      0
    );
    const overallOverprice = checkOverprice(
      totalOrderQuotedCents,
      totalMarketAvgCents,
      overpriceThresholdPct
    );
    return { totalMarketAvgCents, totalOrderQuotedCents, overallOverprice };
  }, [analyzedItems, overpriceThresholdPct]);

  async function handleSearchAllItems() {
    if (po.items.length === 0) {
      setSearchError('Este pedido não possui itens cadastrados.');
      return;
    }

    setLoadingSearch(true);
    setSearchError(null);
    const nextResults: ItemMlState[] = [];

    for (const item of po.items) {
      try {
        const res = await fetch(
          `/api/mercadolivre/search?q=${encodeURIComponent(item.name)}`
        );
        const data = (await res.json()) as {
          listings?: MlListing[];
          cached?: boolean;
          error?: string;
        };

        if (!res.ok) {
          nextResults.push({
            itemId: item.id,
            itemName: item.name,
            quantity: item.quantity,
            unitCostCents: item.unitCostCents,
            catalogItemId: item.catalogItemId,
            listings: [],
            error: data.error || `Erro HTTP ${res.status}`
          });
          if (res.status === 429) {
            setSearchError(data.error || 'Limite interno de consultas atingido.');
            break;
          }
          continue;
        }

        nextResults.push({
          itemId: item.id,
          itemName: item.name,
          quantity: item.quantity,
          unitCostCents: item.unitCostCents,
          catalogItemId: item.catalogItemId,
          listings: data.listings || [],
          cached: data.cached
        });
      } catch {
        nextResults.push({
          itemId: item.id,
          itemName: item.name,
          quantity: item.quantity,
          unitCostCents: item.unitCostCents,
          catalogItemId: item.catalogItemId,
          listings: [],
          error: 'Servidor offline ou sem conexão com o Mercado Livre.'
        });
      }
    }

    setItemResults(nextResults);
    setLoadingSearch(false);
  }

  async function handleSaveBenchmarkToCatalogAndPo() {
    const now = new Date().toISOString();
    const today = todayISO();

    if (consolidated) {
      await db.purchaseOrders.update(po.id, {
        marketBenchmarkCents: consolidated.totalMarketAvgCents,
        updatedAt: now
      });
    }

    let savedCatalogCount = 0;
    for (const item of analyzedItems) {
      if (!item.catalogItemId || item.analysis.averagePriceCents <= 0) continue;
      const cat = catalogItems.find((c) => c.id === item.catalogItemId);
      if (!cat) continue;
      const history = [...(cat.marketPriceHistory || [])];
      history.push({
        date: today,
        avgPriceCents: item.analysis.averagePriceCents,
        source: 'mercadolivre'
      });
      await db.catalogItems.update(cat.id, {
        marketPriceHistory: history.slice(-24),
        updatedAt: now
      });
      savedCatalogCount += 1;
    }

    onUpdated?.(
      `Média de mercado salva no pedido${savedCatalogCount > 0 ? ` e em ${savedCatalogCount} item(ns) do catálogo` : ''}.`
    );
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
      notes: trackNotes.trim() || undefined,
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
    setTrackNotes('');
    onUpdated?.(
      `Rastreio ${newEntry.code} adicionado. Previsão do pedido atualizada para ${formatDateBR(maxDate)}.`
    );
  }

  async function handleRemoveTracking(id: string) {
    const nextTracking = trackingCodes.filter((t) => t.id !== id);
    const maxDate = computeMaxTrackingDeliveryDate(nextTracking) || po.expectedDeliveryDate;
    await db.purchaseOrders.update(po.id, {
      trackingCodes: nextTracking,
      expectedDeliveryDate: maxDate,
      updatedAt: new Date().toISOString()
    });
    onUpdated?.('Código de rastreio removido.');
  }

  return (
    <div className="space-y-6 text-base">
      {/* Seção 1: Pesquisa de Mercado & Top 3 Mercado Livre */}
      <div className="surface-elevated rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-primary-theme">
            <PackageSearch className="w-5 h-5 text-amber-400" />
            <span>Benchmark & Top 3 Opções no Mercado Livre</span>
          </div>
          <button
            type="button"
            onClick={() => void handleSearchAllItems()}
            disabled={loadingSearch}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingSearch ? 'animate-spin' : ''}`} />
            {loadingSearch ? 'Consultando ML...' : 'Consultar Mercado Livre'}
          </button>
        </div>

        {/* Filtros e Limiar */}
        <div className="flex flex-wrap items-center gap-4 text-base">
          <label className="inline-flex items-center gap-2 text-secondary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={onlyGreenReputation}
              onChange={(e) => setOnlyGreenReputation(e.target.checked)}
              className="rounded"
            />
            Reputação Verde
          </label>
          <label className="inline-flex items-center gap-2 text-secondary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={onlyFull}
              onChange={(e) => setOnlyFull(e.target.checked)}
              className="rounded"
            />
            Somente Full
          </label>
          <label className="inline-flex items-center gap-2 text-secondary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={onlyFreeShipping}
              onChange={(e) => setOnlyFreeShipping(e.target.checked)}
              className="rounded"
            />
            Frete Grátis
          </label>
          <div className="flex items-center gap-2">
            <span className="text-secondary-theme">Alerta sobrepreço ≥</span>
            <input
              type="number"
              min={1}
              max={100}
              value={overpriceThresholdPct}
              onChange={(e) => setOverpriceThresholdPct(Number(e.target.value) || 15)}
              className="w-16 surface-card rounded-lg px-2 py-1 text-primary-theme text-center"
            />
            <span className="text-secondary-theme">%</span>
          </div>
        </div>

        {searchError && (
          <div className="rounded-xl p-3 border border-amber-500/30 bg-amber-500/10 text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{searchError}</span>
          </div>
        )}

        {consolidated && (
          <div
            className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
              consolidated.overallOverprice.isOverpriced
                ? 'border-rose-500/40 bg-rose-500/10'
                : 'border-emerald-500/30 bg-emerald-500/10'
            }`}
          >
            <div>
              <div className="font-bold text-primary-theme">
                Média da Compra: {formatBRL(consolidated.totalOrderQuotedCents)} vs. Média Mercado
                Livre: {formatBRL(consolidated.totalMarketAvgCents)}
              </div>
              <div className="text-secondary-theme">
                {consolidated.overallOverprice.isOverpriced ? (
                  <span className="text-rose-400 font-semibold">
                    Alerta de Sobrepreço: +{consolidated.overallOverprice.diffPercent}% acima da
                    média de mercado!
                  </span>
                ) : (
                  <span className="text-emerald-400 font-semibold">
                    Dentro do mercado ({consolidated.overallOverprice.diffPercent > 0 ? '+' : ''}
                    {consolidated.overallOverprice.diffPercent}% vs. média ML).
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveBenchmarkToCatalogAndPo()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              <ShieldCheck className="w-4 h-4" />
              Salvar Média no Pedido & Catálogo
            </button>
          </div>
        )}

        {/* Resultados por Item */}
        {analyzedItems.map((item) => (
          <div key={item.itemId} className="surface-card rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-primary-theme">
                  {item.itemName} ({item.quantity}x)
                </span>
                <span className="text-secondary-theme ml-2">
                  Unitário no pedido: {formatBRL(item.unitCostCents)}
                </span>
              </div>
              {item.analysis.averagePriceCents > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-amber-400 font-semibold">
                    Média ML: {formatBRL(item.analysis.averagePriceCents)}
                  </span>
                  {item.overprice.isOverpriced && (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-semibold">
                      +{item.overprice.diffPercent}% sobrepreço
                    </span>
                  )}
                </div>
              )}
            </div>

            {item.error && (
              <p className="text-amber-400">{item.error}</p>
            )}

            {item.analysis.top3.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {item.analysis.top3.map(({ tag, listing }) => (
                  <a
                    key={listing.id}
                    href={listing.permalink}
                    target="_blank"
                    rel="noreferrer"
                    className="surface-elevated rounded-xl p-3 border border-theme hover:border-amber-400/50 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold text-sm">
                          {tag}
                        </span>
                        <ExternalLink className="w-4 h-4 text-secondary-theme shrink-0" />
                      </div>
                      <p className="font-semibold text-primary-theme line-clamp-2">
                        {listing.title}
                      </p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-emerald-400">
                        {formatBRL(listing.priceCents)}
                      </p>
                      <p className="text-secondary-theme">
                        {listing.sellerName} · ~{listing.estimatedDeliveryDays}d
                        {listing.isFull ? ' · Full' : ''}
                        {listing.freeShipping ? ' · Frete Grátis' : ''}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Seção 2: Múltiplos Rastreios & Maior Data de Entrega */}
      <div className="surface-elevated rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-primary-theme">
            <Truck className="w-5 h-5 text-cyan-400" />
            <span>Códigos de Rastreio & Previsão de Entrega</span>
          </div>
          <span className="text-cyan-400 font-semibold">
            Previsão do Pedido (maior data): {formatDateBR(po.expectedDeliveryDate)}
          </span>
        </div>

        <form onSubmit={(e) => void handleAddTracking(e)} className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            placeholder="Código de rastreio (ex: BR123456789ML)"
            value={trackCode}
            onChange={(e) => setTrackCode(e.target.value)}
            className="flex-1 min-w-[200px] surface-card rounded-xl px-3 py-2 text-primary-theme"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
          >
            <Plus className="w-4 h-4" />
            Adicionar Rastreio
          </button>
        </form>

        {trackingCodes.length === 0 ? (
          <p className="text-secondary-theme">
            Nenhum rastreio vinculado. Ao adicionar códigos, a previsão do pedido é atualizada
            automaticamente para a maior data de entrega.
          </p>
        ) : (
          <div className="space-y-2">
            {trackingCodes.map((t) => (
              <div
                key={t.id}
                className="surface-card rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="font-mono font-bold text-primary-theme">{t.code}</span>
                  {t.carrier && <span className="text-secondary-theme ml-2">({t.carrier})</span>}
                  <span className="text-cyan-400 ml-3">
                    Previsão: {formatDateBR(t.estimatedDeliveryDate)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveTracking(t.id)}
                  className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                  aria-label="Remover rastreio"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
