import React, { useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  GitMerge,
  Plus,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  Wand2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { buildDemoOfxContent } from '../lib/demoSeed';
import { decodeOfxBuffer, parseOfxContent, type ParsedOfx } from '../lib/ofxParser';
import { matchOfxTransactions, type ReconciliationCandidate } from '../lib/reconciliation';
import { matchOfxRule } from '../lib/ofxRules';
import { formatBRL, formatDateBR } from '../lib/format';
import type { Transaction } from '../types/finance';

interface RowActionState {
  mode: 'match' | 'create' | 'transfer' | 'ignore';
  categoryId: string;
  destinationAccountId: string;
  partnerId: string;
  matchedRuleKeyword?: string;
  resolved?: boolean;
}

export function ReconciliationPage() {
  const { accounts, categories, transactions, ofxImports, partners, closedMonths, ofxRules } =
    useFinanceData();
  const closedSet = new Set(closedMonths.map((c) => c.month));
  const [newRuleKeyword, setNewRuleKeyword] = useState('');
  const [newRuleType, setNewRuleType] = useState<'income' | 'expense' | 'both'>('expense');
  const [newRuleCategoryId, setNewRuleCategoryId] = useState('');
  const [newRulePartnerId, setNewRulePartnerId] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState(() => accounts[0]?.id || 'acc-principal');
  const [parsedOfx, setParsedOfx] = useState<ParsedOfx | null>(null);
  const [fileName, setFileName] = useState('');
  const [candidates, setCandidates] = useState<ReconciliationCandidate[]>([]);
  const [rowStates, setRowStates] = useState<Record<string, RowActionState>>({});
  const [importSummary, setImportSummary] = useState<string | null>(null);

  const processOfxText = (text: string, sourceFileName: string) => {
    const parsed = parseOfxContent(text);
    const accId = selectedAccountId || accounts[0]?.id || '';
    const matched = matchOfxTransactions(parsed.transactions, transactions, accId);

    const defaultIncomeCat = categories.find((c) => c.type === 'income')?.id || categories[0]?.id || '';
    const defaultExpenseCat = categories.find((c) => c.type === 'expense')?.id || categories[0]?.id || '';
    const otherAcc = accounts.find((a) => a.id !== accId)?.id || accId;

    const initStates: Record<string, RowActionState> = {};
    for (const item of matched) {
      const rule = matchOfxRule(item.ofx.description, item.ofx.amountCents, ofxRules);
      initStates[item.ofx.fitId] = {
        mode:
          item.status === 'matched_suggestion'
            ? 'match'
            : item.status === 'duplicate'
              ? 'ignore'
              : 'create',
        categoryId:
          rule?.categoryId || (item.ofx.amountCents > 0 ? defaultIncomeCat : defaultExpenseCat),
        destinationAccountId: otherAcc,
        partnerId: rule?.partnerId || '',
        matchedRuleKeyword: rule?.keyword,
        resolved: item.status === 'duplicate'
      };
    }

    setFileName(sourceFileName);
    setParsedOfx(parsed);
    setCandidates(matched);
    setRowStates(initStates);
    setImportSummary(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const text = decodeOfxBuffer(buffer);
    processOfxText(text, file.name);
  };

  const handleLoadDemoOfx = () => {
    processOfxText(buildDemoOfxContent(), 'extrato-demo-itau.ofx');
  };

  const updateRowState = (fitId: string, patch: Partial<RowActionState>) => {
    setRowStates((prev) => ({
      ...prev,
      [fitId]: { ...prev[fitId], ...patch }
    }));
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const catId = newRuleCategoryId || categories[0]?.id || '';
    if (!newRuleKeyword.trim() || !catId) return;
    const now = new Date().toISOString();
    await db.ofxRules.put({
      id: crypto.randomUUID(),
      keyword: newRuleKeyword.trim(),
      type: newRuleType,
      categoryId: catId,
      partnerId: newRulePartnerId || null,
      active: true,
      createdAt: now,
      updatedAt: now
    });
    setNewRuleKeyword('');
  };

  const handleApplyAll = async () => {
    if (!parsedOfx) return;
    const accId = selectedAccountId || accounts[0]?.id || '';
    const now = new Date().toISOString();
    const importId = crypto.randomUUID();

    let importedCount = 0;
    let matchedCount = 0;
    const newTxs: Transaction[] = [];

    for (const item of candidates) {
      const state = rowStates[item.ofx.fitId];
      if (!state || state.mode === 'ignore' || item.status === 'duplicate') continue;
      if (closedSet.has(item.ofx.date.slice(0, 7))) {
        setImportSummary(
          `Conciliação bloqueada: o mês ${item.ofx.date.slice(0, 7)} está fechado.`
        );
        return;
      }

      if (state.mode === 'match' && item.suggestedTransaction) {
        await db.transactions.update(item.suggestedTransaction.id, {
          status: 'settled',
          settledDate: item.ofx.date,
          ofxFitId: item.ofx.fitId,
          ofxImportId: importId,
          updatedAt: now
        });
        matchedCount++;
      } else if (state.mode === 'create') {
        newTxs.push({
          id: crypto.randomUUID(),
          type: item.ofx.amountCents > 0 ? 'income' : 'expense',
          status: 'settled',
          description: item.ofx.description,
          amountCents: Math.abs(item.ofx.amountCents),
          competenceDate: item.ofx.date,
          dueDate: item.ofx.date,
          settledDate: item.ofx.date,
          accountId: accId,
          categoryId: state.categoryId,
          partnerId: state.partnerId || null,
          ofxFitId: item.ofx.fitId,
          ofxImportId: importId,
          createdAt: now,
          updatedAt: now
        });
        importedCount++;
      } else if (state.mode === 'transfer') {
        const transferCatId =
          categories.find((c) => c.dreGroup === 'transferencia')?.id || state.categoryId;
        const isOutgoing = item.ofx.amountCents < 0;
        newTxs.push({
          id: crypto.randomUUID(),
          type: 'transfer',
          status: 'settled',
          description: item.ofx.description,
          amountCents: Math.abs(item.ofx.amountCents),
          competenceDate: item.ofx.date,
          dueDate: item.ofx.date,
          settledDate: item.ofx.date,
          accountId: isOutgoing ? accId : state.destinationAccountId,
          destinationAccountId: isOutgoing ? state.destinationAccountId : accId,
          categoryId: transferCatId,
          ofxFitId: item.ofx.fitId,
          ofxImportId: importId,
          createdAt: now,
          updatedAt: now
        });
        importedCount++;
      }
    }

    if (newTxs.length > 0) {
      await db.transactions.bulkPut(newTxs);
    }

    await db.ofxImports.put({
      id: importId,
      fileName,
      accountId: accId,
      bankId: parsedOfx.bankId,
      acctId: parsedOfx.acctId,
      startDate: parsedOfx.startDate,
      endDate: parsedOfx.endDate,
      ledgerBalanceCents: parsedOfx.ledgerBalanceCents,
      totalTransactions: parsedOfx.transactions.length,
      importedCount,
      matchedCount,
      createdAt: now
    });

    setImportSummary(
      `Conciliação concluída: ${matchedCount} lançamento(s) conciliado(s) e ${importedCount} criado(s).`
    );
    setParsedOfx(null);
    setCandidates([]);
  };

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
              Importar Extrato Bancário (.OFX)
            </h3>
            <p className="text-base text-secondary-theme mt-1">
              Parser 100% local (OFX 1.x SGML e 2.x XML, UTF-8 / ISO-8859-1). Deduplicação automática
              por FITID.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="surface-elevated rounded-xl px-3 py-2.5 text-base text-primary-theme"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.bankName})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleLoadDemoOfx}
              className="inline-flex items-center gap-2 rounded-xl surface-elevated text-amber-400 font-semibold text-base px-4 py-2.5 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Carregar Extrato Demo
            </button>

            <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5 transition-colors">
              <Upload className="w-4 h-4" />
              Selecionar arquivo .OFX
              <input type="file" accept=".ofx,.OFX" onChange={(e) => void handleFileUpload(e)} className="hidden" />
            </label>
          </div>
        </div>

        {importSummary && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-base text-emerald-300 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            {importSummary}
          </div>
        )}
      </div>

      {/* Reconciliation Preview Table */}
      {parsedOfx && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-theme flex flex-wrap items-center justify-between gap-3">
            <div className="text-base space-y-0.5">
              <p className="font-semibold text-primary-theme text-base">
                {fileName} — {parsedOfx.transactions.length} movimentações
              </p>
              <p className="text-muted-theme">
                Banco: {parsedOfx.bankId || '—'} • Conta: {parsedOfx.acctId || '—'} • Período:{' '}
                {formatDateBR(parsedOfx.startDate)} a {formatDateBR(parsedOfx.endDate)}
                {parsedOfx.ledgerBalanceCents !== undefined &&
                  ` • Saldo extrato: ${formatBRL(parsedOfx.ledgerBalanceCents)}`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleApplyAll()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <GitMerge className="w-4 h-4" />
              Confirmar Conciliação
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-base">
              <thead>
                <tr className="border-b border-theme text-base uppercase text-muted-theme">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Extrato (OFX)</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4">Status / Sugestão</th>
                  <th className="py-3 px-4">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {candidates.map((item) => {
                  const state = rowStates[item.ofx.fitId];
                  const isDup = item.status === 'duplicate';
                  return (
                    <tr key={item.ofx.fitId} className={isDup ? 'opacity-50' : ''}>
                      <td className="py-3 px-4 whitespace-nowrap text-secondary-theme">
                        {formatDateBR(item.ofx.date)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-primary-theme">{item.ofx.description}</p>
                        <p className="text-base text-muted-theme font-mono">
                          FITID: {item.ofx.fitId}
                        </p>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${
                          item.ofx.amountCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatBRL(item.ofx.amountCents)}
                      </td>
                      <td className="py-3 px-4">
                        {isDup ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-700/40 text-slate-300 text-base">
                            Já importado (FITID)
                          </span>
                        ) : item.suggestedTransaction ? (
                          <div className="text-emerald-400">
                            <span className="font-medium">
                              Match: {item.suggestedTransaction.description}
                            </span>
                            <span className="block text-base text-muted-theme">
                              Venc. {formatDateBR(item.suggestedTransaction.dueDate)} • Dif:{' '}
                              {item.dateDiffDays}d
                            </span>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-base">
                            Sem correspondência
                          </span>
                        )}
                        {state?.matchedRuleKeyword && (
                          <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 text-base">
                            <Wand2 className="w-3.5 h-3.5" />
                            Regra: {state.matchedRuleKeyword}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {!isDup && state && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={state.mode}
                              onChange={(e) =>
                                updateRowState(item.ofx.fitId, {
                                  mode: e.target.value as RowActionState['mode']
                                })
                              }
                              className="surface-elevated rounded-lg px-2 py-1 text-primary-theme"
                            >
                              {item.suggestedTransaction && (
                                <option value="match">Conciliar com sugestão</option>
                              )}
                              <option value="create">Criar lançamento</option>
                              <option value="transfer">Transferência entre contas</option>
                              <option value="ignore">Ignorar</option>
                            </select>

                            {state.mode === 'create' && (
                              <>
                                <select
                                  value={state.categoryId}
                                  onChange={(e) =>
                                    updateRowState(item.ofx.fitId, { categoryId: e.target.value })
                                  }
                                  className="surface-elevated rounded-lg px-2 py-1 text-primary-theme max-w-44"
                                >
                                  {categories
                                    .filter((c) => c.dreGroup !== 'transferencia')
                                    .map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name}
                                      </option>
                                    ))}
                                </select>
                                <select
                                  value={state.partnerId}
                                  onChange={(e) =>
                                    updateRowState(item.ofx.fitId, { partnerId: e.target.value })
                                  }
                                  className="surface-elevated rounded-lg px-2 py-1 text-primary-theme max-w-40"
                                >
                                  <option value="">Sem parceiro</option>
                                  {partners.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </>
                            )}

                            {state.mode === 'transfer' && (
                              <select
                                value={state.destinationAccountId}
                                onChange={(e) =>
                                  updateRowState(item.ofx.fitId, {
                                    destinationAccountId: e.target.value
                                  })
                                }
                                className="surface-elevated rounded-lg px-2 py-1 text-primary-theme"
                              >
                                {accounts
                                  .filter((a) => a.id !== selectedAccountId)
                                  .map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Auto-Categorization Rules */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <h4 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-cyan-400" />
            Regras Automáticas de Categorização (OFX)
          </h4>
          <p className="text-base text-secondary-theme mt-0.5">
            Ao importar um OFX, descrições contendo a palavra-chave recebem categoria e parceiro
            automaticamente.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddRule(e)} className="flex flex-wrap gap-2 text-base">
          <input
            type="text"
            placeholder="Palavra-chave (ex: AWS, UBER, DAS)"
            value={newRuleKeyword}
            onChange={(e) => setNewRuleKeyword(e.target.value)}
            className="flex-1 min-w-44 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          />
          <select
            value={newRuleType}
            onChange={(e) => setNewRuleType(e.target.value as 'income' | 'expense' | 'both')}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            <option value="expense">Saída</option>
            <option value="income">Entrada</option>
            <option value="both">Ambos</option>
          </select>
          <select
            value={newRuleCategoryId || categories[0]?.id || ''}
            onChange={(e) => setNewRuleCategoryId(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            {categories
              .filter((c) => c.dreGroup !== 'transferencia')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <select
            value={newRulePartnerId}
            onChange={(e) => setNewRulePartnerId(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            <option value="">Sem parceiro</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 text-slate-950 font-semibold px-4 py-2"
          >
            <Plus className="w-4 h-4" />
            Adicionar Regra
          </button>
        </form>

        {ofxRules.length > 0 && (
          <div className="space-y-1.5 text-base">
            {ofxRules.map((r) => (
              <div
                key={r.id}
                className="surface-elevated rounded-xl px-3.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-cyan-400">{r.keyword}</span>
                  <span className="text-muted-theme">→</span>
                  <span className="text-primary-theme">
                    {categories.find((c) => c.id === r.categoryId)?.name || 'Categoria'}
                  </span>
                  {r.partnerId && (
                    <span className="text-secondary-theme">
                      ({partners.find((p) => p.id === r.partnerId)?.name})
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void db.ofxRules.delete(r.id)}
                  className="p-1 rounded-lg text-secondary-theme hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Import History */}
      <div className="surface-card rounded-2xl p-5">
        <h4 className="text-base font-semibold text-primary-theme mb-3 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-cyan-400" />
          Histórico de Importações OFX
        </h4>
        {ofxImports.length === 0 ? (
          <p className="text-base text-muted-theme">Nenhuma importação realizada ainda.</p>
        ) : (
          <div className="space-y-2 text-base">
            {ofxImports.map((imp) => (
              <div
                key={imp.id}
                className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-medium text-primary-theme">{imp.fileName}</p>
                  <p className="text-muted-theme text-base">
                    Importado em {formatDateBR(imp.createdAt)} • {imp.totalTransactions} itens no
                    arquivo
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-emerald-400 font-medium">
                    {imp.matchedCount} conciliado(s)
                  </span>
                  <span className="text-cyan-400 font-medium inline-flex items-center gap-1">
                    <PlusCircle className="w-3.5 h-3.5" />
                    {imp.importedCount} criado(s)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
