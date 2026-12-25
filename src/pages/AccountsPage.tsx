import React, { useState } from 'react';
import { CreditCard as CardIcon, Landmark, Pencil, Plus, CheckCircle2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeAccountBalanceCents } from '../lib/cashflow';
import { currentMonthISO, formatBRL, formatMonthBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { AccountType } from '../types/finance';

export function AccountsPage() {
  const { accounts, creditCards, transactions, categories } = useFinanceData();
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [invoiceMonth, setInvoiceMonth] = useState(currentMonthISO());

  // Account form
  const [accName, setAccName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [initialBalance, setInitialBalance] = useState('0,00');

  // Card form
  const [cardName, setCardName] = useState('');
  const [cardBrand, setCardBrand] = useState('Mastercard');
  const [cardLimit, setCardLimit] = useState('10000,00');
  const [closingDay, setClosingDay] = useState(25);
  const [dueDay, setDueDay] = useState(5);
  const [cardAccountId, setCardAccountId] = useState('');

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const now = new Date().toISOString();
    if (editingAccountId) {
      await db.accounts.update(editingAccountId, {
        name: accName.trim(),
        bankName: bankName.trim() || accName.trim(),
        type: accType,
        initialBalanceCents: parseBRLInput(initialBalance),
        updatedAt: now
      });
    } else {
      await db.accounts.put({
        id: crypto.randomUUID(),
        name: accName.trim(),
        bankName: bankName.trim() || accName.trim(),
        type: accType,
        initialBalanceCents: parseBRLInput(initialBalance),
        active: true,
        createdAt: now,
        updatedAt: now
      });
    }
    setEditingAccountId(null);
    setAccName('');
    setBankName('');
    setInitialBalance('0,00');
    setAccModalOpen(false);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) return;
    const now = new Date().toISOString();
    await db.creditCards.put({
      id: crypto.randomUUID(),
      name: cardName.trim(),
      brand: cardBrand.trim() || 'Visa',
      limitCents: parseBRLInput(cardLimit),
      closingDay,
      dueDay,
      accountId: cardAccountId || accounts[0]?.id || '',
      active: true,
      createdAt: now,
      updatedAt: now
    });
    setCardName('');
    setCardModalOpen(false);
  };

  const handlePayInvoice = async (cardId: string, cardNameLabel: string, totalCents: number, linkedAccountId: string) => {
    if (totalCents <= 0) return;
    const now = new Date().toISOString();
    const today = todayISO();
    const invoiceTxs = transactions.filter(
      (t) => t.creditCardId === cardId && t.invoiceMonth === invoiceMonth && t.status === 'pending'
    );

    await db.transaction('rw', db.transactions, async () => {
      for (const tx of invoiceTxs) {
        await db.transactions.update(tx.id, {
          status: 'settled',
          settledDate: today,
          updatedAt: now
        });
      }

      const catId = categories.find((c) => c.dreGroup === 'transferencia')?.id || categories[0]?.id || '';
      await db.transactions.put({
        id: crypto.randomUUID(),
        type: 'expense',
        status: 'settled',
        description: `Pagamento Fatura ${cardNameLabel} (${formatMonthBR(invoiceMonth)})`,
        amountCents: totalCents,
        competenceDate: today,
        dueDate: today,
        settledDate: today,
        accountId: linkedAccountId,
        categoryId: catId,
        createdAt: now,
        updatedAt: now
      });
    });
  };

  return (
    <div className="space-y-6">
      {/* Bank Accounts */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-400" />
            Contas Bancárias
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditingAccountId(null);
              setAccName('');
              setBankName('');
              setAccType('checking');
              setInitialBalance('0,00');
              setAccModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-3.5 py-2"
          >
            <Plus className="w-4 h-4" />
            Nova Conta
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const bal = computeAccountBalanceCents(acc, transactions);
            return (
              <div key={acc.id} className="surface-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="text-base font-medium text-secondary-theme">{acc.bankName}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base uppercase px-2 py-0.5 rounded-full surface-elevated text-muted-theme">
                      {acc.type === 'checking'
                        ? 'Corrente'
                        : acc.type === 'savings'
                          ? 'Poupança'
                          : acc.type === 'cash'
                            ? 'Caixa'
                            : 'Investimento'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAccountId(acc.id);
                        setAccName(acc.name);
                        setBankName(acc.bankName);
                        setAccType(acc.type);
                        setInitialBalance((acc.initialBalanceCents / 100).toFixed(2).replace('.', ','));
                        setAccModalOpen(true);
                      }}
                      className="p-1 rounded-lg text-secondary-theme hover:text-cyan-400"
                      title="Editar conta"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-base font-semibold text-primary-theme mt-1">{acc.name}</p>
                <p
                  className={`text-2xl font-bold mt-3 ${
                    bal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatBRL(bal)}
                </p>
                <p className="text-base text-muted-theme mt-1">
                  Saldo inicial: {formatBRL(acc.initialBalanceCents)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Credit Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <CardIcon className="w-4 h-4 text-amber-400" />
              Cartões de Crédito &amp; Faturas
            </h3>
            <input
              type="month"
              value={invoiceMonth}
              onChange={(e) => setInvoiceMonth(e.target.value)}
              className="surface-elevated rounded-xl px-3 py-1.5 text-base text-primary-theme"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCardAccountId(accounts[0]?.id || '');
              setCardModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated hover:border-amber-500/40 text-amber-400 font-semibold text-base px-3.5 py-2"
          >
            <Plus className="w-4 h-4" />
            Novo Cartão
          </button>
        </div>

        {creditCards.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-center text-base text-muted-theme">
            Nenhum cartão de crédito cadastrado.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {creditCards.map((card) => {
              const invoiceTxs = transactions.filter(
                (t) =>
                  t.creditCardId === card.id &&
                  t.invoiceMonth === invoiceMonth &&
                  t.status !== 'cancelled'
              );
              const pendingTotal = invoiceTxs
                .filter((t) => t.status === 'pending')
                .reduce((s, t) => s + t.amountCents, 0);
              const totalInvoice = invoiceTxs.reduce((s, t) => s + t.amountCents, 0);

              return (
                <div key={card.id} className="surface-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-base font-semibold text-primary-theme">{card.name}</p>
                      <p className="text-base text-muted-theme">
                        {card.brand} • Fecha dia {card.closingDay} • Vence dia {card.dueDay}
                      </p>
                    </div>
                    <span className="text-base text-secondary-theme">
                      Limite: {formatBRL(card.limitCents)}
                    </span>
                  </div>

                  <div className="surface-elevated rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <p className="text-base text-muted-theme">
                        Fatura {formatMonthBR(invoiceMonth)} ({invoiceTxs.length} compras)
                      </p>
                      <p className="text-xl font-bold text-amber-400">{formatBRL(totalInvoice)}</p>
                    </div>

                    {pendingTotal > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          void handlePayInvoice(card.id, card.name, pendingTotal, card.accountId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-3.5 py-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Pagar Fatura
                      </button>
                    ) : totalInvoice > 0 ? (
                      <span className="text-base font-semibold text-emerald-400">Fatura Paga</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* New / Edit Account Modal */}
      <Modal
        open={accModalOpen}
        onClose={() => setAccModalOpen(false)}
        title={editingAccountId ? 'Editar Conta Bancária' : 'Nova Conta Bancária'}
      >
        <form onSubmit={(e) => void handleSaveAccount(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Nome da Conta</label>
            <input
              required
              type="text"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Ex: Itaú Empresas"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Banco</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Ex: Itaú, Nubank, Inter"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Tipo</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="checking">Conta Corrente</option>
                <option value="savings">Poupança</option>
                <option value="investment">Investimento</option>
                <option value="cash">Caixa Físico</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Saldo Inicial (R$)</label>
            <input
              type="text"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAccModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Conta
            </button>
          </div>
        </form>
      </Modal>

      {/* New Credit Card Modal */}
      <Modal open={cardModalOpen} onClose={() => setCardModalOpen(false)} title="Novo Cartão de Crédito">
        <form onSubmit={(e) => void handleSaveCard(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Nome do Cartão</label>
              <input
                required
                type="text"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder="Ex: Nubank Corporativo"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Bandeira</label>
              <input
                type="text"
                value={cardBrand}
                onChange={(e) => setCardBrand(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Dia de Fechamento</label>
              <input
                type="number"
                min={1}
                max={31}
                value={closingDay}
                onChange={(e) => setClosingDay(Number(e.target.value) || 25)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Dia de Vencimento</label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(Number(e.target.value) || 5)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Limite (R$)</label>
              <input
                type="text"
                value={cardLimit}
                onChange={(e) => setCardLimit(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Conta para Pagamento</label>
              <select
                value={cardAccountId}
                onChange={(e) => setCardAccountId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCardModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Cartão
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
