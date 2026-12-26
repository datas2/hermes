import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  Download,
  FileArchive,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import {
  buildRecurringObligationsForMonth,
  estimateMonthlyTaxes,
  type FiscalRegime
} from '../lib/fiscalEngine';
import {
  addDaysISO,
  currentMonthISO,
  formatBRL,
  formatDateBR,
  formatMonthBR,
  parseBRLInput,
  todayISO
} from '../lib/format';
import { Modal } from '../components/Modal';
import { FiscalInvoicesPage } from './FiscalInvoicesPage';
import { AccountantPackagePage } from './AccountantPackagePage';
import type { ComplianceDocument } from '../types/finance';

type FiscalSubTab = 'taxes' | 'invoices' | 'docs' | 'accountant';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function FiscalPage() {
  const {
    taxObligations,
    complianceDocs,
    accounts,
    categories,
    transactions,
    employees,
    payrollRuns,
    fiscalInvoices,
    financeSettings
  } = useFinanceData();

  const today = todayISO();
  const in30Days = addDaysISO(today, 30);
  const curMonth = currentMonthISO();

  const [activeTab, setActiveTab] = useState<FiscalSubTab>('taxes');
  const [estimatorMonth, setEstimatorMonth] = useState(curMonth);
  const [fiscalRegime, setFiscalRegime] = useState<FiscalRegime>(
    financeSettings?.fiscalRegime || 'simples_servicos'
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);

  // Tax form
  const [taxName, setTaxName] = useState('DAS — Simples Nacional');
  const [taxMonth, setTaxMonth] = useState(curMonth);
  const [taxDueDate, setTaxDueDate] = useState(`${curMonth}-20`);
  const [taxAmountInput, setTaxAmountInput] = useState('');

  // Doc form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<ComplianceDocument['category']>('certificado');
  const [docExpiresAt, setDocExpiresAt] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docFileDataUrl, setDocFileDataUrl] = useState('');
  const [docNotes, setDocNotes] = useState('');

  const estimation = useMemo(
    () =>
      estimateMonthlyTaxes({
        transactions,
        categories,
        employees,
        payrollRuns,
        fiscalInvoices,
        competenceMonth: estimatorMonth,
        fiscalRegime,
        cbsRatePct: financeSettings?.cbsRatePct,
        ibsRatePct: financeSettings?.ibsRatePct
      }),
    [
      transactions,
      categories,
      employees,
      payrollRuns,
      fiscalInvoices,
      estimatorMonth,
      fiscalRegime,
      financeSettings?.cbsRatePct,
      financeSettings?.ibsRatePct
    ]
  );

  const expiringDocs = useMemo(
    () => complianceDocs.filter((d) => d.expiresAt && d.expiresAt <= in30Days),
    [complianceDocs, in30Days]
  );

  const handleSaveRegime = async (regime: FiscalRegime) => {
    setFiscalRegime(regime);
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
      slaPolicy: financeSettings?.slaPolicy,
      accountantName: financeSettings?.accountantName,
      accountantEmail: financeSettings?.accountantEmail,
      accountantWhatsApp: financeSettings?.accountantWhatsApp,
      fiscalRegime: regime,
      updatedAt: now
    });
  };

  const handleGenerateRecurring = async () => {
    const items = buildRecurringObligationsForMonth(
      estimatorMonth,
      taxObligations,
      estimation.estimatedTaxCents,
      estimation.estimatedCbsCents,
      estimation.estimatedIbsCents
    );
    if (items.length === 0) {
      setFeedback(`Todas as guias padrão de ${formatMonthBR(estimatorMonth)} já existem.`);
      return;
    }
    await db.taxObligations.bulkPut(items);
    setFeedback(`${items.length} guia(s) recorrente(s) gerada(s) para ${formatMonthBR(estimatorMonth)}.`);
  };

  const handleSaveTax = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseBRLInput(taxAmountInput);
    if (!taxName.trim() || amountCents <= 0) return;
    const now = new Date().toISOString();
    await db.taxObligations.put({
      id: crypto.randomUUID(),
      name: taxName.trim(),
      competenceMonth: taxMonth,
      dueDate: taxDueDate,
      amountCents,
      status: 'pending',
      createdAt: now,
      updatedAt: now
    });
    setTaxAmountInput('');
    setTaxModalOpen(false);
  };

  const handlePayTax = async (taxId: string) => {
    const tax = taxObligations.find((t) => t.id === taxId);
    if (!tax || tax.status === 'paid') return;
    const now = new Date().toISOString();
    const accountId = accounts[0]?.id || 'acc-principal';
    const taxCatId =
      categories.find((c) => c.id === 'cat-impostos-vendas')?.id ||
      categories.find((c) => c.type === 'expense')?.id ||
      '';
    const txId = crypto.randomUUID();

    await db.transaction('rw', [db.taxObligations, db.transactions], async () => {
      await db.transactions.put({
        id: txId,
        type: 'expense',
        status: 'settled',
        description: `Imposto: ${tax.name} (${formatMonthBR(tax.competenceMonth)})`,
        amountCents: tax.amountCents,
        competenceDate: `${tax.competenceMonth}-01`,
        dueDate: tax.dueDate,
        settledDate: today,
        accountId,
        categoryId: taxCatId,
        costCenterId: 'cc-geral',
        notes: 'Quitado pelo módulo Fiscal',
        createdAt: now,
        updatedAt: now
      });
      await db.taxObligations.update(tax.id, {
        status: 'paid',
        transactionId: txId,
        updatedAt: now
      });
    });
    setFeedback(`Guia "${tax.name}" quitada e lançada no Financeiro.`);
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    const now = new Date().toISOString();
    await db.complianceDocs.put({
      id: crypto.randomUUID(),
      title: docTitle.trim(),
      category: docCategory,
      expiresAt: docExpiresAt || undefined,
      fileName: docFileName || undefined,
      fileDataUrl: docFileDataUrl || undefined,
      notes: docNotes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    });
    setDocTitle('');
    setDocExpiresAt('');
    setDocFileName('');
    setDocFileDataUrl('');
    setDocNotes('');
    setDocModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Sub-abas */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        <button
          type="button"
          onClick={() => setActiveTab('taxes')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
            activeTab === 'taxes'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme'
          }`}
        >
          <Calculator className="w-4 h-4" />
          Obrigações &amp; Estimador
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
            activeTab === 'invoices'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme'
          }`}
        >
          <Receipt className="w-4 h-4" />
          Notas Fiscais
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('docs')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
            activeTab === 'docs'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Documentos &amp; Certidões
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('accountant')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
            activeTab === 'accountant'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme'
          }`}
        >
          <FileArchive className="w-4 h-4" />
          Pacote do Contador
        </button>
      </div>

      {activeTab === 'invoices' && <FiscalInvoicesPage />}
      {activeTab === 'accountant' && <AccountantPackagePage />}

      {activeTab === 'taxes' && (
        <div className="space-y-6">
          {/* Estimador Automático de Impostos */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-cyan-400" />
                  Estimador de Impostos (RBT12, Fator R &amp; Transição CBS/IBS)
                </h2>
                <p className="text-base text-secondary-theme">
                  {estimation.annexHint} • <span className="text-cyan-400">{estimation.transitionPhase}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  value={estimatorMonth}
                  onChange={(e) => setEstimatorMonth(e.target.value)}
                  className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
                />
                <select
                  value={fiscalRegime}
                  onChange={(e) => void handleSaveRegime(e.target.value as FiscalRegime)}
                  className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
                >
                  <option value="simples_servicos">Simples Nacional — Serviços (DAS)</option>
                  <option value="simples_comercio">Simples Nacional — Comércio (DAS)</option>
                  <option value="simples_iva_fora">Simples c/ IVA por fora (CBS + IBS)</option>
                  <option value="lucro_presumido">Lucro Presumido</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleGenerateRecurring()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-base"
                >
                  <Sparkles className="w-4 h-4" />
                  Gerar Guias do Mês
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-base">
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">Receita do Mês</div>
                <div className="text-xl font-bold text-primary-theme mt-1">
                  {formatBRL(estimation.monthRevenueCents)}
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">RBT12 (12 meses)</div>
                <div className="text-xl font-bold text-primary-theme mt-1">
                  {formatBRL(estimation.rbt12Cents)}
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">Fator R / Alíquota</div>
                <div className="text-xl font-bold text-cyan-400 mt-1">
                  {estimation.fatorR}% • {estimation.effectiveRatePct}%
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">Imposto Estimado</div>
                <div className="text-xl font-bold text-amber-400 mt-1">
                  {formatBRL(estimation.estimatedTaxCents)}
                </div>
              </div>
            </div>
          </div>

          {feedback && (
            <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
                Fechar
              </button>
            </div>
          )}

          {/* Guias e Obrigações */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
                <CalendarCheck className="w-5 h-5 text-cyan-400" />
                Agenda Fiscal &amp; Guias ({taxObligations.length})
              </div>
              <button
                type="button"
                onClick={() => setTaxModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2"
              >
                <Plus className="w-4 h-4" />
                Nova Guia Manual
              </button>
            </div>

            {taxObligations.length === 0 ? (
              <p className="text-base text-secondary-theme py-6 text-center">
                Nenhuma obrigação fiscal cadastrada. Use &ldquo;Gerar Guias do Mês&rdquo; ou cadastre manualmente.
              </p>
            ) : (
              <div className="space-y-2.5">
                {taxObligations.map((tax) => {
                  const overdue = tax.status === 'pending' && tax.dueDate < today;
                  return (
                    <div
                      key={tax.id}
                      className={`surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-base border ${
                        overdue ? 'border-rose-500/40' : 'border-transparent'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-primary-theme">{tax.name}</p>
                        <p className="text-muted-theme">
                          Comp.: {formatMonthBR(tax.competenceMonth)} • Venc.:{' '}
                          <span className={overdue ? 'text-rose-400 font-semibold' : ''}>
                            {formatDateBR(tax.dueDate)} {overdue ? '(Vencida)' : ''}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-primary-theme">
                          {formatBRL(tax.amountCents)}
                        </span>
                        {tax.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-4 h-4" />
                            Pago
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handlePayTax(tax.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                          >
                            Pagar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.taxObligations.delete(tax.id)}
                          className="p-1.5 text-secondary-theme hover:text-rose-400"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'docs' && (
        <div className="space-y-6">
          {expiringDocs.length > 0 && (
            <div className="surface-card rounded-2xl p-4 border-amber-500/30 flex items-center gap-2.5 text-base text-amber-300">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                {expiringDocs.length} documento(s) ou certidão(ões) vencidos ou vencendo nos próximos 30 dias.
              </span>
            </div>
          )}

          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Cofre de Documentos &amp; Certidões ({complianceDocs.length})
              </div>
              <button
                type="button"
                onClick={() => setDocModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-base px-4 py-2"
              >
                <Plus className="w-4 h-4" />
                Novo Documento
              </button>
            </div>

            {complianceDocs.length === 0 ? (
              <p className="text-base text-secondary-theme py-6 text-center">
                Nenhum documento ou certidão cadastrada.
              </p>
            ) : (
              <div className="space-y-2.5">
                {complianceDocs.map((doc) => {
                  const isExp = doc.expiresAt && doc.expiresAt <= in30Days;
                  return (
                    <div
                      key={doc.id}
                      className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-base"
                    >
                      <div>
                        <p className="font-semibold text-primary-theme">{doc.title}</p>
                        <p className="text-muted-theme">
                          Categoria: {doc.category}
                          {doc.expiresAt ? ` • Validade: ${formatDateBR(doc.expiresAt)}` : ''}
                        </p>
                        {doc.notes && <p className="text-secondary-theme">{doc.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {doc.fileDataUrl && doc.fileName && (
                          <a
                            href={doc.fileDataUrl}
                            download={doc.fileName}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-400 font-semibold"
                          >
                            <Download className="w-4 h-4" />
                            Baixar
                          </a>
                        )}
                        {isExp && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 font-semibold">
                            Atenção
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.complianceDocs.delete(doc.id)}
                          className="p-1.5 text-secondary-theme hover:text-rose-400"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Guia */}
      <Modal
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        title="Nova Guia / Obrigação Fiscal"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveTax} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Imposto / Guia *</label>
            <input
              type="text"
              required
              value={taxName}
              onChange={(e) => setTaxName(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Competência</label>
              <input
                type="month"
                required
                value={taxMonth}
                onChange={(e) => setTaxMonth(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento</label>
              <input
                type="date"
                required
                value={taxDueDate}
                onChange={(e) => setTaxDueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Valor (R$) *</label>
            <input
              type="text"
              required
              value={taxAmountInput}
              onChange={(e) => setTaxAmountInput(e.target.value)}
              placeholder="1850,00"
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTaxModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Guia
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Documento */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Novo Documento Societário / Certidão"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveDoc} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Título *</label>
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Ex.: Certificado Digital e-CNPJ A1"
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Categoria</label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as ComplianceDocument['category'])}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              >
                <option value="certificado">Certificado Digital</option>
                <option value="alvara">Alvará</option>
                <option value="contrato">Contrato Social</option>
                <option value="certidao">Certidão Negativa</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Validade</label>
              <input
                type="date"
                value={docExpiresAt}
                onChange={(e) => setDocExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Anexar Arquivo (PDF/PFX/Img)</label>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void readFileAsDataUrl(f).then((url) => {
                  setDocFileName(f.name);
                  setDocFileDataUrl(url);
                });
              }}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            {docFileName && <p className="text-emerald-400 mt-1">Anexado: {docFileName}</p>}
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Observações</label>
            <input
              type="text"
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
            >
              Salvar Documento
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
