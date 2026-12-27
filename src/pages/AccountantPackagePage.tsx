import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Mail,
  MessageCircle,
  Printer,
  Send
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import {
  buildAccountantCsv,
  buildAccountantPackage,
  buildAccountantShareMessage
} from '../lib/fiscalEngine';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { currentMonthISO, formatBRL, formatMonthBR } from '../lib/format';

export function AccountantPackagePage() {
  const {
    transactions,
    categories,
    closedMonths,
    ofxImports,
    payrollRuns,
    fiscalInvoices,
    taxObligations,
    financeSettings
  } = useFinanceData();

  const [competenceMonth, setCompetenceMonth] = useState(currentMonthISO());
  const [accName, setAccName] = useState(financeSettings?.accountantName || '');
  const [accEmail, setAccEmail] = useState(financeSettings?.accountantEmail || '');
  const [accWhatsApp, setAccWhatsApp] = useState(financeSettings?.accountantWhatsApp || '');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setAccName(financeSettings?.accountantName || '');
    setAccEmail(financeSettings?.accountantEmail || '');
    setAccWhatsApp(financeSettings?.accountantWhatsApp || '');
  }, [
    financeSettings?.accountantName,
    financeSettings?.accountantEmail,
    financeSettings?.accountantWhatsApp
  ]);

  const pkg = useMemo(
    () =>
      buildAccountantPackage({
        competenceMonth,
        transactions,
        categories,
        closedMonths,
        ofxImports,
        payrollRuns,
        fiscalInvoices,
        taxObligations
      }),
    [
      competenceMonth,
      transactions,
      categories,
      closedMonths,
      ofxImports,
      payrollRuns,
      fiscalInvoices,
      taxObligations
    ]
  );

  const shareText = useMemo(() => buildAccountantShareMessage(pkg, accName), [pkg, accName]);

  const handleSaveAccountant = async () => {
    const now = new Date().toISOString();
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? 6,
      monthlySalesTargetCents: financeSettings?.monthlySalesTargetCents,
      purchaseApprovalLimitCents: financeSettings?.purchaseApprovalLimitCents,
      stockCoverageAlertDays: financeSettings?.stockCoverageAlertDays,
      payrollTaxRegime: financeSettings?.payrollTaxRegime,
      payrollInssPatronalPct: financeSettings?.payrollInssPatronalPct,
      payrollFgtsPct: financeSettings?.payrollFgtsPct,
      fiscalRegime: financeSettings?.fiscalRegime,
      slaPolicy: financeSettings?.slaPolicy,
      accountantName: accName.trim() || undefined,
      accountantEmail: accEmail.trim() || undefined,
      accountantWhatsApp: accWhatsApp.trim() || undefined,
      updatedAt: now
    });
    setFeedback('Dados do contador salvos.');
  };

  const handleDownloadCsv = () => {
    const csv = buildAccountantCsv(pkg);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pacote-contabil-${competenceMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cleanWaDigits = accWhatsApp.replace(/\D/g, '');
  const waUrl = cleanWaDigits
    ? `https://wa.me/${cleanWaDigits}?text=${encodeURIComponent(shareText)}`
    : `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const mailtoUrl = `mailto:${encodeURIComponent(accEmail)}?subject=${encodeURIComponent(
    `Pacote Contábil Hermes — ${formatMonthBR(competenceMonth)}`
  )}&body=${encodeURIComponent(shareText)}`;

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Competência */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-semibold text-primary-theme">
            Pacote Mensal do Contador
          </h2>
          <p className="text-base text-secondary-theme">
            Confira o checklist de fechamento e exporte o resumo contábil, notas e lançamentos em 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={competenceMonth}
            onChange={(e) => setCompetenceMonth(e.target.value)}
            className="surface-elevated rounded-xl px-3.5 py-2 text-base text-primary-theme"
          />
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
          >
            <Download className="w-4 h-4" />
            Exportar CSV Contábil
          </button>
          <button
            type="button"
            onClick={() => {
              const html = buildFormattedDocumentHtml({
                settings: financeSettings,
                kind: 'accountant_package',
                documentSubtitle: `Competência ${formatMonthBR(competenceMonth)}`,
                metaPairs: [
                  { label: 'Contador', value: accName || 'Não informado' },
                  { label: 'Competência', value: formatMonthBR(competenceMonth) }
                ],
                columns: ['Indicador / Bloco', 'Quantidade / Detalhe', 'Valor'],
                rows: [
                  ['Receita Bruta (DRE)', 'Competência', formatBRL(pkg.receitaBrutaCents)],
                  ['Receita Líquida (DRE)', 'Competência', formatBRL(pkg.receitaLiquidaCents)],
                  ['NFs Emitidas', `${pkg.issuedInvoices.length} nota(s)`, formatBRL(pkg.issuedTotalCents)],
                  ['NFs Recebidas', `${pkg.receivedInvoices.length} nota(s)`, formatBRL(pkg.receivedTotalCents)],
                  ['Retenções (ISS/IRRF/CSRF)', 'No mês', formatBRL(pkg.totalRetentionsCents)],
                  ['Folha de Pagamento', 'Fechamento', formatBRL(pkg.payrollCostCents)],
                  ['Guias Fiscais Pagas', `${pkg.taxesForMonth.length} guia(s)`, formatBRL(pkg.taxesPaidCents)]
                ],
                totals: [
                  {
                    label: 'Resultado Líquido (DRE)',
                    value: formatBRL(pkg.resultadoLiquidoCents),
                    highlight: true
                  }
                ],
                vars: {
                  competencia: formatMonthBR(competenceMonth)
                }
              });
              openFormattedPdfWindow(html);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-base"
          >
            <Printer className="w-4 h-4" />
            Gerar PDF / Imprimir
          </button>
        </div>
      </div>

      {/* Contato do Contador & Envio Rápido */}
      <div className="surface-card rounded-2xl p-5 space-y-4 no-print">
        <div className="flex items-center gap-2 font-semibold text-primary-theme text-lg">
          <Send className="w-5 h-5 text-emerald-400" />
          Compartilhar com o Contador
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-base">
          <input
            type="text"
            value={accName}
            onChange={(e) => setAccName(e.target.value)}
            placeholder="Nome do contador / escritório"
            className="surface-elevated rounded-xl px-3.5 py-2 text-primary-theme"
          />
          <input
            type="email"
            value={accEmail}
            onChange={(e) => setAccEmail(e.target.value)}
            placeholder="E-mail do contador"
            className="surface-elevated rounded-xl px-3.5 py-2 text-primary-theme"
          />
          <input
            type="text"
            value={accWhatsApp}
            onChange={(e) => setAccWhatsApp(e.target.value)}
            placeholder="WhatsApp (5511999998888)"
            className="surface-elevated rounded-xl px-3.5 py-2 text-primary-theme"
          />
          <button
            type="button"
            onClick={() => void handleSaveAccountant()}
            className="px-4 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold"
          >
            Salvar Contato
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
          >
            <MessageCircle className="w-4 h-4" />
            Enviar Resumo via WhatsApp
          </a>
          <a
            href={mailtoUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-base"
          >
            <Mail className="w-4 h-4" />
            Abrir E-mail p/ Contador
          </a>
        </div>

        {feedback && <p className="text-base text-emerald-400">{feedback}</p>}
      </div>

      {/* Checklist de Fechamento */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="text-lg font-semibold text-primary-theme">
          Checklist de Fechamento — {formatMonthBR(competenceMonth)}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {pkg.checklist.map((item) => (
            <div
              key={item.id}
              className={`surface-elevated rounded-xl p-3.5 border flex items-start gap-2.5 text-base ${
                item.done ? 'border-emerald-500/40' : 'border-amber-500/30'
              }`}
            >
              {item.done ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold text-primary-theme">{item.label}</div>
                <div className="text-secondary-theme">{item.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Resumo Contábil (Pronto para PDF) */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h3 className="text-lg font-semibold text-primary-theme">
          Resumo Contábil — {formatMonthBR(competenceMonth)}
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-base">
          <div className="surface-elevated rounded-xl p-3.5">
            <div className="text-secondary-theme">Receita Bruta (DRE)</div>
            <div className="text-xl font-bold text-primary-theme mt-1">
              {formatBRL(pkg.receitaBrutaCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-3.5">
            <div className="text-secondary-theme">NFs Emitidas ({pkg.issuedInvoices.length})</div>
            <div className="text-xl font-bold text-emerald-400 mt-1">
              {formatBRL(pkg.issuedTotalCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-3.5">
            <div className="text-secondary-theme">NFs Recebidas ({pkg.receivedInvoices.length})</div>
            <div className="text-xl font-bold text-cyan-400 mt-1">
              {formatBRL(pkg.receivedTotalCents)}
            </div>
          </div>
          <div className="surface-elevated rounded-xl p-3.5">
            <div className="text-secondary-theme">Folha Fechada</div>
            <div className="text-xl font-bold text-amber-400 mt-1">
              {formatBRL(pkg.payrollCostCents)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
