import { useMemo } from 'react';
import { AlertTriangle, Award, Clock, DollarSign, PackageX, TrendingDown } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { computePurchasingMetrics } from '../lib/purchasing';
import { formatBRL, formatPercent } from '../lib/format';

export function PurchasingMetricsPage() {
  const { purchaseOrders, catalogItems, partners } = useFinanceData();

  const metrics = useMemo(
    () => computePurchasingMetrics(purchaseOrders, catalogItems, partners),
    [purchaseOrders, catalogItems, partners]
  );

  const lowStockItems = useMemo(
    () =>
      catalogItems.filter((i) => i.type === 'product' && i.trackStock && i.stockQty <= i.minStockQty),
    [catalogItems]
  );

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Total Comprado</span>
            <DollarSign className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {formatBRL(metrics.totalPurchasedCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {metrics.openOrdersCount} pedido(s) em aberto
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Saving Total</span>
            <TrendingDown className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatBRL(metrics.totalSavingCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Economia: {formatPercent(metrics.savingPercent, 1)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Lead Time Médio</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">
            {metrics.avgLeadTimeDays !== null ? `${metrics.avgLeadTimeDays} dias` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">Do pedido ao recebimento</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Pontualidade (OTIF)</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {formatPercent(metrics.otifRate, 1)}
          </p>
          <p className="text-base text-muted-theme mt-1">Entregas no prazo combinado</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Itens em Ruptura</span>
            <PackageX className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">{metrics.lowStockCount}</p>
          <p className="text-base text-muted-theme mt-1">Abaixo do estoque mínimo</p>
        </div>
      </div>

      {/* Curva ABC Fornecedores & Itens Críticos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-primary-theme">
            Curva ABC de Fornecedores (Pedidos Recebidos)
          </h3>
          {metrics.supplierRanking.length === 0 ? (
            <p className="text-base text-muted-theme py-4">Nenhum pedido recebido ainda.</p>
          ) : (
            <div className="space-y-3">
              {metrics.supplierRanking.map((s) => (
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
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Produtos Críticos para Reposição
          </h3>
          {lowStockItems.length === 0 ? (
            <p className="text-base text-emerald-400 py-4">
              Todos os produtos com estoque controlado estão acima do mínimo.
            </p>
          ) : (
            <div className="space-y-2">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between text-base"
                >
                  <span className="font-medium text-primary-theme">{item.name}</span>
                  <span className="text-rose-400 font-semibold">
                    {item.stockQty} un. (mín. {item.minStockQty})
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
