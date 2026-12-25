import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Plus, Target, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeAgingReport } from '../lib/mpmeAnalytics';
import {
  addMonthsISO,
  currentMonthISO,
  formatBRL,
  formatDateBR,
  formatMonthBR,
  formatPercent,
  parseBRLInput,
  todayISO
} from '../lib/format';
import { Modal } from '../components/Modal';

export function BudgetPage() {
  const { categories, costCenters, budgets, transactions, partners } = useFinanceData();
  const [subTab, setSubTab] = useState<'budget' | 'aging'>('budget');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [modalOpen, setModalOpen] = useState(false);

  // Budget form
  const [categoryId, setCategoryId] = useState('');
  const [costCenterId, setCostCenterId] = useState('');
  const [targetInput, setTargetInput] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const ccMap = useMemo(() => new Map(costCenters.map((c) => [c.id, c])), [costCenters]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month === selectedMonth),
    [budgets, selectedMonth]
  );

  const realizedByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status === 'cancelled' || tx.type === 'transfer') continue;
      if (!tx.competenceDate.startsWith(selectedMonth)) continue;
      const keyAll = `${tx.categoryId}__`;
      map.set(keyAll, (map.get(keyAll) || 0) + tx.amountCents);
      if (tx.costCenterId) {
        const keyCc = `${tx.categoryId}__${tx.costCenterId}`;
        map.set(keyCc, (map.get(keyCc) || 0) + tx.amountCents);
      }
    }
    return map;
  }, [transactions, selectedMonth]);

  const aging = useMemo(
    () => computeAgingReport(transactions, partners, todayISO()),
    [transactions, partners]
  );

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseBRLInput(targetInput);
    if (!categoryId || targetCents <= 0) return;
    const now = new Date().toISOString();
    await db.budgets.put({
      id: crypto.randomUUID(),
      month: selectedMonth,
      categoryId,
      costCenterId: costCenterId || null,
      targetCents,
      createdAt: now,
      updatedAt: now
    });
    setTargetInput('');
    setModalOpen(false);
  };

  const handleReplicatePreviousMonth = async () => {
    const prevMonth = addMonthsISO(`${selectedMonth}-01`, -1).slice(0, 7);
    const prevItems = budgets.filter((b) => b.month === prevMonth);
    if (prevItems.length === 0) return;
    const now = new Date().toISOString();
    await db.budgets.bulkPut(
      prevItems.map((item) => ({
        id: crypto.randomUUID(),
        month: selectedMonth,
        categoryId: item.categoryId,
        costCenterId: item.costCenterId || null,
        targetCents: item.targetCents,
        createdAt: now,
        updatedAt: now
      }))
    );
  };

  const handleSettleOverdue = async (id: string) => {
    await db.transactions.update(id, {
      status: 'settled',
      settledDate: todayISO(),
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('budget')}
            className={`px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
              subTab === 'budget'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Orçamento (Metas vs Realizado)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('aging')}
            className={`px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
              subTab === 'aging'
                ? 'bg-rose-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Inadimplência &amp; Aging
          </button>
        </div>

        {subTab === 'budget' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
            />
            <button
              type="button"
              onClick={() => void handleReplicatePreviousMonth()}
              className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3.5 py-2"
            >
              <Copy className="w-4 h-4" />
              Replicar mês anterior
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryId(categories.find((c) => c.dreGroup !== 'transferencia')?.id || '');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2"
            >
              <Plus className="w-4 h-4" />
              Nova Meta / Teto
            </button>
          </div>
        )}
      </div>

      {subTab === 'budget' ? (
        <div className="space-y-3">
          {monthBudgets.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-base text-secondary-theme">
              <Target className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
              Nenhuma meta definida para {formatMonthBR(selectedMonth)}. Crie uma meta de receita ou
              teto de despesa por categoria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {monthBudgets.map((b) => {
                const cat = catMap.get(b.categoryId);
                const cc = b.costCenterId ? ccMap.get(b.costCenterId) : undefined;
                const realized = realizedByKey.get(`${b.categoryId}__${b.costCenterId || ''}`) || 0;
                const pct = b.targetCents > 0 ? realized / b.targetCents : 0;
                const isExpense = cat?.type === 'expense';
                const isOver = isExpense ? pct > 1 : pct < 0.7;

                return (
                  <div key={b.id} className="surface-card rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-primary-theme">
                          {cat?.name || 'Categoria'}
                        </p>
                        <p className="text-base text-muted-theme">
                          {cc ? `Centro de Custo: ${cc.name}` : 'Todos os centros de custo'} •{' '}
                          {isExpense ? 'Teto de Despesa' : 'Meta de Receita'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void db.budgets.delete(b.id)}
                        className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-base">
                      <span className={isOver ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                        Realizado: {formatBRL(realized)}
                      </span>
                      <span className="text-secondary-theme">
                        Orçado: {formatBRL(b.targetCents)} ({formatPercent(pct, 1)})
                      </span>
                    </div>

                    <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isExpense
                            ? pct > 1
                              ? 'bg-rose-500'
                              : pct > 0.85
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            : pct >= 1
                              ? 'bg-emerald-500'
                              : 'bg-cyan-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Aging Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <p className="text-base text-secondary-theme">A Receber Vencido</p>
              <p className="text-2xl font-bold text-rose-400 mt-1">
                {formatBRL(aging.totalOverdueReceivableCents)}
              </p>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <p className="text-base text-secondary-theme">Taxa de Inadimplência</p>
              <p className="text-2xl font-bold text-amber-400 mt-1">
                {formatPercent(aging.defaultRate)}
              </p>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <p className="text-base text-secondary-theme">A Pagar Vencido</p>
              <p className="text-2xl font-bold text-primary-theme mt-1">
                {formatBRL(aging.totalOverduePayableCents)}
              </p>
            </div>
          </div>

          {/* Aging Buckets */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {aging.buckets.map((bucket) => (
              <div key={bucket.label} className="surface-card rounded-2xl p-4 space-y-2">
                <p className="text-base font-bold text-primary-theme">{bucket.label} de atraso</p>
                <div className="text-base">
                  <span className="text-emerald-400 block">
                    Receber ({bucket.receivableCount}): {formatBRL(bucket.receivableCents)}
                  </span>
                  <span className="text-rose-400 block">
                    Pagar ({bucket.payableCount}): {formatBRL(bucket.payableCents)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Overdue List */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-theme flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-400" />
              <h3 className="text-base font-semibold text-primary-theme">
                Títulos Vencidos em Aberto
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-base">
                <thead>
                  <tr className="border-b border-theme uppercase text-muted-theme">
                    <th className="py-3 px-4">Vencimento</th>
                    <th className="py-3 px-4">Atraso</th>
                    <th className="py-3 px-4">Descrição / Parceiro</th>
                    <th className="py-3 px-4 text-right">Valor</th>
                    <th className="py-3 px-4 text-right">Baixa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {aging.overdueTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-secondary-theme">
                        Nenhum título vencido em aberto.
                      </td>
                    </tr>
                  ) : (
                    aging.overdueTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 px-4 text-secondary-theme">{formatDateBR(tx.dueDate)}</td>
                        <td className="py-3 px-4 text-rose-400 font-semibold">
                          {tx.overdueDays} dia(s)
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-primary-theme">{tx.description}</p>
                          {tx.partnerName && (
                            <p className="text-muted-theme">{tx.partnerName}</p>
                          )}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatBRL(tx.amountCents)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleSettleOverdue(tx.id)}
                            className="p-1.5 rounded-lg text-secondary-theme hover:text-emerald-400"
                            title="Dar baixa hoje"
                          >
                            <CheckCircle2 className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nova Meta / Teto Mensal">
        <form onSubmit={(e) => void handleSaveBudget(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Categoria (DRE)</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {categories
                .filter((c) => c.dreGroup !== 'transferencia')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Centro de Custo (opcional)</label>
            <select
              value={costCenterId}
              onChange={(e) => setCostCenterId(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value="">Todos</option>
              {costCenters.map((cc) => (
                <option key={cc.id} value={cc.id}>
                  {cc.code} — {cc.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Valor Orçado / Meta (R$)</label>
            <input
              required
              type="text"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="5000,00"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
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
              Salvar Meta
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
