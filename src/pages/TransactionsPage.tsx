import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard as CardIcon,
  Download,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Upload
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { downloadCsvBR, formatCentsForCsv } from '../lib/csvExport';
import { parseCsvTransactions, type CsvImportRow } from '../lib/csvImport';
import {
  addDaysISO,
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatDateBR,
  parseBRLInput,
  todayISO
} from '../lib/format';
import { Modal } from '../components/Modal';
import type { RecurrenceFrequency, Transaction, TransactionStatus, TransactionType } from '../types/finance';

export function TransactionsPage() {
  const { accounts, creditCards, categories, costCenters, transactions, partners, closedMonths } =
    useFinanceData();
  const attachments = useLiveQuery(() => db.attachments.toArray(), [], []);
  const closedSet = useMemo(() => new Set(closedMonths.map((c) => c.month)), [closedMonths]);
  const [lockError, setLockError] = useState<string | null>(null);

  const [monthFilter, setMonthFilter] = useState(currentMonthISO());
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [attachmentModalTx, setAttachmentModalTx] = useState<Transaction | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<CsvImportRow[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvAccountId, setCsvAccountId] = useState('');
  const [csvIncomeCatId, setCsvIncomeCatId] = useState('');
  const [csvExpenseCatId, setCsvExpenseCatId] = useState('');

  // Form state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [competenceDate, setCompetenceDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(todayISO());
  const [settled, setSettled] = useState(true);
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [creditCardId, setCreditCardId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [costCenterId, setCostCenterId] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [installments, setInstallments] = useState(1);
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('none');
  const [recurrenceCount, setRecurrenceCount] = useState(12);
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const cardMap = useMemo(() => new Map(creditCards.map((c) => [c.id, c])), [creditCards]);
  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const attCountByTx = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attachments) {
      map.set(a.transactionId, (map.get(a.transactionId) || 0) + 1);
    }
    return map;
  }, [attachments]);

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (monthFilter && !(t.settledDate || t.dueDate).startsWith(monthFilter)) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const catName = catMap.get(t.categoryId)?.name.toLowerCase() || '';
        if (!t.description.toLowerCase().includes(q) && !catName.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, monthFilter, typeFilter, statusFilter, search, catMap]);

  const openNewModal = () => {
    setEditingTxId(null);
    setTxType('expense');
    setDescription('');
    setAmountInput('');
    setCompetenceDate(todayISO());
    setDueDate(todayISO());
    setSettled(true);
    setAccountId(accounts[0]?.id || '');
    setDestinationAccountId(accounts[1]?.id || accounts[0]?.id || '');
    setCreditCardId('');
    setCategoryId(categories.find((c) => c.type === 'expense')?.id || categories[0]?.id || '');
    setCostCenterId(costCenters[0]?.id || '');
    setPartnerId('');
    setInstallments(1);
    setRecurrence('none');
    setRecurrenceCount(12);
    setNotes('');
    setPendingFiles([]);
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    const m = (tx.settledDate || tx.dueDate).slice(0, 7);
    if (closedSet.has(m)) {
      setLockError(`O mês ${m} está fechado e não permite edição.`);
      return;
    }
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setDescription(tx.description);
    setAmountInput((tx.amountCents / 100).toFixed(2).replace('.', ','));
    setCompetenceDate(tx.competenceDate);
    setDueDate(tx.dueDate);
    setSettled(tx.status === 'settled');
    setAccountId(tx.accountId);
    setDestinationAccountId(tx.destinationAccountId || '');
    setCreditCardId(tx.creditCardId || '');
    setCategoryId(tx.categoryId);
    setCostCenterId(tx.costCenterId || '');
    setPartnerId(tx.partnerId || '');
    setInstallments(1);
    setRecurrence('none');
    setNotes(tx.notes || '');
    setPendingFiles([]);
    setModalOpen(true);
  };

  const computeInvoiceMonth = (dateIso: string, cardId: string): string | null => {
    if (!cardId) return null;
    const card = cardMap.get(cardId);
    if (!card) return dateIso.slice(0, 7);
    const day = Number(dateIso.slice(8, 10));
    if (day >= card.closingDay) {
      return addMonthsISO(dateIso, 1).slice(0, 7);
    }
    return dateIso.slice(0, 7);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalCents = parseBRLInput(amountInput);
    if (!description.trim() || totalCents <= 0) return;

    const targetMonth = dueDate.slice(0, 7);
    if (closedSet.has(targetMonth)) {
      setLockError(`O mês ${targetMonth} está fechado. Peça ao Admin para reabrir antes de lançar.`);
      setModalOpen(false);
      return;
    }

    const now = new Date().toISOString();
    const chosenAccountId = accountId || accounts[0]?.id || '';
    const chosenCategoryId =
      txType === 'transfer'
        ? categories.find((c) => c.dreGroup === 'transferencia')?.id || categories[0]?.id || ''
        : categoryId;

    if (editingTxId) {
      const isSettled = settled && !creditCardId;
      await db.transactions.update(editingTxId, {
        type: txType,
        status: isSettled ? 'settled' : 'pending',
        description: description.trim(),
        amountCents: totalCents,
        competenceDate,
        dueDate,
        settledDate: isSettled ? dueDate : null,
        accountId: chosenAccountId,
        destinationAccountId: txType === 'transfer' ? destinationAccountId : null,
        creditCardId: creditCardId || null,
        invoiceMonth: creditCardId ? computeInvoiceMonth(dueDate, creditCardId) : null,
        categoryId: chosenCategoryId,
        costCenterId: costCenterId || null,
        partnerId: partnerId || null,
        notes: notes.trim() || undefined,
        updatedAt: now
      });
      setModalOpen(false);
      return;
    }

    const toInsert: Transaction[] = [];

    if (installments > 1 && txType !== 'transfer') {
      const groupId = crypto.randomUUID();
      const baseCents = Math.floor(totalCents / installments);
      const remainder = totalCents - baseCents * installments;

      for (let i = 0; i < installments; i++) {
        const instDue = addMonthsISO(dueDate, i);
        const instComp = addMonthsISO(competenceDate, i);
        const isFirstSettled = i === 0 && settled && !creditCardId;
        toInsert.push({
          id: crypto.randomUUID(),
          type: txType,
          status: isFirstSettled ? 'settled' : 'pending',
          description: `${description.trim()} (${i + 1}/${installments})`,
          amountCents: i === 0 ? baseCents + remainder : baseCents,
          competenceDate: instComp,
          dueDate: instDue,
          settledDate: isFirstSettled ? instDue : null,
          accountId: chosenAccountId,
          creditCardId: creditCardId || null,
          invoiceMonth: creditCardId ? computeInvoiceMonth(instDue, creditCardId) : null,
          categoryId: chosenCategoryId,
          costCenterId: costCenterId || null,
          partnerId: partnerId || null,
          installmentGroupId: groupId,
          installmentNumber: i + 1,
          installmentTotal: installments,
          recurrenceFrequency: 'none',
          notes: notes.trim() || undefined,
          createdAt: now,
          updatedAt: now
        });
      }
    } else if (recurrence !== 'none' && txType !== 'transfer') {
      const groupId = crypto.randomUUID();
      const count = Math.max(2, Math.min(recurrenceCount, 36));
      for (let i = 0; i < count; i++) {
        const nextDate =
          recurrence === 'weekly'
            ? addDaysISO(dueDate, i * 7)
            : recurrence === 'monthly'
              ? addMonthsISO(dueDate, i)
              : addMonthsISO(dueDate, i * 12);
        const isFirstSettled = i === 0 && settled && !creditCardId;
        toInsert.push({
          id: crypto.randomUUID(),
          type: txType,
          status: isFirstSettled ? 'settled' : 'pending',
          description: description.trim(),
          amountCents: totalCents,
          competenceDate: nextDate,
          dueDate: nextDate,
          settledDate: isFirstSettled ? nextDate : null,
          accountId: chosenAccountId,
          creditCardId: creditCardId || null,
          invoiceMonth: creditCardId ? computeInvoiceMonth(nextDate, creditCardId) : null,
          categoryId: chosenCategoryId,
          costCenterId: costCenterId || null,
          partnerId: partnerId || null,
          recurrenceFrequency: recurrence,
          recurrenceGroupId: groupId,
          notes: notes.trim() || undefined,
          createdAt: now,
          updatedAt: now
        });
      }
    } else {
      const isSettled = settled && !creditCardId;
      toInsert.push({
        id: crypto.randomUUID(),
        type: txType,
        status: isSettled ? 'settled' : 'pending',
        description: description.trim(),
        amountCents: totalCents,
        competenceDate,
        dueDate,
        settledDate: isSettled ? dueDate : null,
        accountId: chosenAccountId,
        destinationAccountId: txType === 'transfer' ? destinationAccountId : null,
        creditCardId: creditCardId || null,
        invoiceMonth: creditCardId ? computeInvoiceMonth(dueDate, creditCardId) : null,
        categoryId: chosenCategoryId,
        costCenterId: costCenterId || null,
        partnerId: partnerId || null,
        recurrenceFrequency: 'none',
        notes: notes.trim() || undefined,
        createdAt: now,
        updatedAt: now
      });
    }

    await db.transactions.bulkPut(toInsert);

    if (pendingFiles.length > 0 && toInsert[0]) {
      const firstId = toInsert[0].id;
      await db.attachments.bulkPut(
        pendingFiles.map((file) => ({
          id: crypto.randomUUID(),
          transactionId: firstId,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          blob: file,
          createdAt: now
        }))
      );
    }

    setModalOpen(false);
  };

  const handleSettle = async (tx: Transaction) => {
    const m = (tx.settledDate || tx.dueDate).slice(0, 7);
    if (closedSet.has(m) || closedSet.has(todayISO().slice(0, 7))) {
      setLockError('Não é possível dar baixa em um mês fechado.');
      return;
    }
    await db.transactions.update(tx.id, {
      status: 'settled',
      settledDate: todayISO(),
      updatedAt: new Date().toISOString()
    });
  };

  const handleDelete = async (tx: Transaction) => {
    const m = (tx.settledDate || tx.dueDate).slice(0, 7);
    if (closedSet.has(m)) {
      setLockError(`O mês ${m} está fechado e não permite exclusão.`);
      return;
    }
    await db.transactions.delete(tx.id);
    await db.attachments.where('transactionId').equals(tx.id).delete();
  };

  const handleExportCsv = () => {
    downloadCsvBR(
      `hermes-lancamentos-${monthFilter || 'todos'}.csv`,
      ['Data', 'Competência', 'Tipo', 'Descrição', 'Parceiro', 'Categoria', 'Conta', 'Status', 'Valor'],
      filtered.map((tx) => [
        formatDateBR(tx.settledDate || tx.dueDate),
        formatDateBR(tx.competenceDate),
        tx.type === 'income' ? 'Entrada' : tx.type === 'expense' ? 'Saída' : 'Transferência',
        tx.description,
        tx.partnerId ? partnerMap.get(tx.partnerId)?.name || '' : '',
        catMap.get(tx.categoryId)?.name || '',
        accMap.get(tx.accountId)?.name || '',
        tx.status === 'settled' ? 'Realizado' : 'Previsto',
        formatCentsForCsv(tx.type === 'expense' ? -tx.amountCents : tx.amountCents)
      ])
    );
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseCsvTransactions(text);
    setCsvRows(res.rows);
    setCsvErrors(res.errors);
    setCsvAccountId(accounts[0]?.id || '');
    setCsvIncomeCatId(categories.find((c) => c.type === 'income')?.id || categories[0]?.id || '');
    setCsvExpenseCatId(categories.find((c) => c.type === 'expense')?.id || categories[0]?.id || '');
    setCsvModalOpen(true);
    e.target.value = '';
  };

  const handleConfirmCsvImport = async () => {
    if (csvRows.length === 0) return;
    for (const r of csvRows) {
      if (closedSet.has(r.date.slice(0, 7))) {
        setLockError(`Importação CSV bloqueada: o mês ${r.date.slice(0, 7)} está fechado.`);
        setCsvModalOpen(false);
        return;
      }
    }
    const now = new Date().toISOString();
    await db.transactions.bulkPut(
      csvRows.map((r) => ({
        id: crypto.randomUUID(),
        type: r.type,
        status: r.status,
        description: r.description,
        amountCents: r.amountCents,
        competenceDate: r.date,
        dueDate: r.date,
        settledDate: r.status === 'settled' ? r.date : null,
        accountId: csvAccountId || accounts[0]?.id || '',
        categoryId: r.type === 'income' ? csvIncomeCatId : csvExpenseCatId,
        createdAt: now,
        updatedAt: now
      }))
    );
    setCsvModalOpen(false);
    setCsvRows([]);
  };

  const handleDownloadAttachment = (att: { fileName: string; blob: Blob }) => {
    const url = URL.createObjectURL(att.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = att.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.status === 'cancelled' || t.type === 'transfer') continue;
      if (t.type === 'income') income += t.amountCents;
      else expense += t.amountCents;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value="all">Todos os tipos</option>
            <option value="income">Entradas</option>
            <option value="expense">Saídas</option>
            <option value="transfer">Transferências</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value="all">Todos os status</option>
            <option value="settled">Realizado (Pago/Recebido)</option>
            <option value="pending">Previsto (Em aberto)</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar descrição ou categoria..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="surface-elevated rounded-xl pl-8 pr-3 py-2 text-base text-primary-theme w-56"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3.5 py-2.5">
            <Upload className="w-4 h-4" />
            Importar CSV
            <input type="file" accept=".csv,.txt" onChange={(e) => void handleCsvFileSelect(e)} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold text-base px-3.5 py-2.5"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </div>

      {lockError && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center justify-between gap-3 text-base text-amber-300">
          <span className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400" />
            {lockError}
          </span>
          <button type="button" onClick={() => setLockError(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-base text-secondary-theme">Entradas filtradas</span>
          <span className="text-base font-bold text-emerald-400">{formatBRL(totals.income)}</span>
        </div>
        <div className="surface-card rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-base text-secondary-theme">Saídas filtradas</span>
          <span className="text-base font-bold text-rose-400">{formatBRL(totals.expense)}</span>
        </div>
        <div className="surface-card rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-base text-secondary-theme">Saldo líquido</span>
          <span
            className={`text-base font-bold ${
              totals.net >= 0 ? 'text-cyan-400' : 'text-rose-400'
            }`}
          >
            {formatBRL(totals.net)}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-theme text-base uppercase tracking-wider text-muted-theme">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Descrição</th>
                <th className="py-3 px-4">Categoria</th>
                <th className="py-3 px-4">Conta / Cartão</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40 text-base">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-secondary-theme">
                    Nenhum lançamento encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const cat = catMap.get(tx.categoryId);
                  const acc = accMap.get(tx.accountId);
                  const card = tx.creditCardId ? cardMap.get(tx.creditCardId) : undefined;
                  const attCount = attCountByTx.get(tx.id) || 0;

                  return (
                    <tr key={tx.id} className="hover:bg-slate-800/20 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-secondary-theme">
                        <div>{formatDateBR(tx.settledDate || tx.dueDate)}</div>
                        {tx.competenceDate !== (tx.settledDate || tx.dueDate) && (
                          <div className="text-base text-muted-theme">
                            Comp: {formatDateBR(tx.competenceDate)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-primary-theme flex items-center gap-1.5">
                          <span>{tx.description}</span>
                          {tx.recurrenceFrequency && tx.recurrenceFrequency !== 'none' && (
                            <Repeat className="w-3 h-3 text-cyan-400" />
                          )}
                        </div>
                        {tx.partnerId && partnerMap.get(tx.partnerId) && (
                          <div className="text-muted-theme">
                            {partnerMap.get(tx.partnerId)?.name}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 text-secondary-theme">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: cat?.color || '#64748b' }}
                          />
                          {cat?.name || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {card ? (
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <CardIcon className="w-3.5 h-3.5" />
                            {card.name} ({tx.invoiceMonth})
                          </span>
                        ) : tx.type === 'transfer' ? (
                          `${acc?.name || '—'} → ${accMap.get(tx.destinationAccountId || '')?.name || '—'}`
                        ) : (
                          acc?.name || '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-base font-medium ${
                            tx.status === 'settled'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {tx.status === 'settled' ? 'Realizado' : 'Previsto'}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-400'
                            : tx.type === 'expense'
                              ? 'text-rose-400'
                              : 'text-cyan-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatBRL(tx.amountCents)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {tx.status === 'pending' && !tx.creditCardId && (
                            <button
                              type="button"
                              onClick={() => void handleSettle(tx)}
                              title="Dar baixa"
                              className="p-1.5 rounded-lg text-secondary-theme hover:text-emerald-400 hover:bg-emerald-500/10"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {attCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setAttachmentModalTx(tx)}
                              title={`${attCount} anexo(s)`}
                              className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10 inline-flex items-center gap-0.5"
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              <span className="text-base">{attCount}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            title="Editar"
                            className="p-1.5 rounded-lg text-secondary-theme hover:text-cyan-400 hover:bg-cyan-500/10"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(tx)}
                            title="Excluir"
                            className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400 hover:bg-rose-500/10"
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

      {/* New / Edit Transaction Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTxId ? 'Editar Lançamento' : 'Novo Lançamento'}
        subtitle="Suporta regime de caixa/competência, parcelamento, recorrência e anexos."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-3 gap-2">
            {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTxType(t);
                  if (t === 'income') {
                    setCategoryId(categories.find((c) => c.type === 'income')?.id || '');
                    setCreditCardId('');
                  } else if (t === 'expense') {
                    setCategoryId(categories.find((c) => c.type === 'expense')?.id || '');
                  }
                }}
                className={`py-2 rounded-xl font-semibold border transition-colors ${
                  txType === t
                    ? t === 'income'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-400'
                      : t === 'expense'
                        ? 'bg-rose-500/15 border-rose-500 text-rose-400'
                        : 'bg-cyan-500/15 border-cyan-500 text-cyan-400'
                    : 'surface-elevated text-secondary-theme'
                }`}
              >
                {t === 'income' ? 'Entrada' : t === 'expense' ? 'Saída' : 'Transferência'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Descrição</label>
              <input
                required
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Pagamento Fornecedor, Mensalidade Cliente..."
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Valor Total (R$)</label>
              <input
                required
                type="text"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="1500,00"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">
                {txType === 'transfer' ? 'Conta Origem' : 'Conta Bancária'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            {txType === 'transfer' ? (
              <div className="sm:col-span-2">
                <label className="block text-secondary-theme mb-1">Conta Destino</label>
                <select
                  value={destinationAccountId}
                  onChange={(e) => setDestinationAccountId(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-secondary-theme mb-1">Categoria (DRE)</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  >
                    {categories
                      .filter((c) => c.dreGroup !== 'transferencia' && (c.type === txType || c.type === 'both'))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-secondary-theme mb-1">Centro de Custo</label>
                  <select
                    value={costCenterId}
                    onChange={(e) => setCostCenterId(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="">Nenhum</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} — {cc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-secondary-theme mb-1">
                    Cliente / Fornecedor (opcional)
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="">Sem parceiro vinculado</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {txType === 'expense' && creditCards.length > 0 && (
              <div className="sm:col-span-2">
                <label className="block text-secondary-theme mb-1">
                  Cartão de Crédito (opcional — agrupa na fatura)
                </label>
                <select
                  value={creditCardId}
                  onChange={(e) => setCreditCardId(e.target.value)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="">Não usar cartão (débito direto na conta)</option>
                  {creditCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Fecha dia {c.closingDay}, vence dia {c.dueDay})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-secondary-theme mb-1">Data de Vencimento</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Data de Competência (DRE)</label>
              <input
                type="date"
                value={competenceDate}
                onChange={(e) => setCompetenceDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            {txType !== 'transfer' && !editingTxId && (
              <>
                <div>
                  <label className="block text-secondary-theme mb-1">Parcelas</label>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={installments}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 1;
                      setInstallments(val);
                      if (val > 1) setRecurrence('none');
                    }}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>

                <div>
                  <label className="block text-secondary-theme mb-1">Recorrência</label>
                  <select
                    value={recurrence}
                    disabled={installments > 1}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-50"
                  >
                    <option value="none">Não recorrente</option>
                    <option value="weekly">Semanal</option>
                    <option value="monthly">Mensal</option>
                    <option value="yearly">Anual</option>
                  </select>
                </div>

                {recurrence !== 'none' && (
                  <div className="sm:col-span-2">
                    <label className="block text-secondary-theme mb-1">
                      Quantidade de repetições a gerar
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={36}
                      value={recurrenceCount}
                      onChange={(e) => setRecurrenceCount(Number(e.target.value) || 12)}
                      className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                )}
              </>
            )}

            {!creditCardId && (
              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <input
                  id="settled-check"
                  type="checkbox"
                  checked={settled}
                  onChange={(e) => setSettled(e.target.checked)}
                  className="rounded"
                />
                <label htmlFor="settled-check" className="text-primary-theme">
                  Já pago / recebido (liquidar na data de vencimento)
                </label>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">
                Anexos (comprovantes, boletos, NF)
              </label>
              <input
                type="file"
                multiple
                onChange={(e) => setPendingFiles(Array.from(e.target.files || []))}
                className="w-full text-secondary-theme file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-primary-theme"
              />
            </div>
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
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Lançamento
            </button>
          </div>
        </form>
      </Modal>

      {/* Attachments Modal */}
      <Modal
        open={Boolean(attachmentModalTx)}
        onClose={() => setAttachmentModalTx(null)}
        title="Anexos do Lançamento"
        subtitle={attachmentModalTx?.description}
      >
        <div className="space-y-2">
          {attachments
            .filter((a) => a.transactionId === attachmentModalTx?.id)
            .map((att) => (
              <div
                key={att.id}
                className="surface-elevated rounded-xl p-3 flex items-center justify-between gap-3 text-base"
              >
                <div>
                  <p className="font-medium text-primary-theme">{att.fileName}</p>
                  <p className="text-muted-theme">{(att.size / 1024).toFixed(1)} KB</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(att)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 font-medium"
                >
                  Baixar
                </button>
              </div>
            ))}
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Importar Histórico via CSV"
        subtitle={`${csvRows.length} lançamento(s) válido(s) prontos para importar.`}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-base">
          {csvErrors.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300 space-y-1 max-h-28 overflow-y-auto">
              {csvErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Conta Destino</label>
              <select
                value={csvAccountId}
                onChange={(e) => setCsvAccountId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Categoria Entradas</label>
              <select
                value={csvIncomeCatId}
                onChange={(e) => setCsvIncomeCatId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {categories
                  .filter((c) => c.type === 'income' || c.type === 'both')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Categoria Saídas</label>
              <select
                value={csvExpenseCatId}
                onChange={(e) => setCsvExpenseCatId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {categories
                  .filter((c) => c.type === 'expense' || c.type === 'both')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto surface-elevated rounded-xl p-3 space-y-1.5">
            {csvRows.slice(0, 20).map((r) => (
              <div key={r.lineNumber} className="flex items-center justify-between gap-2">
                <span className="text-secondary-theme truncate">
                  {formatDateBR(r.date)} — {r.description}
                </span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    r.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {r.type === 'income' ? '+' : '-'}
                  {formatBRL(r.amountCents)}
                </span>
              </div>
            ))}
            {csvRows.length > 20 && (
              <p className="text-muted-theme">...e mais {csvRows.length - 20} lançamento(s).</p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCsvModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={csvRows.length === 0}
              onClick={() => void handleConfirmCsvImport()}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold disabled:opacity-50"
            >
              Importar {csvRows.length} Lançamento(s)
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
