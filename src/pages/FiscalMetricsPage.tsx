import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileCheck2,
  Percent,
  Receipt,
  Scale,
  ShieldCheck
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
import {
  computeFiscalAnalytics,
  type FiscalWindowMonths
} from '../lib/fiscalAnalytics';
import { formatBRL, formatMonthBR, todayISO } from '../lib/format';

const WINDOWS: { value: FiscalWindowMonths; label: string }[] = [
  { value: 1, label: '1 mês' },
  { value: 3, label: '3 meses' },
  { value: 6, label: '6 meses' },
  { value: 12, label: '12 meses' },
  { value: 24, label: '24 meses' }
];

export function FiscalMetricsPage() {
  const {
    taxObligations,
    fiscalInvoices,
    complianceDocs,
    transactions,
    categories,
    employees,
    payrollRuns,
    financeSettings
  } = useFinanceData();
  const today = todayISO();
  const [windowMonths, setWindowMonths] = useState<FiscalWindowMonths>(3);

  const analytics = useMemo(
    () =>
      computeFiscalAnalytics({
        taxObligations,
        fiscalInvoices,
        complianceDocs,
        transactions,
        categories,
        employees,
        payrollRuns,
        fiscalRegime: financeSettings?.fiscalRegime || 'simples_servicos',
        referenceDate: today,
        windowMonths
      }),
    [
      taxObligations,
      fiscalInvoices,
      complianceDocs,
      transactions,
      categories,
      employees,
      payrollRuns,
      financeSettings?.fiscalRegime,
      today,
      windowMonths
    ]
  );

  return (
    <div className="space-y-6">
      {/* Seletor de Janela Temporal */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-primary-theme">
            Métricas Fiscais &amp; Carga Tributária
          </h2>
          <p className="text-base text-secondary-theme">
            Analisando os últimos <strong>{windowMonths} mês(es)</strong> • {analytics.annexHint}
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

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Carga Efetiva</span>
            <Percent className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.effectiveTaxRatePct}%
          </p>
          <p className="text-base text-muted-theme mt-1">
            {analytics.taxRateDeltaPct > 0 ? '+' : ''}
            {analytics.taxRateDeltaPct} p.p. vs. anterior
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Impostos no Período</span>
            <Scale className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {formatBRL(analytics.totalTaxesCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Pagos: {formatBRL(analytics.paidTaxesCents)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Pontualidade Guias</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-1.5">
            {analytics.onTimePaymentRatePct !== null ? `${analytics.onTimePaymentRatePct}%` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            {analytics.overdueTaxesCount > 0
              ? `${analytics.overdueTaxesCount} vencida(s) (${formatBRL(analytics.overdueTaxesCents)})`
              : 'Nenhuma guia vencida'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Cobertura NFs</span>
            <Receipt className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">
            {analytics.invoiceCoveragePct !== null ? `${analytics.invoiceCoveragePct}%` : '—'}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Emitidas: {formatBRL(analytics.issuedInvoicesTotalCents)}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Retenções Fonte</span>
            <FileCheck2 className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-1.5">
            {formatBRL(analytics.totalRetentionsCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">ISS / IRRF / CSRF</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Saldo IVA (2027+)</span>
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-400 mt-1.5">
            {formatBRL(analytics.vatNetPayableCents)}
          </p>
          <p className="text-base text-muted-theme mt-1">
            Crédito: {formatBRL(analytics.vatCreditCents)}
          </p>
        </div>
      </div>

      {/* Termômetro do Simples Nacional & Fator R */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-primary-theme">
              Termômetro do Simples Nacional (RBT12)
            </h3>
            <span className="font-bold text-cyan-400 text-base">
              {formatBRL(analytics.rbt12Cents)} / R$ 4,8M
            </span>
          </div>
          <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                analytics.sublimitReached ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, Math.round(analytics.simplesLimitPct))}%` }}
            />
          </div>
          <div className="flex justify-between text-base text-secondary-theme">
            <span>Uso do teto: {analytics.simplesLimitPct}%</span>
            <span>
              {analytics.sublimitReached
                ? 'Atenção: atingiu sublimite estadual (R$ 3,6M)'
                : 'Dentro do sublimite estadual (R$ 3,6M)'}
            </span>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-primary-theme">
              Monitor do Fator R (Meta &ge; 28%)
            </h3>
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-base ${
                analytics.fatorR >= 28
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-amber-500/20 text-amber-400'
              }`}
            >
              {analytics.fatorR}%
            </span>
          </div>
          <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                analytics.fatorR >= 28 ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.round((analytics.fatorR / 40) * 100))}%` }}
            />
          </div>
          <p className="text-base text-secondary-theme">
            {analytics.fatorR >= 28
              ? 'Enquadrado no Anexo III (alíquotas menores para serviços).'
              : 'Abaixo de 28%: risco de tributação pelo Anexo V (alíquotas maiores).'}
          </p>
        </div>
      </div>

      {/* Gráfico 24 Meses */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-lg font-semibold text-primary-theme">
              Evolução de Impostos vs. Faturamento (24 Meses)
            </h3>
            <p className="text-base text-secondary-theme">
              Acompanha a carga tributária efetiva mês a mês frente à receita bruta.
            </p>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={analytics.monthlySeries24m.map((pt) => ({
                label: formatMonthBR(pt.month),
                receitaBRL: pt.grossRevenueCents / 100,
                impostosBRL: pt.taxesCents / 100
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
                  name === 'receitaBRL' ? 'Receita Bruta' : 'Impostos'
                ]}
              />
              <Bar dataKey="impostosBRL" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              <Line
                type="monotone"
                dataKey="receitaBRL"
                stroke="#10b981"
                strokeWidth={3}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Impostos por Tipo & Saúde de Certidões */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme">
            Impostos por Tributo no Período
          </h3>
          {analytics.taxesByType.length === 0 ? (
            <p className="text-base text-secondary-theme py-4">
              Nenhuma guia fiscal registrada no período selecionado.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.taxesByType.map((row) => (
                <div key={row.typeLabel} className="space-y-1 text-base">
                  <div className="flex justify-between">
                    <span className="font-medium text-primary-theme">
                      {row.typeLabel} ({row.count}x)
                    </span>
                    <span className="font-semibold text-amber-400">
                      {formatBRL(row.totalCents)} ({row.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${Math.min(100, Math.round(row.sharePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            Saúde de Documentos &amp; Certidões ({analytics.docsHealth.total})
          </h3>
          <div className="grid grid-cols-3 gap-3 text-base">
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">Em dia</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {analytics.docsHealth.valid}
              </div>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">Vencendo (30d)</div>
              <div className="text-2xl font-bold text-amber-400 mt-1">
                {analytics.docsHealth.expiringSoon}
              </div>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-secondary-theme">Vencidos</div>
              <div className="text-2xl font-bold text-rose-400 mt-1">
                {analytics.docsHealth.expired}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
