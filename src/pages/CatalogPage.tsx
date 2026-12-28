import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ExternalLink,
  Package,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { formatBRL, formatPercent, parseBRLInput } from '../lib/format';
import { Modal } from '../components/Modal';
import type { CatalogItemType, CatalogRecurringFrequency } from '../types/finance';

const FREQUENCY_LABELS: Record<CatalogRecurringFrequency, string> = {
  diaria: 'Diária',
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral'
};

export function CatalogPage() {
  const { catalogItems, partners } = useFinanceData();
  const [typeFilter, setTypeFilter] = useState<'all' | CatalogItemType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form
  const [name, setName] = useState('');
  const [type, setType] = useState<CatalogItemType>('service');
  const [recurringFrequency, setRecurringFrequency] =
    useState<CatalogRecurringFrequency>('mensal');
  const [sku, setSku] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [costInput, setCostInput] = useState('0,00');
  const [supplierId, setSupplierId] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [deliveryDays, setDeliveryDays] = useState(7);
  const [freightInput, setFreightInput] = useState('0,00');
  const [paymentOption, setPaymentOption] = useState<'cash' | '1x' | '2x' | '3x' | '4x' | '5x' | '6x'>('cash');
  const [discountType, setDiscountType] = useState<'value' | 'percent'>('value');
  const [discountInput, setDiscountInput] = useState('0,00');
  const [paymentDiscountPercent, setPaymentDiscountPercent] = useState(0);
  const [trackStock, setTrackStock] = useState(true);
  const [stockQty, setStockQty] = useState(0);
  const [minStockQty, setMinStockQty] = useState(5);
  const [description, setDescription] = useState('');

  const suppliers = useMemo(
    () => partners.filter((p) => p.role === 'supplier' || p.role === 'both'),
    [partners]
  );
  const supplierMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const filtered = useMemo(
    () => catalogItems.filter((i) => typeFilter === 'all' || i.type === typeFilter),
    [catalogItems, typeFilter]
  );

  const lowStockItems = useMemo(
    () =>
      catalogItems.filter(
        (i) => i.type === 'product' && i.trackStock && i.stockQty <= i.minStockQty
      ),
    [catalogItems]
  );

  const previewCostCents = parseBRLInput(costInput);
  const previewPriceCents = parseBRLInput(priceInput);
  const previewProfitCents = previewPriceCents - previewCostCents;
  const previewMargin = previewPriceCents > 0 ? previewProfitCents / previewPriceCents : null;

  const openNew = () => {
    setEditingId(null);
    setName('');
    setType('service');
    setRecurringFrequency('mensal');
    setSku('');
    setPriceInput('');
    setCostInput('0,00');
    setSupplierId('');
    setProductUrl('');
    setDeliveryDays(7);
    setFreightInput('0,00');
    setPaymentOption('cash');
    setDiscountType('value');
    setDiscountInput('0,00');
    setPaymentDiscountPercent(0);
    setTrackStock(true);
    setStockQty(0);
    setMinStockQty(5);
    setDescription('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const isCash = paymentOption === 'cash';
    const installmentsCount = isCash ? 1 : Number(paymentOption.replace('x', '')) || 1;
    const payload = {
      name: name.trim(),
      type,
      recurringFrequency: type === 'contract' ? recurringFrequency : undefined,
      sku: sku.trim() || undefined,
      priceCents: parseBRLInput(priceInput),
      costCents: parseBRLInput(costInput),
      supplierId: supplierId || null,
      productUrl: productUrl.trim() || undefined,
      deliveryDays: Math.max(0, deliveryDays),
      freightCents: parseBRLInput(freightInput),
      paymentType: (isCash ? 'cash' : 'installments') as 'cash' | 'installments',
      installmentsCount,
      discountType,
      discountCents: discountType === 'value' ? parseBRLInput(discountInput) : 0,
      paymentDiscountPercent: discountType === 'percent' ? Math.max(0, paymentDiscountPercent) : 0,
      trackStock: type === 'product' ? trackStock : false,
      stockQty: type === 'product' ? stockQty : 0,
      minStockQty: type === 'product' && trackStock ? minStockQty : 0,
      description: description.trim() || undefined,
      active: true,
      updatedAt: now
    };

    if (editingId) {
      await db.catalogItems.update(editingId, payload);
    } else {
      await db.catalogItems.put({
        id: crypto.randomUUID(),
        ...payload,
        createdAt: now
      });
    }
    setModalOpen(false);
  };

  const typeLabel = (t: CatalogItemType) =>
    t === 'service' ? 'Serviço Pontual' : t === 'contract' ? 'Serviço Recorrente' : 'Produto';

  return (
    <div className="space-y-6">
      {lowStockItems.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center gap-3 text-base text-amber-300">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <span>
            <strong>Alerta de Estoque Mínimo:</strong>{' '}
            {lowStockItems.map((i) => `${i.name} (${i.stockQty} un.)`).join(', ')}.
          </span>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'contract', 'service', 'product'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3.5 py-2 rounded-xl text-base font-semibold transition-colors ${
                typeFilter === t
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme'
              }`}
            >
              {t === 'all' ? 'Todos' : typeLabel(t)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Item no Catálogo
        </button>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4">Tipo / Freq.</th>
                <th className="py-3 px-4">Fornecedor</th>
                <th className="py-3 px-4 text-right">Custo</th>
                <th className="py-3 px-4 text-right">Venda</th>
                <th className="py-3 px-4 text-right">Lucro</th>
                <th className="py-3 px-4">Qtd / Estoque</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-secondary-theme">
                    <Boxes className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
                    Nenhum item cadastrado no catálogo.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const low =
                    item.type === 'product' && item.trackStock && item.stockQty <= item.minStockQty;
                  const profitCents = item.priceCents - item.costCents;
                  const sup = item.supplierId ? supplierMap.get(item.supplierId) : undefined;
                  return (
                    <tr key={item.id} className="hover:bg-slate-800/20">
                      <td className="py-3 px-4">
                        <div className="font-medium text-primary-theme flex items-center gap-2">
                          <Package className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>{item.name}</span>
                          {item.productUrl && (
                            <a
                              href={item.productUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Abrir link do produto/serviço"
                              className="text-cyan-400 hover:text-cyan-300"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                        {item.sku && <p className="text-muted-theme font-mono">SKU: {item.sku}</p>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-0.5 rounded-full surface-elevated text-secondary-theme">
                          {typeLabel(item.type)}
                        </span>
                        {item.type === 'contract' && item.recurringFrequency && (
                          <div className="text-cyan-400 mt-0.5">
                            {FREQUENCY_LABELS[item.recurringFrequency]}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">{sup?.name || '—'}</td>
                      <td className="py-3 px-4 text-right text-secondary-theme">
                        {formatBRL(item.costCents)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-primary-theme">
                        {formatBRL(item.priceCents)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold ${
                          profitCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatBRL(profitCents)}
                      </td>
                      <td className="py-3 px-4">
                        {item.type === 'product' ? (
                          <span className={low ? 'text-rose-400 font-semibold' : 'text-primary-theme'}>
                            {item.stockQty} un. {low ? '(Baixo)' : ''}
                          </span>
                        ) : (
                          <span className="text-muted-theme">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setName(item.name);
                            setType(item.type);
                            setRecurringFrequency(item.recurringFrequency || 'mensal');
                            setSku(item.sku || '');
                            setPriceInput((item.priceCents / 100).toFixed(2).replace('.', ','));
                            setCostInput((item.costCents / 100).toFixed(2).replace('.', ','));
                            setSupplierId(item.supplierId || '');
                            setProductUrl(item.productUrl || '');
                            setDeliveryDays(item.deliveryDays ?? 7);
                            setFreightInput(((item.freightCents || 0) / 100).toFixed(2).replace('.', ','));
                            setPaymentOption(
                              item.paymentType === 'installments'
                                ? (`${Math.min(6, Math.max(1, item.installmentsCount || 1))}x` as
                                    | '1x'
                                    | '2x'
                                    | '3x'
                                    | '4x'
                                    | '5x'
                                    | '6x')
                                : 'cash'
                            );
                            setDiscountType(item.discountType || 'value');
                            setDiscountInput(((item.discountCents || 0) / 100).toFixed(2).replace('.', ','));
                            setPaymentDiscountPercent(item.paymentDiscountPercent || 0);
                            setTrackStock(item.trackStock);
                            setStockQty(item.stockQty);
                            setMinStockQty(item.minStockQty);
                            setDescription(item.description || '');
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-secondary-theme hover:text-cyan-400 mr-1"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void db.catalogItems.delete(item.id)}
                          className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                          title="Excluir"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Editar Item do Catálogo' : 'Novo Item no Catálogo'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Nome do Produto ou Serviço *</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Consultoria Mensal, Licença Software, Kit Equipamento"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CatalogItemType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="contract">Serviço Recorrente</option>
                <option value="service">Serviço Pontual</option>
                <option value="product">Produto</option>
              </select>
            </div>

            {type === 'contract' && (
              <div>
                <label className="block text-secondary-theme mb-1">Frequência</label>
                <select
                  value={recurringFrequency}
                  onChange={(e) =>
                    setRecurringFrequency(e.target.value as CatalogRecurringFrequency)
                  }
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  {(Object.keys(FREQUENCY_LABELS) as CatalogRecurringFrequency[]).map((f) => (
                    <option key={f} value={f}>
                      {FREQUENCY_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {type === 'product' && (
              <div>
                <label className="block text-secondary-theme mb-1">Quantidade (Estoque)</label>
                <input
                  type="number"
                  min={0}
                  value={stockQty}
                  onChange={(e) => setStockQty(Number(e.target.value) || 0)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            )}

            <div>
              <label className="block text-secondary-theme mb-1">Código / SKU (opcional)</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Custo Direto (R$)</label>
              <input
                type="text"
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Preço de Venda (R$)</label>
              <input
                required
                type="text"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="1500,00"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Lucro</label>
              <div
                className={`surface-elevated rounded-xl px-3 py-2 font-bold ${
                  previewProfitCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatBRL(previewProfitCents)} ({formatPercent(previewMargin, 1)})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Fornecedor</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Selecionar fornecedor...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">
                Link do Produto ou Serviço
              </label>
              <input
                type="url"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://..."
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="surface-elevated rounded-xl p-3 space-y-3">
            <h4 className="font-semibold text-primary-theme">
              Condições Padrão de Compra (preenche pedidos automaticamente)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Prazo de Entrega (dias)</label>
                <input
                  type="number"
                  min={0}
                  value={deliveryDays}
                  onChange={(e) => setDeliveryDays(Number(e.target.value) || 0)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Valor de Frete (R$)</label>
                <input
                  type="text"
                  value={freightInput}
                  onChange={(e) => setFreightInput(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Tipo de Pagamento</label>
                <select
                  value={paymentOption}
                  onChange={(e) =>
                    setPaymentOption(
                      e.target.value as 'cash' | '1x' | '2x' | '3x' | '4x' | '5x' | '6x'
                    )
                  }
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="cash">À vista</option>
                  <option value="1x">1x</option>
                  <option value="2x">2x</option>
                  <option value="3x">3x</option>
                  <option value="4x">4x</option>
                  <option value="5x">5x</option>
                  <option value="6x">6x</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">Tipo de Desconto</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'value' | 'percent')}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="value">Valor Fixo (R$)</option>
                  <option value="percent">Percentual (%)</option>
                </select>
              </div>

              {discountType === 'value' ? (
                <div>
                  <label className="block text-secondary-theme mb-1">Valor do Desconto (R$)</label>
                  <input
                    type="text"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-secondary-theme mb-1">% de Desconto</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={paymentDiscountPercent}
                    onChange={(e) => setPaymentDiscountPercent(Number(e.target.value) || 0)}
                    className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
              )}
            </div>
          </div>

          {type === 'product' && (
            <div className="surface-elevated rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-primary-theme font-medium">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                />
                Controlar estoque mínimo (baixa automática ao ganhar venda)
              </label>
              {trackStock && (
                <div className="flex items-center gap-2">
                  <label className="text-secondary-theme">Estoque Mínimo:</label>
                  <input
                    type="number"
                    min={0}
                    value={minStockQty}
                    onChange={(e) => setMinStockQty(Number(e.target.value) || 0)}
                    className="w-24 surface-card rounded-xl px-3 py-1.5 text-primary-theme"
                  />
                </div>
              )}
            </div>
          )}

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
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
