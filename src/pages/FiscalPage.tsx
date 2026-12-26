import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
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
import type { ComplianceDocument } from '../types/finance';

export function FiscalPage() {
  const { taxObligations, complianceDocs, accounts, categories } = useFinanceData();
  const today = todayISO();
  const in30Days = addDaysISO(today, 30);

  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);

  // Tax form
  const [taxName, setTaxName] = useState('DAS — Simples Nacional');
  const [taxMonth, setTaxMonth] = useState(currentMonthISO());
  const [taxDueDate, setTaxDueDate] = useState(`${currentMonthISO()}-20`);
  const [taxAmountInput, setTaxAmountInput] = useState('');

  // Doc form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<ComplianceDocument['category']>('certificado');
  const [docExpiresAt, setDocExpiresAt] = useState('');
  const [docNotes, setDocNotes] = useState('');

  const expiringDocs = useMemo(
    () => complianceDocs.filter((d) => d.expiresAt && d.expiresAt <= in30Days),
    [complianceDocs, in30Days]
  );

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
      notes: docNotes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    });
    setDocTitle('');
    setDocExpiresAt('');
    setDocNotes('');
    setDocModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {expiringDocs.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center gap-3 text-base text-amber-300">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <span>
            <strong>Documentos vencendo em até 30 dias:</strong>{' '}
            {expiringDocs.map((d) => `${d.title} (${formatDateBR(d.expiresAt)})`).join(', ')}.
          </span>
        </div>
      )}

      {/* Agenda Tributária */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-emerald-400" />
              Agenda Tributária &amp; Obrigações Fiscais
            </h3>
            <p className="text-base text-secondary-theme">
              Controle DAS, ISS, FGTS, INSS e DARF; ao dar baixa, lança automaticamente no
              Financeiro.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTaxModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2"
          >
            <Plus className="w-4 h-4" />
            Nova Guia / Imposto
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-2.5 px-3">Obrigação</th>
                <th className="py-2.5 px-3">Competência</th>
                <th className="py-2.5 px-3">Vencimento</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Valor</th>
                <th className="py-2.5 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {taxObligations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-theme">
                    Nenhuma guia fiscal cadastrada.
                  </td>
                </tr>
              ) : (
                taxObligations.map((t) => {
                  const overdue = t.status === 'pending' && t.dueDate < today;
                  return (
                    <tr key={t.id}>
                      <td className="py-2.5 px-3 font-medium text-primary-theme">{t.name}</td>
                      <td className="py-2.5 px-3 text-secondary-theme">
                        {formatMonthBR(t.competenceMonth)}
                      </td>
                      <td className={`py-2.5 px-3 ${overdue ? 'text-rose-400 font-semibold' : 'text-secondary-theme'}`}>
                        {formatDateBR(t.dueDate)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                            t.status === 'paid'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {t.status === 'paid' ? 'Paga' : 'Pendente'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-primary-theme">
                        {formatBRL(t.amountCents)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {t.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => void handlePayTax(t.id)}
                            title="Pagar e lançar no Financeiro"
                            className="p-1.5 text-emerald-400 mr-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void db.taxObligations.delete(t.id)}
                          className="p-1.5 text-rose-400"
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

      {/* Cofre de Documentos */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
              Cofre de Documentos &amp; Certidões
            </h3>
            <p className="text-base text-secondary-theme">
              Monitore vencimentos de Certificado Digital, Alvará, CND e Contratos Societários.
            </p>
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
          <p className="text-base text-muted-theme">Nenhum documento registrado.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {complianceDocs.map((doc) => {
              const expiring = Boolean(doc.expiresAt && doc.expiresAt <= in30Days);
              return (
                <div
                  key={doc.id}
                  className={`surface-elevated rounded-xl p-4 flex items-start justify-between gap-2 border ${
                    expiring ? 'border-amber-500/40' : 'border-transparent'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-primary-theme">{doc.title}</p>
                    <p className="text-muted-theme uppercase">{doc.category}</p>
                    <p className={`mt-1 ${expiring ? 'text-amber-400 font-semibold' : 'text-secondary-theme'}`}>
                      Validade: {doc.expiresAt ? formatDateBR(doc.expiresAt) : 'Indeterminada'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void db.complianceDocs.delete(doc.id)}
                    className="p-1 text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Guia */}
      <Modal open={taxModalOpen} onClose={() => setTaxModalOpen(false)} title="Nova Guia / Imposto">
        <form onSubmit={(e) => void handleSaveTax(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Nome da Obrigação</label>
            <input
              required
              type="text"
              value={taxName}
              onChange={(e) => setTaxName(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Competência</label>
              <input
                type="month"
                value={taxMonth}
                onChange={(e) => setTaxMonth(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento</label>
              <input
                type="date"
                value={taxDueDate}
                onChange={(e) => setTaxDueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Valor (R$)</label>
              <input
                required
                type="text"
                value={taxAmountInput}
                onChange={(e) => setTaxAmountInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTaxModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Guia
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Documento */}
      <Modal open={docModalOpen} onClose={() => setDocModalOpen(false)} title="Novo Documento">
        <form onSubmit={(e) => void handleSaveDoc(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Título do Documento</label>
            <input
              required
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Ex: Certificado Digital e-CNPJ A1"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Categoria</label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as ComplianceDocument['category'])}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="certificado">Certificado Digital</option>
                <option value="alvara">Alvará</option>
                <option value="certidao">Certidão (CND)</option>
                <option value="contrato">Contrato Social</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento (opcional)</label>
              <input
                type="date"
                value={docExpiresAt}
                onChange={(e) => setDocExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
            >
              Salvar Documento
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
