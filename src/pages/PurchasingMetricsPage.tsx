import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Boxes,
  Clock,
  DollarSign,
  PackageX,
  Percent,
  ShieldAlert,
  ShoppingCart,
  Star,
  Store,
  TrendingDown,
  TrendingUp,
  Truck,
  XCircle
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useFinanceData } from '../db/hooks';
import { computePurchasingMetrics } from '../lib/purchasing';
import {
  computePurchasingAnalytics,
  type PurchasingWindowMonths
} from '../lib/purchasingAnalytics';
import {
  computeCatalogHealthMetrics,
  computePurchasingWorkflowMetrics
} from '../lib/purchasingCatalogAnalytics';
import { formatBRL, formatDateBR, formatMonthBR, formatPercent, todayISO } from '../lib/format';

const WINDOWS: { value: PurchasingWindowMonths; label: string }[] = [
  { value: 1, label: '1 mês' },
  { value: 3, label: '3 meses' },
  { value: 6, label: '6 meses' },
  { value: 12, label: '12 meses' },
  { value: 24, label: '24 meses' }
];

export function PurchasingMetricsPage() {
  const {
    purchaseOrders,
    purchaseRequisitions,
    catalogItems,
    deals,
    partners,
    costCenters
  } = useFinanceData();
  const today = todayISO();
  const [subTab, setSubTab] = useState<'workflow' | 'catalog'>('workflow');
  const [windowMonths, setWindowMonths] = useState<PurchasingWindowMonths>(3);

  const analytics = useMemo(
    () =>
      computePurchasingAnalytics({
        purchaseOrders,
        purchaseRequisitions,
        catalogItems,
        deals,
        partners,
        costCenters,
        referenceDate: today,
        windowMonths
      }),
    [purchaseOrders, purchaseRequisitions, catalogItems, deals, partners, costCenters, today, windowMonths]
  );

  const legacyMetrics = useMemo(
    () => computePurchasingMetrics(purchaseOrders, catalogItems, partners),
    [purchaseOrders, catalogItems, partners]
  );

  const workflowMetrics = useMemo(
    () => computePurchasingWorkflowMetrics(purchaseOrders),
    [purchaseOrders]
  );

  const catalogHealth = useMemo(
    () => computeCatalogHealthMetrics(catalogItems, purchaseOrders, partners),
    [catalogItems, purchaseOrders, partners]
  );

  return (
    <div className="space-y-6">
      {/* Sub-abas: Compras & Fluxo vs Catálogo & Margem */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('workflow')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'workflow'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          Compras &amp; Fluxo
        </button>
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'catalog'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <Boxes className="w-4 h-4" />
          Catálogo &amp; Margem
        </button>
      </div>

      {subTab === 'workflow' && (
        <>
      {/* Seletor de Janela Temporal */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-primary-theme">
            Inteligência de Compras &amp; Suprimentos
          </h2>
          <p className="text-base text-secondary-theme">
            Comparando os últimos <strong>{windowMonths} mês(es)</strong> com o período anterior equivalente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {WINDOWS.map((w) => (
            <button
              key={w.value}
              type="button"
              onClick={() => setWindowMonths(w.value)}
              className={`px-3.5 py-2 rounded-xl text-base font-semibold transition ${
                windowMonths === w.value
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme hover:text-primary-theme'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs Executivos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Total Comprado</span>
            <DollarSign className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {formatBRL(analytics.totalPurchasedCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {analytics.purchasedDeltaPct !== null ? (
              <span
                className={
                  analytics.purchasedDeltaPct > 0 ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'
                }
              >
                {analytics.purchasedDeltaPct > 0 ? '+' : ''}
                {analytics.purchasedDeltaPct}% vs. anterior
              </span>
            ) : (
              `${analytics.ordersCount} pedido(s) no período`
            )}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Saving Total</span>
            <TrendingDown className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-1.5">
            {formatBRL(analytics.totalSavingCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Economia: {analytics.savingRatePct}% em cotações
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Peso do Frete</span>
            <Truck className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.freightSharePct}%
          </p>
          <p className="text-base text-muted-theme mt-1">
            {formatBRL(analytics.totalFreightCents)} em fretes
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Compras / Receita</span>
            <Percent className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.purchasesToRevenuePct !== null
              ? `${analytics.purchasesToRevenuePct}%`
              : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Receita vendas: {formatBRL(analytics.totalWonRevenueCents)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>OTIF &amp; Lead Time</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-1.5">
            {analytics.otifRatePct !== null ? `${analytics.otifRatePct}%` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {analytics.avgLeadTimeDays !== null ? `${analytics.avgLeadTimeDays}d médios` : 'Sem entregas'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Requisições</span>
            <PackageX className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.requisitionsSummary.total}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {analytics.requisitionsSummary.pending} pend. • {analytics.requisitionsSummary.rejectionRatePct}% rej.
          </p>
        </div>
      </div>

      {/* Radar de Tendências e Riscos */}
      {analytics.riskAlerts.length > 0 && (
        <div className="surface-card rounded-2xl p-5 space-y-3 border-amber-500/30">
          <div className="flex items-center gap-2 text-lg font-semibold text-amber-400">
            <ShieldAlert className="w-5 h-5" />
            Radar de Tendências &amp; Riscos de Suprimentos
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analytics.riskAlerts.map((al) => (
              <div
                key={al.id}
                className={`surface-elevated rounded-xl p-3.5 border ${
                  al.severity === 'high'
                    ? 'border-rose-500/40'
                    : al.severity === 'medium'
                      ? 'border-amber-500/40'
                      : 'border-cyan-500/30'
                }`}
              >
                <div className="font-semibold text-primary-theme text-base">{al.title}</div>
                <div className="text-secondary-theme text-base mt-0.5">{al.description}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gráfico Evolução 24 Meses */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-lg font-semibold text-primary-theme">
              Tendência dos Últimos 24 Meses (Compras vs. Vendas Ganhas)
            </h3>
            <p className="text-base text-secondary-theme">
              Compare se os gastos com compras estão crescendo em proporção saudável frente ao faturamento.
            </p>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={analytics.monthlySeries.map((pt) => ({
                label: formatMonthBR(pt.month),
                comprasBRL: pt.purchasedCents / 100,
                vendasBRL: pt.salesRevenueCents / 100
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="label" stroke="#94a3b8" tick={{ fontSize: 16 }} />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 16 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: '16px'
                }}
                formatter={(value: number, name: string) => [
                  formatBRL(Math.round(value * 100)),
                  name === 'comprasBRL' ? 'Compras' : 'Vendas Ganhas'
                ]}
              />
              <Bar dataKey="comprasBRL" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              <Line
                type="monotone"
                dataKey="vendasBRL"
                stroke="#10b981"
                strokeWidth={3}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Lucro ou Prejuízo por Item (ROI de Compras) */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-primary-theme">
            Lucro ou Prejuízo por Compra / Item (ROI no Período)
          </h3>
          <p className="text-base text-secondary-theme">
            Cruza o custo real pago (com rateio de frete) com as vendas ganhas. Itens sem venda direta aparecem como uso interno ou sem giro.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Comprado</th>
                <th className="px-4 py-3 font-semibold">Custo Méd. c/ Frete</th>
                <th className="px-4 py-3 font-semibold">Vendido</th>
                <th className="px-4 py-3 font-semibold">Lucro / Prejuízo</th>
                <th className="px-4 py-3 font-semibold">Margem / ROI</th>
                <th className="px-4 py-3 font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {analytics.itemProfitability.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-secondary-theme">
                    Sem movimentações de compra ou venda no período selecionado.
                  </td>
                </tr>
              ) : (
                analytics.itemProfitability.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-800/20">
                    <td className="px-4 py-3 font-semibold text-primary-theme">{row.name}</td>
                    <td className="px-4 py-3 text-secondary-theme">
                      {row.purchasedQty} un. ({formatBRL(row.purchasedCostWithFreightCents)})
                    </td>
                    <td className="px-4 py-3 text-primary-theme">
                      {formatBRL(row.avgUnitCostCents)}
                    </td>
                    <td className="px-4 py-3 text-secondary-theme">
                      {row.soldQty > 0
                        ? `${row.soldQty} un. (${formatBRL(row.soldRevenueCents)})`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {row.grossProfitCents !== null ? (
                        <span
                          className={
                            row.grossProfitCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          {formatBRL(row.grossProfitCents)}
                        </span>
                      ) : (
                        <span className="text-secondary-theme">
                          {row.revenueImpactPct > 0 ? `${row.revenueImpactPct}% da receita` : 'Uso interno'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-primary-theme">
                      {row.grossMarginPct !== null ? (
                        <span>
                          {row.grossMarginPct}%{row.roiPct !== null ? ` (ROI ${row.roiPct}%)` : ''}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          row.classification === 'profitable'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : row.classification === 'loss'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {row.classification === 'profitable'
                          ? 'Lucrativo'
                          : row.classification === 'loss'
                            ? 'Prejuízo'
                            : 'Interno / Sem venda'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Curva ABC de Itens & Centros de Custo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme">
            Curva ABC de Itens (Onde Estamos Gastando Mais)
          </h3>
          {analytics.itemSpendAbc.length === 0 ? (
            <p className="text-base text-muted-theme py-4">Nenhum item comprado no período.</p>
          ) : (
            <div className="space-y-3">
              {analytics.itemSpendAbc.slice(0, 8).map((item) => (
                <div key={item.key} className="space-y-1 text-base">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-primary-theme font-medium truncate">
                      <span
                        className={`inline-block px-2 py-0.5 mr-2 rounded font-bold ${
                          item.abcClass === 'A'
                            ? 'bg-rose-500/20 text-rose-400'
                            : item.abcClass === 'B'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {item.abcClass}
                      </span>
                      {item.name} ({item.purchasedQty} un.)
                    </span>
                    <span className="text-cyan-400 font-semibold whitespace-nowrap">
                      {formatBRL(item.totalCostCents)} ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-500"
                      style={{ width: `${Math.min(100, Math.round(item.sharePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme">
            Gasto por Centro de Custo &amp; Inflação de Compra
          </h3>
          <div className="space-y-3">
            {analytics.costCenterSpend.length === 0 ? (
              <p className="text-base text-muted-theme">Sem gastos por centro de custo no período.</p>
            ) : (
              analytics.costCenterSpend.map((cc) => (
                <div
                  key={cc.costCenterId}
                  className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                >
                  <span className="font-medium text-primary-theme">
                    {cc.name} ({cc.ordersCount} ped.)
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {formatBRL(cc.totalCents)} ({cc.sharePct}%)
                  </span>
                </div>
              ))
            )}
          </div>

          {analytics.inflationItems.length > 0 && (
            <div className="pt-3 border-t border-theme space-y-2">
              <div className="flex items-center gap-2 font-semibold text-primary-theme text-base">
                <TrendingUp className="w-4 h-4 text-rose-400" />
                Variação de Preço no Período
              </div>
              {analytics.inflationItems.slice(0, 5).map((inf) => (
                <div
                  key={inf.key}
                  className="flex items-center justify-between text-base surface-elevated rounded-xl px-3.5 py-2"
                >
                  <span className="text-primary-theme truncate">{inf.name}</span>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      inf.changePct > 0 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {formatBRL(inf.firstUnitCostCents)} &rarr; {formatBRL(inf.latestUnitCostCents)} (
                    {inf.changePct > 0 ? '+' : ''}
                    {inf.changePct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Curva ABC Fornecedores & Estoque Parado / Ruptura */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme">
            Curva ABC de Fornecedores (Histórico Recebido)
          </h3>
          {legacyMetrics.supplierRanking.length === 0 ? (
            <p className="text-base text-muted-theme py-4">Nenhum pedido recebido ainda.</p>
          ) : (
            <div className="space-y-3">
              {legacyMetrics.supplierRanking.map((s) => (
                <div key={s.supplierId} className="space-y-1 text-base">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-primary-theme font-medium truncate">
                      {s.supplierName} ({s.ordersCount}x)
                    </span>
                    <span className="text-cyan-400 font-semibold whitespace-nowrap">
                      {formatBRL(s.totalCents)} ({formatPercent(s.share, 1)})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-500"
                      style={{ width: `${Math.round(s.share * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Capital Parado (Sem Giro 60d) &amp; Ruptura
          </h3>
          {analytics.stagnantStockItems.length === 0 ? (
            <p className="text-base text-emerald-400">
              Nenhum produto com estoque parado sem vendas nos últimos 60 dias.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-base text-secondary-theme">
                Capital imobilizado sem giro:{' '}
                <strong className="text-amber-400">
                  {formatBRL(analytics.totalStagnantValueCents)}
                </strong>
              </p>
              {analytics.stagnantStockItems.slice(0, 6).map((st) => (
                <div
                  key={st.catalogItemId}
                  className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                >
                  <span className="font-medium text-primary-theme">
                    {st.name} ({st.stockQty} un.)
                  </span>
                  <span className="text-amber-400 font-semibold">
                    {formatBRL(st.immobilizedValueCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Novas Métricas do Fluxo de Compras (3 Links, Canais, INT/INS/EME, Divergências, Ciclo & Cancelamentos) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Economia por 3 Links</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {formatBRL(workflowMetrics.totalBenchmarkSavedCents)}
          </div>
          <div className="text-base text-secondary-theme">
            {workflowMetrics.ordersWithBenchmarkCount} pedido(s) com benchmark
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Compras Emergenciais (EME)</div>
          <div
            className={`text-2xl font-bold mt-1 ${
              workflowMetrics.emergencyRatePct > 20 ? 'text-rose-400' : 'text-primary-theme'
            }`}
          >
            {workflowMetrics.emergencyRatePct.toFixed(1).replace('.', ',')}%
          </div>
          <div className="text-base text-secondary-theme">
            {workflowMetrics.emergencyCount} pedido(s) EME
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Divergências &amp; Valor Abatido</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {workflowMetrics.divergenceRatePct.toFixed(1).replace('.', ',')}%
          </div>
          <div className="text-base text-secondary-theme">
            Abatido: {formatBRL(workflowMetrics.totalAbatedCents)} · Nota:{' '}
            {workflowMetrics.avgQualityRating ? `${workflowMetrics.avgQualityRating}★` : '—'}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Ciclo Médio &amp; Cancelamentos</div>
          <div className="text-2xl font-bold text-cyan-400 mt-1">
            {workflowMetrics.avgTotalCycleDays !== null
              ? `${workflowMetrics.avgTotalCycleDays}d`
              : '—'}
          </div>
          <div className="text-base text-secondary-theme">
            Cancelados: {workflowMetrics.cancelledCount} (
            {workflowMetrics.cancellationRatePct.toFixed(1).replace('.', ',')}%)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <Store className="w-4 h-4 text-cyan-400" />
            Compras por Canal / Loja &amp; Entrega ML
          </h3>
          {workflowMetrics.storeBreakdown.length === 0 ? (
            <p className="text-base text-secondary-theme">Sem itens comprados ainda.</p>
          ) : (
            <div className="space-y-2.5">
              {workflowMetrics.storeBreakdown.slice(0, 6).map((st) => (
                <div key={st.storeName} className="surface-elevated rounded-xl px-4 py-2.5 text-base">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-primary-theme">
                      {st.storeName} ({st.itemsCount} item/ns)
                    </span>
                    <span className="text-emerald-400 font-semibold">
                      {formatBRL(st.totalCents)} ({st.sharePct.toFixed(1).replace('.', ',')}%)
                    </span>
                  </div>
                  {st.avgRating !== null && (
                    <div className="text-amber-400 flex items-center gap-1 mt-0.5">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>Avaliação média: {st.avgRating}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {workflowMetrics.mlDeliveryBreakdown.length > 0 && (
            <div className="pt-2 border-t border-theme flex flex-wrap gap-2">
              {workflowMetrics.mlDeliveryBreakdown.map((ml) => (
                <span
                  key={ml.deliveryType}
                  className="px-3 py-1 rounded-lg surface-elevated text-cyan-300 font-semibold"
                >
                  {ml.label}: {ml.count} ({formatBRL(ml.totalCents)})
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-400" />
            Perfil INT / INS / EME &amp; Cancelamentos
          </h3>
          <div className="space-y-2">
            {workflowMetrics.prefixBreakdown.map((p) => (
              <div
                key={p.prefix}
                className="surface-elevated rounded-xl px-4 py-2.5 flex justify-between gap-2 text-base"
              >
                <span className="font-medium text-primary-theme">
                  {p.label} ({p.count})
                </span>
                <span className="text-cyan-400 font-semibold">
                  {formatBRL(p.totalCents)} ({p.sharePct.toFixed(1).replace('.', ',')}%)
                </span>
              </div>
            ))}
          </div>

          {workflowMetrics.recentCancellations.length > 0 && (
            <div className="pt-2 border-t border-theme space-y-1.5">
              <div className="font-semibold text-rose-400">Últimos Cancelamentos:</div>
              {workflowMetrics.recentCancellations.map((c) => (
                <div key={c.code} className="surface-elevated rounded-lg px-3 py-2 text-base">
                  <strong>{c.code}</strong> ({c.cancelledBy} · {formatDateBR(c.cancelledAt)}):{' '}
                  <span className="text-secondary-theme">{c.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {subTab === 'catalog' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">Itens no Catálogo</div>
              <div className="text-2xl font-bold text-primary-theme mt-1">
                {catalogHealth.totalItems}
              </div>
              <div className="text-base text-secondary-theme">
                {catalogHealth.profitableCount} lucrativo(s) · {catalogHealth.lowMarginCount} margem
                baixa · {catalogHealth.lossCount} prejuízo
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">Potencial Recorrente (Mensal)</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {formatBRL(catalogHealth.recurringPotentialMonthlyCents)}
              </div>
              <div className="text-base text-secondary-theme">
                Serviços recorrentes normalizados/mês
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">Sem Fornecedor Vinculado</div>
              <div className="text-2xl font-bold text-amber-400 mt-1">
                {catalogHealth.itemsWithoutSupplierCount}
              </div>
              <div className="text-base text-secondary-theme">
                {catalogHealth.itemsWithoutUrlCount} sem link de produto
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="text-base text-secondary-theme">Desvios Catálogo vs. Compra</div>
              <div className="text-2xl font-bold text-cyan-400 mt-1">
                {catalogHealth.catalogDeviations.filter((d) => d.costDeltaPct > 5).length}
              </div>
              <div className="text-base text-secondary-theme">
                Item(ns) com custo real &gt; 5% acima do catálogo
              </div>
            </div>
          </div>

          {/* Desvio Catálogo vs Compra Real */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Desvio: Padrão do Catálogo vs. Compra Realizada
            </h3>
            {catalogHealth.catalogDeviations.length === 0 ? (
              <p className="text-base text-secondary-theme">
                Ainda não há compras vinculadas a itens do catálogo para comparar desvios.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                    <tr className="border-b border-theme text-secondary-theme">
                      <th className="py-2.5 pr-4">Item</th>
                      <th className="py-2.5 pr-4 text-right">Custo Catálogo</th>
                      <th className="py-2.5 pr-4 text-right">Custo Real Médio</th>
                      <th className="py-2.5 pr-4 text-right">Variação</th>
                      <th className="py-2.5 pr-4 text-right">Frete Catálogo / Real</th>
                      <th className="py-2.5 text-right">Prazo Catálogo / Real</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {catalogHealth.catalogDeviations.map((d) => (
                      <tr key={d.catalogItemId}>
                        <td className="py-2.5 pr-4 font-semibold text-primary-theme">
                          {d.name} ({d.ordersCount}x)
                        </td>
                        <td className="py-2.5 pr-4 text-right text-secondary-theme">
                          {formatBRL(d.catalogCostCents)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-semibold text-primary-theme">
                          {formatBRL(d.realAvgCostCents)}
                        </td>
                        <td
                          className={`py-2.5 pr-4 text-right font-semibold ${
                            d.costDeltaPct > 5
                              ? 'text-rose-400'
                              : d.costDeltaPct < 0
                                ? 'text-emerald-400'
                                : 'text-secondary-theme'
                          }`}
                        >
                          {d.costDeltaPct > 0 ? '+' : ''}
                          {String(d.costDeltaPct).replace('.', ',')}%
                        </td>
                        <td className="py-2.5 pr-4 text-right text-secondary-theme">
                          {formatBRL(d.catalogFreightCents)} / {formatBRL(d.realAvgFreightCents)}
                        </td>
                        <td className="py-2.5 text-right text-secondary-theme">
                          {d.catalogDeliveryDays !== null ? `${d.catalogDeliveryDays}d` : '—'} /{' '}
                          {d.realAvgDeliveryDays !== null ? `${d.realAvgDeliveryDays}d` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-lg font-semibold text-primary-theme">
                Ranking de Lucro &amp; Margem do Catálogo
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {catalogHealth.marginRanking.slice(0, 10).map((m) => (
                  <div
                    key={m.id}
                    className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-base"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-primary-theme truncate">{m.name}</div>
                      <div className="text-secondary-theme">
                        Venda {formatBRL(m.priceCents)} · Custo {formatBRL(m.costCents)}
                      </div>
                    </div>
                    <div
                      className={`font-bold shrink-0 ${
                        m.profitCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatBRL(m.profitCents)} (
                      {m.marginPct !== null ? `${m.marginPct.toFixed(1).replace('.', ',')}%` : '—'})
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h3 className="text-lg font-semibold text-primary-theme">
                Concentração de Fornecedores no Catálogo
              </h3>
              {catalogHealth.supplierConcentration.length === 0 ? (
                <p className="text-base text-secondary-theme">
                  Nenhum fornecedor vinculado aos itens do catálogo.
                </p>
              ) : (
                <div className="space-y-2">
                  {catalogHealth.supplierConcentration.map((s) => (
                    <div
                      key={s.supplierName}
                      className="surface-elevated rounded-xl px-4 py-2.5 flex justify-between gap-2 text-base"
                    >
                      <span className="font-medium text-primary-theme">{s.supplierName}</span>
                      <span className="text-cyan-400 font-semibold">
                        {s.itemsCount} item(ns) ({s.sharePct.toFixed(1).replace('.', ',')}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
