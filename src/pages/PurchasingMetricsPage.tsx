import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Clock,
  DollarSign,
  PackageX,
  Percent,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Truck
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
import { formatBRL, formatMonthBR, formatPercent, todayISO } from '../lib/format';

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

  return (
    <div className="space-y-6">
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
    </div>
  );
}
