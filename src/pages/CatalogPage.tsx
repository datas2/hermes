import React, { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { formatBRL, parseBRLInput } from '../lib/format';
import { Modal } from '../components/Modal';
import type { CatalogItemType } from '../types/finance';

export function CatalogPage() {
  const { catalogItems } = useFinanceData();
  const [typeFilter, setTypeFilter] = useState<'all' | CatalogItemType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form
  const [name, setName] = useState('');
  const [type, setType] = useState<CatalogItemType>('service');
  const [sku, setSku] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [costInput, setCostInput] = useState('0,00');
  const [trackStock, setTrackStock] = useState(false);
  const [stockQty, setStockQty] = useState(0);
  const [minStockQty, setMinStockQty] = useState(5);
  const [description, setDescription] = useState('');

  const filtered = useMemo(
    () => catalogItems.filter((i) => typeFilter === 'all' || i.type === typeFilter),
    [catalogItems, typeFilter]
  );

  const lowStockItems = useMemo(
    () => catalogItems.filter((i) => i.type === 'product' && i.trackStock && i.stockQty <= i.minStockQty),
    [catalogItems]
  );

  const openNew = () => {
    setEditingId(null);
    setName('');
    setType('service');
    setSku('');
    setPriceInput('');
    setCostInput('0,00');
    setTrackStock(false);
    setStockQty(0);
    setMinStockQty(5);
    setDescription('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const payload = {
      name: name.trim(),
      type,
      sku: sku.trim() || undefined,
      priceCents: parseBRLInput(priceInput),
      costCents: parseBRLInput(costInput),
      trackStock: type === 'product' ? trackStock : false,
      stockQty: type === 'product' && trackStock ? stockQty : 0,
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
    t === 'service' ? 'Serviço Pontual' : t === 'contract' ? 'Contrato Recorrente' : 'Produto';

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
          {(['all', 'service', 'contract', 'product'] as const).map((t) => (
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
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4 text-right">Preço</th>
                <th className="py-3 px-4 text-right">Custo</th>
                <th className="py-3 px-4">Estoque</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-secondary-theme">
                    <Boxes className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
                    Nenhum item cadastrado no catálogo.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const low = item.type === 'product' && item.trackStock && item.stockQty <= item.minStockQty;
                  return (
                    <tr key={item.id} className="hover:bg-slate-800/20">
                      <td className="py-3 px-4">
                        <p className="font-medium text-primary-theme flex items-center gap-2">
                          <Package className="w-4 h-4 text-cyan-400 shrink-0" />
                          {item.name}
                        </p>
                        {item.sku && <p className="text-muted-theme font-mono">SKU: {item.sku}</p>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-0.5 rounded-full surface-elevated text-secondary-theme">
                          {typeLabel(item.type)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-400">
                        {formatBRL(item.priceCents)}
                        {item.type === 'contract' ? '/mês' : ''}
                      </td>
                      <td className="py-3 px-4 text-right text-secondary-theme">
                        {formatBRL(item.costCents)}
                      </td>
                      <td className="py-3 px-4">
                        {item.type === 'product' && item.trackStock ? (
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
                            setSku(item.sku || '');
                            setPriceInput((item.priceCents / 100).toFixed(2).replace('.', ','));
                            setCostInput((item.costCents / 100).toFixed(2).replace('.', ','));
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
            <label className="block text-secondary-theme mb-1">Nome do Produto / Serviço</label>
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
                <option value="service">Serviço Pontual</option>
                <option value="contract">Contrato Recorrente (Mensal)</option>
                <option value="product">Produto</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Código / SKU (opcional)</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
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
              <label className="block text-secondary-theme mb-1">Custo Direto (R$)</label>
              <input
                type="text"
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          {type === 'product' && (
            <div className="surface-elevated rounded-xl p-4 space-y-3">
              <label className="flex items-center gap-2 text-primary-theme font-medium">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                />
                Controlar estoque (baixa automática ao ganhar venda)
              </label>

              {trackStock && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-secondary-theme mb-1">Saldo Atual</label>
                    <input
                      type="number"
                      min={0}
                      value={stockQty}
                      onChange={(e) => setStockQty(Number(e.target.value) || 0)}
                      className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                  <div>
                    <label className="block text-secondary-theme mb-1">Estoque Mínimo</label>
                    <input
                      type="number"
                      min={0}
                      value={minStockQty}
                      onChange={(e) => setMinStockQty(Number(e.target.value) || 0)}
                      className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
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
