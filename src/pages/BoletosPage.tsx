import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Wallet
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { checkBoletoPaymentStatus, parseBoletoDigitableLine } from '../lib/boleto';
import { formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import type { BoletoRecord, BoletoStatus, Transaction } from '../types/finance';

const STATUS_META: Record<
  BoletoStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendente DDA',
    badgeClass: 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
  },
  approved: {
    label: 'No Contas a Pagar',
    badgeClass: 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
  },
  paid: {
    label: 'Pago',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
  },
  suspicious: {
    label: 'Suspeito',
    badgeClass: 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
  }
};

export function BoletosPage() {
  const { boletos, transactions, accounts, categories, financeSettings } = useFinanceData();

  const [queryLine, setQueryLine] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BoletoStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal de cadastro manual / DDA
  const [modalOpen, setModalOpen] = useState(false);
  const [formLine, setFormLine] = useState('');
  const [formIssuerName, setFormIssuerName] = useState('');
  const [formIssuerDoc, setFormIssuerDoc] = useState('');
  const [formDueDate, setFormDueDate] = useState(todayISO());
  const [formAmount, setFormAmount] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const parsedQuery = useMemo(() => {
    if (!queryLine.trim()) return null;
    return parseBoletoDigitableLine(queryLine);
  }, [queryLine]);

  const paymentCheck = useMemo(() => {
    if (!parsedQuery || !parsedQuery.valid) return null;
    return checkBoletoPaymentStatus({
      cleanDigits: parsedQuery.cleanDigits,
      amountCents: parsedQuery.amountCents,
      dueDate: parsedQuery.dueDate,
      transactions,
      boletos
    });
  }, [parsedQuery, transactions, boletos]);

  const kpis = useMemo(() => {
    let pendingCount = 0;
    let openCents = 0;
    let paidCount = 0;
    let suspiciousCount = 0;

    for (const b of boletos) {
      if (b.status === 'pending' || b.status === 'approved') {
        pendingCount += 1;
        openCents += b.amountCents;
      } else if (b.status === 'paid') {
        paidCount += 1;
      } else if (b.status === 'suspicious') {
        suspiciousCount += 1;
      }
    }
    return { pendingCount, openCents, paidCount, suspiciousCount };
  }, [boletos]);

  const filteredBoletos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return boletos.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.issuerName.toLowerCase().includes(q) ||
        (b.issuerDocument || '').toLowerCase().includes(q) ||
        b.digitableLine.includes(q.replace(/\D/g, '')) ||
        b.bankName.toLowerCase().includes(q)
      );
    });
  }, [boletos, statusFilter, searchTerm]);

  function openNewModalWithLine(prefillLine = '') {
    const parsed = prefillLine ? parseBoletoDigitableLine(prefillLine) : null;
    setFormLine(prefillLine);
    setFormIssuerName('');
    setFormIssuerDoc('');
    setFormDueDate(parsed?.valid && parsed.dueDate ? parsed.dueDate : todayISO());
    setFormAmount(
      parsed?.valid && parsed.amountCents > 0
        ? (parsed.amountCents / 100).toFixed(2).replace('.', ',')
        : ''
    );
    setFormNotes('');
    setModalOpen(true);
  }

  function handleFormLineChange(val: string) {
    setFormLine(val);
    const parsed = parseBoletoDigitableLine(val);
    if (parsed.valid) {
      if (parsed.dueDate) setFormDueDate(parsed.dueDate);
      if (parsed.amountCents > 0) {
        setFormAmount((parsed.amountCents / 100).toFixed(2).replace('.', ','));
      }
    }
  }

  async function handleSaveBoleto(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseBoletoDigitableLine(formLine);
    const amountCents =
      parsed.valid && parsed.amountCents > 0
        ? parsed.amountCents
        : parseBRLInput(formAmount);

    if (!formIssuerName.trim() || amountCents <= 0) {
      setFeedback('Informe o emissor e um valor válido maior que zero.');
      return;
    }

    const now = new Date().toISOString();
    const record: BoletoRecord = {
      id: crypto.randomUUID(),
      digitableLine: parsed.cleanDigits || formLine.replace(/\D/g, ''),
      bankCode: parsed.bankCode || '000',
      bankName: parsed.bankName || 'Banco não identificado',
      issuerName: formIssuerName.trim(),
      issuerDocument: formIssuerDoc.trim() || undefined,
      dueDate: formDueDate || todayISO(),
      amountCents,
      status: 'pending',
      transactionId: null,
      notes: formNotes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };

    await db.boletos.put(record);
    setModalOpen(false);
    setFeedback(`Boleto de ${record.issuerName} registrado na Caixa DDA.`);
  }

  async function handleSendToPayables(boleto: BoletoRecord) {
    const defaultAccount = accounts.find((a) => a.active) || accounts[0];
    const defaultExpenseCategory =
      categories.find((c) => c.type === 'expense' || c.type === 'both') || categories[0];

    if (!defaultAccount || !defaultExpenseCategory) {
      setFeedback('Cadastre ao menos uma conta bancária e uma categoria de despesa antes de lançar.');
      return;
    }

    const now = new Date().toISOString();
    const txId = crypto.randomUUID();
    const tx: Transaction = {
      id: txId,
      type: 'expense',
      status: 'pending',
      description: `Boleto DDA — ${boleto.issuerName}`,
      amountCents: boleto.amountCents,
      competenceDate: boleto.dueDate,
      dueDate: boleto.dueDate,
      settledDate: null,
      accountId: defaultAccount.id,
      categoryId: defaultExpenseCategory.id,
      notes: `Linha digitável: ${boleto.digitableLine}${boleto.notes ? ` | ${boleto.notes}` : ''}`,
      createdAt: now,
      updatedAt: now
    };

    await db.transaction('rw', [db.transactions, db.boletos], async () => {
      await db.transactions.put(tx);
      await db.boletos.update(boleto.id, {
        status: 'approved',
        transactionId: txId,
        updatedAt: now
      });
    });

    setFeedback(`Boleto de ${boleto.issuerName} lançado no Contas a Pagar.`);
  }

  async function handleMarkPaid(boleto: BoletoRecord) {
    const now = new Date().toISOString();
    const today = todayISO();

    await db.transaction('rw', [db.transactions, db.boletos], async () => {
      await db.boletos.update(boleto.id, {
        status: 'paid',
        updatedAt: now
      });
      if (boleto.transactionId) {
        const linked = await db.transactions.get(boleto.transactionId);
        if (linked && linked.status === 'pending') {
          await db.transactions.update(linked.id, {
            status: 'settled',
            settledDate: today,
            updatedAt: now
          });
        }
      }
    });

    setFeedback(`Boleto de ${boleto.issuerName} marcado como pago.`);
  }

  async function handleMarkSuspicious(boleto: BoletoRecord) {
    await db.boletos.update(boleto.id, {
      status: 'suspicious',
      updatedAt: new Date().toISOString()
    });
    setFeedback(`Boleto de ${boleto.issuerName} marcado como suspeito.`);
  }

  async function handleDeleteBoleto(boleto: BoletoRecord) {
    await db.boletos.delete(boleto.id);
    setFeedback(`Boleto de ${boleto.issuerName} removido.`);
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="surface-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-base font-semibold">
            <Barcode className="w-5 h-5" />
            <span>Boletos & DDA (CNPJ)</span>
          </div>
          <h1 className="text-2xl font-bold text-primary-theme mt-1">
            Consulta de Pagamento & Caixa DDA
          </h1>
          <p className="text-base text-secondary-theme mt-1">
            Valide qualquer linha digitável FEBRABAN, evite pagamentos em duplicidade e acompanhe os
            boletos emitidos contra o CNPJ{' '}
            <span className="font-semibold text-primary-theme">
              {financeSettings?.companyDocument || 'da empresa'}
            </span>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewModalWithLine('')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base hover:bg-emerald-400 transition-colors self-start lg:self-auto"
        >
          <Plus className="w-5 h-5" />
          Registrar Boleto (DDA)
        </button>
      </div>

      {feedback && (
        <div className="surface-card rounded-xl px-4 py-3 border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-base flex items-center justify-between gap-4">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-base font-semibold underline hover:text-emerald-200"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Consulta Instantânea */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-emerald-400" />
          <h2 className="text-xl font-bold text-primary-theme">
            Consulta Instantânea de Boleto
          </h2>
        </div>
        <p className="text-base text-secondary-theme">
          Cole a linha digitável (47 ou 48 dígitos) para identificar banco, vencimento, valor e
          verificar se já foi pago ou registrado no Hermes.
        </p>

        <input
          type="text"
          value={queryLine}
          onChange={(e) => setQueryLine(e.target.value)}
          placeholder="Ex.: 00190.00009 02759.299004 00000.000018 1 10000000015000"
          className="w-full px-4 py-3 rounded-xl border border-theme bg-transparent text-primary-theme text-base font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />

        {parsedQuery && !parsedQuery.valid && (
          <div className="rounded-xl p-4 border border-rose-500/30 bg-rose-500/10 text-rose-300 text-base flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{parsedQuery.error || 'Linha digitável inválida.'}</span>
          </div>
        )}

        {parsedQuery && parsedQuery.valid && paymentCheck && (
          <div className="rounded-2xl p-5 border border-theme bg-slate-900/40 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <div className="text-base text-secondary-theme">Banco Emissor</div>
                <div className="text-base font-bold text-primary-theme">
                  {parsedQuery.bankCode} — {parsedQuery.bankName}
                </div>
              </div>
              <div>
                <div className="text-base text-secondary-theme">Valor</div>
                <div className="text-base font-bold text-primary-theme">
                  {parsedQuery.amountCents > 0 ? formatBRL(parsedQuery.amountCents) : 'Valor livre'}
                </div>
              </div>
              <div>
                <div className="text-base text-secondary-theme">Vencimento</div>
                <div className="text-base font-bold text-primary-theme">
                  {parsedQuery.dueDate ? formatDateBR(parsedQuery.dueDate) : 'Sem vencimento'}
                </div>
              </div>
              <div>
                <div className="text-base text-secondary-theme">Status no Hermes</div>
                <div className="mt-0.5">
                  {paymentCheck.status === 'paid' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-base font-semibold">
                      <CheckCircle2 className="w-4 h-4" /> Já Pago
                    </span>
                  )}
                  {paymentCheck.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 text-amber-400 text-base font-semibold">
                      <Clock className="w-4 h-4" /> Em Aberto
                    </span>
                  )}
                  {paymentCheck.status === 'suspicious' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-base font-semibold">
                      <ShieldAlert className="w-4 h-4" /> Suspeito
                    </span>
                  )}
                  {paymentCheck.status === 'not_found' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-500/20 text-secondary-theme text-base font-semibold">
                      Não Registrado
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-theme">
              <p className="text-base text-secondary-theme">{paymentCheck.message}</p>
              {paymentCheck.status === 'not_found' && (
                <button
                  type="button"
                  onClick={() => openNewModalWithLine(queryLine)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base hover:bg-emerald-400 transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Registrar na Caixa DDA
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Em Aberto (DDA / Pagar)</div>
          <div className="text-2xl font-bold text-primary-theme mt-1">{kpis.pendingCount}</div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Total a Pagar</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {formatBRL(kpis.openCents)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Boletos Pagos</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{kpis.paidCount}</div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-base text-secondary-theme">Sinalizados Suspeitos</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{kpis.suspiciousCount}</div>
        </div>
      </div>

      {/* Lista Caixa DDA */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-primary-theme">
            Caixa DDA — Boletos do CNPJ ({filteredBoletos.length})
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar emissor, CNPJ ou linha..."
              className="px-3.5 py-2 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | BoletoStatus)}
              className="px-3.5 py-2 rounded-xl border border-theme bg-slate-900 text-primary-theme text-base"
            >
              <option value="all">Todos os status</option>
              <option value="pending">Pendente DDA</option>
              <option value="approved">No Contas a Pagar</option>
              <option value="paid">Pago</option>
              <option value="suspicious">Suspeito</option>
            </select>
          </div>
        </div>

        {filteredBoletos.length === 0 ? (
          <div className="text-center py-10 text-base text-secondary-theme">
            Nenhum boleto encontrado. Cole uma linha digitável acima ou clique em &quot;Registrar
            Boleto (DDA)&quot;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-theme text-base text-secondary-theme">
                  <th className="py-3 pr-4">Emissor / Banco</th>
                  <th className="py-3 pr-4">Vencimento</th>
                  <th className="py-3 pr-4">Valor</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredBoletos.map((b) => {
                  const meta = STATUS_META[b.status];
                  return (
                    <tr key={b.id} className="text-base">
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-primary-theme">{b.issuerName}</div>
                        <div className="text-base text-secondary-theme">
                          {b.issuerDocument ? `${b.issuerDocument} · ` : ''}
                          {b.bankCode} — {b.bankName}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-primary-theme">
                        {formatDateBR(b.dueDate)}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-primary-theme">
                        {formatBRL(b.amountCents)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex px-3 py-1 rounded-lg text-base font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          {!b.transactionId && b.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleSendToPayables(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 text-base font-semibold"
                            >
                              <Wallet className="w-4 h-4" />
                              Lançar a Pagar
                            </button>
                          )}
                          {b.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-base font-semibold"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Marcar Pago
                            </button>
                          )}
                          {b.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleMarkSuspicious(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-base font-semibold"
                            >
                              <ShieldAlert className="w-4 h-4" />
                              Suspeito
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteBoleto(b)}
                            aria-label="Excluir boleto"
                            className="inline-flex items-center p-2 rounded-lg text-secondary-theme hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Registro de Boleto */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBoleto}
            className="surface-card rounded-2xl p-6 w-full max-w-xl space-y-4 border border-theme"
          >
            <h3 className="text-xl font-bold text-primary-theme">
              Registrar Boleto na Caixa DDA
            </h3>

            <div>
              <label className="block text-base font-medium text-secondary-theme mb-1">
                Linha Digitável (opcional — preenche banco, valor e vencimento)
              </label>
              <input
                type="text"
                value={formLine}
                onChange={(e) => handleFormLineChange(e.target.value)}
                placeholder="47 ou 48 dígitos"
                className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-base font-medium text-secondary-theme mb-1">
                  Emissor / Beneficiário *
                </label>
                <input
                  type="text"
                  required
                  value={formIssuerName}
                  onChange={(e) => setFormIssuerName(e.target.value)}
                  placeholder="Ex.: Energia Elétrica S.A."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
                />
              </div>
              <div>
                <label className="block text-base font-medium text-secondary-theme mb-1">
                  CNPJ / CPF do Emissor
                </label>
                <input
                  type="text"
                  value={formIssuerDoc}
                  onChange={(e) => setFormIssuerDoc(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-base font-medium text-secondary-theme mb-1">
                  Vencimento *
                </label>
                <input
                  type="date"
                  required
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
                />
              </div>
              <div>
                <label className="block text-base font-medium text-secondary-theme mb-1">
                  Valor (R$) *
                </label>
                <input
                  type="text"
                  required
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  placeholder="0,00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
                />
              </div>
            </div>

            <div>
              <label className="block text-base font-medium text-secondary-theme mb-1">
                Observações
              </label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Ex.: Fatura mensal ou referência do pedido"
                className="w-full px-3.5 py-2.5 rounded-xl border border-theme bg-transparent text-primary-theme text-base"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-theme text-secondary-theme hover:text-primary-theme text-base font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base hover:bg-emerald-400"
              >
                Salvar Boleto
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
