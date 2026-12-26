import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  LineChart as LineChartIcon,
  Plus,
  Star,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  computeProductPriceAndConsumption,
  computeSupplierScorecards
} from '../lib/purchasingPlus';
import { addDaysISO, formatBRL, formatDateBR, todayISO } from '../lib/format';
import type { PurchaseRequisition } from '../types/finance';

export function PurchasingIntelPage() {
  const { user } = useAuth();
  const {
    catalogItems,
    purchaseOrders,
    purchaseRequisitions,
    deals,
    partners,
    financeSettings
  } = useFinanceData();
  const today = todayISO();

  const savedThreshold = financeSettings?.stockCoverageAlertDays ?? 15;
  const [thresholdInput, setThresholdInput] = useState(savedThreshold);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setThresholdInput(savedThreshold);
  }, [savedThreshold]);

  const productIntel = useMemo(
    () =>
      computeProductPriceAndConsumption(
        catalogItems,
        purchaseOrders,
        deals,
        partners,
        today,
        savedThreshold
      ),
    [catalogItems, purchaseOrders, deals, partners, today, savedThreshold]
  );

  const runningOutAlerts = useMemo(
    () => productIntel.filter((p) => p.isRunningOutAlert),
    [productIntel]
  );

  const selectedProduct = useMemo(() => {
    if (selectedProductId) {
      const found = productIntel.find((p) => p.catalogItemId === selectedProductId);
      if (found) return found;
    }
    return productIntel.find((p) => p.priceHistory.length > 0) || productIntel[0] || null;
  }, [productIntel, selectedProductId]);

  const scorecards = useMemo(
    () => computeSupplierScorecards(purchaseOrders, partners),
    [purchaseOrders, partners]
  );

  const handleSaveThreshold = async () => {
    const clean = Math.max(1, Math.min(365, Math.round(thresholdInput || 15)));
    const now = new Date().toISOString();
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? 6,
      monthlySalesTargetCents: financeSettings?.monthlySalesTargetCents,
      purchaseApprovalLimitCents: financeSettings?.purchaseApprovalLimitCents,
      slaPolicy: financeSettings?.slaPolicy,
      stockCoverageAlertDays: clean,
      updatedAt: now
    });
    setFeedback(`Alerta de cobertura atualizado para ${clean} dia(s).`);
  };

  const handleCreateAlertRequisition = async (
    catalogItemId: string,
    name: string,
    suggestedQty: number
  ) => {
    const now = new Date().toISOString();
    const code = `REQ-${String(purchaseRequisitions.length + 1).padStart(3, '0')}`;
    const req: PurchaseRequisition = {
      id: crypto.randomUUID(),
      code,
      title: `Reposição urgente: ${name}`,
      catalogItemId,
      quantity: Math.max(1, suggestedQty),
      urgency: 'high',
      costCenterId: 'cc-operacoes',
      requester: user?.name || 'Alerta de Cobertura',
      neededByDate: addDaysISO(today, 3),
      justification: `Cobertura de estoque abaixo de ${savedThreshold} dias.`,
      status: 'pending',
      createdAt: now,
      updatedAt: now
    };
    await db.purchaseRequisitions.put(req);
    setFeedback(`Requisição ${code} criada para ${name} (${req.quantity} un.).`);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      {/* 1. Alertas Configuráveis de Estoque & Consumo */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-semibold text-primary-theme">
                Alertas de Cobertura &amp; Ruptura Iminente
              </h2>
              <p className="text-base text-secondary-theme">
                Monitora itens com alta taxa de consumo cujo estoque atual dura menos que o limite configurado.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-base text-secondary-theme" htmlFor="coverage-threshold">
              Alertar quando cobertura &le;
            </label>
            <input
              id="coverage-threshold"
              type="number"
              min={1}
              max={365}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(Number(e.target.value) || 15)}
              className="w-20 surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme text-center"
            />
            <span className="text-base text-secondary-theme">dias</span>
            <button
              type="button"
              onClick={() => void handleSaveThreshold()}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
            >
              Salvar
            </button>
          </div>
        </div>

        {runningOutAlerts.length === 0 ? (
          <div className="surface-elevated rounded-xl p-4 text-base text-secondary-theme">
            Nenhum produto ativo está com cobertura abaixo de <strong>{savedThreshold} dias</strong> no momento.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {runningOutAlerts.map((item) => (
              <div
                key={item.catalogItemId}
                className="surface-elevated rounded-xl p-4 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-semibold text-primary-theme text-base">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    {item.name}
                  </div>
                  <div className="text-base text-secondary-theme">
                    Estoque: <strong className="text-rose-400">{item.stockQty} {item.unit}</strong> •
                    Consumo: <strong>{item.dailyConsumptionRate.toFixed(2)}/dia</strong> •
                    Dura: <strong className="text-amber-400">{item.daysOfStockLeft} dias</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCreateAlertRequisition(
                      item.catalogItemId,
                      item.name,
                      item.suggestedReorderQty
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-base"
                >
                  <Plus className="w-4 h-4" />
                  Requisitar ({item.suggestedReorderQty} {item.unit})
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Histórico de Preços por Produto & Consumo */}
      <div className="surface-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LineChartIcon className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-lg font-semibold text-primary-theme">
                Histórico de Preços &amp; Consumo por Produto
              </h2>
              <p className="text-base text-secondary-theme">
                Evolução de custo unitário pago em pedidos e ritmo de consumo nos últimos 90 dias.
              </p>
            </div>
          </div>

          {productIntel.length > 0 && (
            <select
              value={selectedProduct?.catalogItemId || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="surface-elevated rounded-xl px-3.5 py-2 text-base text-primary-theme"
            >
              {productIntel.map((p) => (
                <option key={p.catalogItemId} value={p.catalogItemId}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {selectedProduct && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 surface-elevated rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="font-semibold text-primary-theme text-base">
                  Evolução de Preço: {selectedProduct.name}
                </span>
                {selectedProduct.priceVariationPct !== null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-base font-semibold ${
                      selectedProduct.priceVariationPct > 0
                        ? 'bg-rose-500/20 text-rose-400'
                        : selectedProduct.priceVariationPct < 0
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-500/20 text-slate-300'
                    }`}
                  >
                    {selectedProduct.priceVariationPct > 0 ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : (
                      <TrendingDown className="w-4 h-4" />
                    )}
                    {selectedProduct.priceVariationPct > 0 ? '+' : ''}
                    {selectedProduct.priceVariationPct}% vs. compra anterior
                  </span>
                )}
              </div>

              {selectedProduct.priceHistory.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-base text-secondary-theme">
                  Nenhum pedido de compra registrado para este produto ainda.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={selectedProduct.priceHistory.map((pt) => ({
                        dateLabel: formatDateBR(pt.date),
                        unitCostBRL: pt.unitCostCents / 100,
                        poCode: pt.poCode
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="dateLabel" stroke="#94a3b8" tick={{ fontSize: 16 }} />
                      <YAxis
                        stroke="#94a3b8"
                        tick={{ fontSize: 16 }}
                        tickFormatter={(v) => `R$ ${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                          fontSize: '16px'
                        }}
                        formatter={(value: number) => [formatBRL(Math.round(value * 100)), 'Custo Unit.']}
                      />
                      <Line
                        type="monotone"
                        dataKey="unitCostBRL"
                        stroke="#22d3ee"
                        strokeWidth={3}
                        dot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="surface-elevated rounded-xl p-4 space-y-3 text-base">
              <div className="font-semibold text-primary-theme">Resumo do Produto</div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Último custo</span>
                <strong className="text-primary-theme">
                  {selectedProduct.lastUnitCostCents !== null
                    ? formatBRL(selectedProduct.lastUnitCostCents)
                    : '—'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Menor / Maior</span>
                <strong className="text-primary-theme">
                  {selectedProduct.minUnitCostCents !== null &&
                  selectedProduct.maxUnitCostCents !== null
                    ? `${formatBRL(selectedProduct.minUnitCostCents)} / ${formatBRL(
                        selectedProduct.maxUnitCostCents
                      )}`
                    : '—'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Vendido (90d)</span>
                <strong className="text-primary-theme">
                  {selectedProduct.soldLast90Days} {selectedProduct.unit}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Comprado (90d)</span>
                <strong className="text-primary-theme">
                  {selectedProduct.purchasedLast90Days} {selectedProduct.unit}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Consumo diário</span>
                <strong className="text-cyan-400">
                  {selectedProduct.dailyConsumptionRate.toFixed(2)} {selectedProduct.unit}/dia
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Cobertura estimada</span>
                <strong
                  className={
                    selectedProduct.isRunningOutAlert ? 'text-rose-400' : 'text-emerald-400'
                  }
                >
                  {selectedProduct.daysOfStockLeft !== null
                    ? `${selectedProduct.daysOfStockLeft} dias`
                    : 'Sem consumo'}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Tabela consolidada de produtos */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Produto</th>
                <th className="px-4 py-3 font-semibold">Estoque</th>
                <th className="px-4 py-3 font-semibold">Consumo (90d)</th>
                <th className="px-4 py-3 font-semibold">Cobertura</th>
                <th className="px-4 py-3 font-semibold">Último Custo</th>
                <th className="px-4 py-3 font-semibold">Variação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {productIntel.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-secondary-theme">
                    Nenhum produto ativo cadastrado no Catálogo.
                  </td>
                </tr>
              ) : (
                productIntel.map((p) => (
                  <tr
                    key={p.catalogItemId}
                    onClick={() => setSelectedProductId(p.catalogItemId)}
                    className={`cursor-pointer hover:bg-slate-800/30 ${
                      selectedProduct?.catalogItemId === p.catalogItemId ? 'bg-slate-800/20' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-primary-theme">{p.name}</td>
                    <td className="px-4 py-3 text-primary-theme">
                      {p.stockQty} {p.unit}
                    </td>
                    <td className="px-4 py-3 text-secondary-theme">
                      {p.consumptionSource === 'sales'
                        ? `${p.soldLast90Days} (vendas)`
                        : p.consumptionSource === 'purchases'
                          ? `${p.purchasedLast90Days} (compras)`
                          : '0'}
                    </td>
                    <td className="px-4 py-3">
                      {p.daysOfStockLeft !== null ? (
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            p.isRunningOutAlert
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {p.daysOfStockLeft} dias
                        </span>
                      ) : (
                        <span className="text-secondary-theme">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-primary-theme">
                      {p.lastUnitCostCents !== null ? formatBRL(p.lastUnitCostCents) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {p.priceVariationPct !== null ? (
                        <span
                          className={
                            p.priceVariationPct > 0
                              ? 'text-rose-400 font-semibold'
                              : p.priceVariationPct < 0
                                ? 'text-emerald-400 font-semibold'
                                : 'text-secondary-theme'
                          }
                        >
                          {p.priceVariationPct > 0 ? '+' : ''}
                          {p.priceVariationPct}%
                        </span>
                      ) : (
                        <span className="text-secondary-theme">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Scorecard de Fornecedores */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Award className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-lg font-semibold text-primary-theme">
              Scorecard de Fornecedores (0–100)
            </h2>
            <p className="text-base text-secondary-theme">
              Ranking automático combinando Pontualidade (OTIF 40%), Qualidade no Recebimento (40%) e Saving em Cotações (20%).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Fornecedor</th>
                <th className="px-4 py-3 font-semibold">Score</th>
                <th className="px-4 py-3 font-semibold">Pedidos (Rec.)</th>
                <th className="px-4 py-3 font-semibold">OTIF</th>
                <th className="px-4 py-3 font-semibold">Qualidade</th>
                <th className="px-4 py-3 font-semibold">Saving</th>
                <th className="px-4 py-3 font-semibold">Total Comprado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {scorecards.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-secondary-theme">
                    Nenhum pedido vinculado a fornecedor ainda.
                  </td>
                </tr>
              ) : (
                scorecards.map((sc) => (
                  <tr key={sc.supplierId} className="hover:bg-slate-800/20">
                    <td className="px-4 py-3 font-semibold text-primary-theme">
                      {sc.supplierName}
                      {sc.partialReceiptCount > 0 && (
                        <span className="ml-2 text-amber-400 font-normal">
                          ({sc.partialReceiptCount} parcial/diverg.)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold ${
                          sc.overallScore >= 85
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : sc.overallScore >= 65
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {sc.overallScore}/100
                      </span>
                    </td>
                    <td className="px-4 py-3 text-secondary-theme">
                      {sc.totalOrders} ({sc.receivedOrders})
                    </td>
                    <td className="px-4 py-3 text-primary-theme">
                      {sc.otifRate !== null ? `${sc.otifRate}%` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {sc.avgQualityRating !== null ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                          <Star className="w-4 h-4 fill-amber-400" />
                          {sc.avgQualityRating.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-secondary-theme">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-emerald-400 font-semibold">
                      {formatBRL(sc.savingCents)} ({sc.savingRate}%)
                    </td>
                    <td className="px-4 py-3 font-semibold text-primary-theme">
                      {formatBRL(sc.totalSpentCents)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
