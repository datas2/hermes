import React, { useMemo, useState } from 'react';
import {
  Download,
  FileCode2,
  Plus,
  Receipt,
  Trash2,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { currentMonthISO, formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import { computeVatCreditDebitSummary } from '../lib/fiscalEngine';
import { Modal } from '../components/Modal';
import type {
  FiscalInvoice,
  FiscalInvoiceDirection,
  FiscalInvoiceType
} from '../types/finance';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function FiscalInvoicesPage() {
  const { fiscalInvoices, partners } = useFinanceData();
  const curMonth = currentMonthISO();
  const today = todayISO();

  const [directionFilter, setDirectionFilter] = useState<'all' | FiscalInvoiceDirection>('all');
  const [monthFilter, setMonthFilter] = useState(curMonth);
  const [modalOpen, setModalOpen] = useState(false);

  const [type, setType] = useState<FiscalInvoiceType>('nfse');
  const [direction, setDirection] = useState<FiscalInvoiceDirection>('issued');
  const [number, setNumber] = useState('');
  const [series, setSeries] = useState('1');
  const [accessKey, setAccessKey] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [issueDate, setIssueDate] = useState(today);
  const [grossInput, setGrossInput] = useState('');
  const [issInput, setIssInput] = useState('0,00');
  const [irrfInput, setIrrfInput] = useState('0,00');
  const [csrfInput, setCsrfInput] = useState('0,00');
  const [cbsInput, setCbsInput] = useState('0,00');
  const [ibsInput, setIbsInput] = useState('0,00');
  const [isInput, setIsInput] = useState('0,00');
  const [fileName, setFileName] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [notes, setNotes] = useState('');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const filtered = useMemo(
    () =>
      fiscalInvoices.filter((inv) => {
        if (monthFilter && inv.competenceMonth !== monthFilter) return false;
        if (directionFilter !== 'all' && inv.direction !== directionFilter) return false;
        return true;
      }),
    [fiscalInvoices, monthFilter, directionFilter]
  );

  const totals = useMemo(() => {
    const active = filtered.filter((i) => i.status !== 'cancelled');
    const issued = active
      .filter((i) => i.direction === 'issued')
      .reduce((acc, i) => acc + i.grossAmountCents, 0);
    const received = active
      .filter((i) => i.direction === 'received')
      .reduce((acc, i) => acc + i.grossAmountCents, 0);
    const retentions = active.reduce(
      (acc, i) => acc + i.issRetainedCents + i.irrfRetainedCents + i.csrfRetainedCents,
      0
    );
    return { issued, received, retentions };
  }, [filtered]);

  const vatSummary = useMemo(
    () => computeVatCreditDebitSummary(fiscalInvoices, monthFilter || curMonth),
    [fiscalInvoices, monthFilter, curMonth]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setFileName(file.name);
    setFileDataUrl(dataUrl);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const grossAmountCents = parseBRLInput(grossInput);
    const selectedPartner = partnerId ? partnerMap.get(partnerId) : undefined;
    const finalPartnerName = selectedPartner?.name || partnerName.trim();
    if (!number.trim() || !finalPartnerName || grossAmountCents <= 0) return;

    const now = new Date().toISOString();
    const inv: FiscalInvoice = {
      id: crypto.randomUUID(),
      type,
      direction,
      status: 'authorized',
      number: number.trim(),
      series: series.trim() || undefined,
      accessKey: accessKey.trim() || undefined,
      partnerId: selectedPartner?.id || null,
      partnerName: finalPartnerName,
      competenceMonth: issueDate.slice(0, 7),
      issueDate,
      grossAmountCents,
      issRetainedCents: parseBRLInput(issInput),
      irrfRetainedCents: parseBRLInput(irrfInput),
      csrfRetainedCents: parseBRLInput(csrfInput),
      cbsCents: parseBRLInput(cbsInput),
      ibsCents: parseBRLInput(ibsInput),
      isCents: parseBRLInput(isInput),
      fileName: fileName || undefined,
      fileDataUrl: fileDataUrl || undefined,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };

    await db.fiscalInvoices.put(inv);
    setModalOpen(false);
    setNumber('');
    setAccessKey('');
    setPartnerId('');
    setPartnerName('');
    setGrossInput('');
    setIssInput('0,00');
    setIrrfInput('0,00');
    setCsrfInput('0,00');
    setCbsInput('0,00');
    setIbsInput('0,00');
    setIsInput('0,00');
    setFileName('');
    setFileDataUrl('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">NFs Emitidas (Saída)</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{formatBRL(totals.issued)}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">NFs Recebidas (Entrada)</p>
          <p className="text-2xl font-bold text-cyan-400 mt-1">{formatBRL(totals.received)}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Retenções (ISS / IRRF / CSRF)</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">{formatBRL(totals.retentions)}</p>
        </div>
      </div>

      {/* Apuração CBS / IBS (IVA Dual 2027+) */}
      {(vatSummary.debitCbsCents +
        vatSummary.debitIbsCents +
        vatSummary.creditCbsCents +
        vatSummary.creditIbsCents >
        0) && (
        <div className="surface-card rounded-2xl p-4 border-cyan-500/30 grid grid-cols-1 sm:grid-cols-3 gap-4 text-base">
          <div>
            <span className="text-secondary-theme">Débito IVA (NFs Emitidas):</span>{' '}
            <strong className="text-rose-400">
              {formatBRL(vatSummary.debitCbsCents + vatSummary.debitIbsCents)}
            </strong>
          </div>
          <div>
            <span className="text-secondary-theme">Crédito IVA (NFs Recebidas):</span>{' '}
            <strong className="text-emerald-400">
              {formatBRL(vatSummary.creditCbsCents + vatSummary.creditIbsCents)}
            </strong>
          </div>
          <div>
            <span className="text-secondary-theme">IVA Líquido a Recolher:</span>{' '}
            <strong className="text-amber-400">
              {formatBRL(vatSummary.netVatPayableCents)}
            </strong>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="surface-elevated rounded-xl px-3.5 py-2 text-base text-primary-theme"
          />
          {(['all', 'issued', 'received'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirectionFilter(dir)}
              className={`px-3.5 py-2 rounded-xl text-base font-semibold ${
                directionFilter === dir
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme'
              }`}
            >
              {dir === 'all' ? 'Todas' : dir === 'issued' ? 'Emitidas' : 'Recebidas'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
        >
          <Plus className="w-4 h-4" />
          Lançar Nota Fiscal
        </button>
      </div>

      {/* Tabela */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Nota / Tipo</th>
                <th className="px-4 py-3 font-semibold">Cliente / Fornecedor</th>
                <th className="px-4 py-3 font-semibold">Emissão</th>
                <th className="px-4 py-3 font-semibold text-right">Valor Bruto</th>
                <th className="px-4 py-3 font-semibold text-right">Retenções</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">XML / PDF &amp; Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-secondary-theme">
                    <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    Nenhuma nota fiscal lançada para esta competência.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const ret =
                    inv.issRetainedCents + inv.irrfRetainedCents + inv.csrfRetainedCents;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/20">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-primary-theme">
                          {inv.type.toUpperCase()} nº {inv.number}
                          {inv.series ? ` (Série ${inv.series})` : ''}
                        </div>
                        <div className="text-secondary-theme">
                          {inv.direction === 'issued' ? 'Emitida (Saída)' : 'Recebida (Entrada)'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-primary-theme">{inv.partnerName}</div>
                        {inv.accessKey && (
                          <div className="text-muted-theme font-mono">
                            Chave: {inv.accessKey.slice(0, 12)}...
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-secondary-theme">
                        {formatDateBR(inv.issueDate)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-primary-theme">
                        {formatBRL(inv.grossAmountCents)}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-400">
                        {ret > 0 ? formatBRL(ret) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            inv.status === 'cancelled'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {inv.status === 'cancelled' ? 'Cancelada' : 'Autorizada'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {inv.fileDataUrl && inv.fileName && (
                            <a
                              href={inv.fileDataUrl}
                              download={inv.fileName}
                              title={`Baixar ${inv.fileName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-400 font-semibold"
                            >
                              <Download className="w-4 h-4" />
                              Anexo
                            </a>
                          )}
                          {inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                void db.fiscalInvoices.update(inv.id, {
                                  status: 'cancelled',
                                  updatedAt: new Date().toISOString()
                                })
                              }
                              title="Cancelar Nota"
                              className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/10"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void db.fiscalInvoices.delete(inv.id)}
                            title="Excluir"
                            className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Lançar Nota Fiscal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Lançar Nota Fiscal (NF-e / NFS-e / NFC-e)"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as FiscalInvoiceType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="nfse">NFS-e (Serviço)</option>
                <option value="nfe">NF-e (Produto)</option>
                <option value="nfce">NFC-e (Consumidor)</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Direção</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as FiscalInvoiceDirection)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="issued">Emitida (Saída)</option>
                <option value="received">Recebida (Entrada)</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Número *</label>
              <input
                type="text"
                required
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="1025"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Série</label>
              <input
                type="text"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Parceiro Cadastrado</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Informar manualmente</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            {!partnerId && (
              <div>
                <label className="block text-secondary-theme mb-1">Nome Cliente / Fornecedor *</label>
                <input
                  type="text"
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            )}
            <div>
              <label className="block text-secondary-theme mb-1">Data de Emissão *</label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Valor Bruto (R$) *</label>
              <input
                type="text"
                required
                value={grossInput}
                onChange={(e) => setGrossInput(e.target.value)}
                placeholder="1500,00"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">ISS Retido (R$)</label>
              <input
                type="text"
                value={issInput}
                onChange={(e) => setIssInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">IRRF Retido (R$)</label>
              <input
                type="text"
                value={irrfInput}
                onChange={(e) => setIrrfInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">CSRF (PIS/COFINS/CSLL)</label>
              <input
                type="text"
                value={csrfInput}
                onChange={(e) => setCsrfInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">CBS (IVA Federal R$)</label>
              <input
                type="text"
                value={cbsInput}
                onChange={(e) => setCbsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">IBS (IVA Est./Mun. R$)</label>
              <input
                type="text"
                value={ibsInput}
                onChange={(e) => setIbsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Imposto Seletivo (R$)</label>
              <input
                type="text"
                value={isInput}
                onChange={(e) => setIsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Chave de Acesso (44 dígitos)</label>
            <input
              type="text"
              value={accessKey}
              onChange={(e) => setAccessKey(e.target.value)}
              placeholder="Opcional para NFS-e"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1 flex items-center gap-1.5">
              <FileCode2 className="w-4 h-4 text-cyan-400" />
              Anexar XML ou PDF da Nota
            </label>
            <input
              type="file"
              accept=".xml,.pdf,application/pdf,text/xml,application/xml"
              onChange={(e) => void handleFileChange(e)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            {fileName && <p className="text-emerald-400 mt-1">Anexado: {fileName}</p>}
          </div>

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
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Nota
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
