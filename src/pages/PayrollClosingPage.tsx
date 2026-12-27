import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  FileText,
  Lock,
  MessageCircle,
  Printer,
  RefreshCw,
  Settings2
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import {
  computeEmployeeCommissionsForMonth,
  computeEmployeePayrollEntry,
  recalculatePayrollRun,
  resolvePayrollRates
} from '../lib/peoplePayroll';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import {
  currentMonthISO,
  formatBRL,
  formatMonthBR,
  parseBRLInput
} from '../lib/format';
import { Modal } from '../components/Modal';
import type {
  PayrollEntry,
  PayrollRun,
  PayrollTaxRegime,
  Transaction
} from '../types/finance';

const REGIME_LABELS: Record<PayrollTaxRegime, string> = {
  simples_anexo_1_3: 'Simples Nacional (Anexos I–III: 0% INSS Patr., 8% FGTS)',
  simples_anexo_4_presumido: 'Simples Anexo IV / Presumido (20% INSS Patr., 8% FGTS)',
  custom: 'Customizado (%)'
};

export function PayrollClosingPage() {
  const {
    employees,
    deals,
    payrollRuns,
    financeSettings,
    accounts,
    categories
  } = useFinanceData();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [entries, setEntries] = useState<PayrollEntry[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [holeriteEntry, setHoleriteEntry] = useState<PayrollEntry | null>(null);

  const rates = useMemo(() => resolvePayrollRates(financeSettings), [financeSettings]);
  const [regime, setRegime] = useState<PayrollTaxRegime>(rates.regime);
  const [customInss, setCustomInss] = useState(rates.inssPatronalPct);
  const [customFgts, setCustomFgts] = useState(rates.fgtsPct);

  useEffect(() => {
    setRegime(rates.regime);
    setCustomInss(rates.inssPatronalPct);
    setCustomFgts(rates.fgtsPct);
  }, [rates.regime, rates.inssPatronalPct, rates.fgtsPct]);

  const existingRun = useMemo(
    () => payrollRuns.find((r) => r.month === selectedMonth),
    [payrollRuns, selectedMonth]
  );

  const isClosed = existingRun?.status === 'closed';

  useEffect(() => {
    if (existingRun) {
      setEntries(existingRun.entries);
      return;
    }
    const active = employees.filter((e) => e.active);
    const built = active.map((emp) => {
      const commissionsCents = computeEmployeeCommissionsForMonth(emp, deals, selectedMonth);
      return computeEmployeePayrollEntry({
        employee: emp,
        commissionsCents,
        inssPatronalPct: rates.inssPatronalPct,
        fgtsPct: rates.fgtsPct
      });
    });
    setEntries(built);
  }, [existingRun, employees, deals, selectedMonth, rates.inssPatronalPct, rates.fgtsPct]);

  const summary = useMemo(
    () => recalculatePayrollRun(entries, rates.inssPatronalPct, rates.fgtsPct),
    [entries, rates.inssPatronalPct, rates.fgtsPct]
  );

  const handleSaveTaxRegime = async (newRegime: PayrollTaxRegime, inssPct?: number, fgtsPct?: number) => {
    const now = new Date().toISOString();
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? 6,
      monthlySalesTargetCents: financeSettings?.monthlySalesTargetCents,
      purchaseApprovalLimitCents: financeSettings?.purchaseApprovalLimitCents,
      stockCoverageAlertDays: financeSettings?.stockCoverageAlertDays,
      slaPolicy: financeSettings?.slaPolicy,
      payrollTaxRegime: newRegime,
      payrollInssPatronalPct: inssPct ?? customInss,
      payrollFgtsPct: fgtsPct ?? customFgts,
      updatedAt: now
    });
    setFeedback('Regime de encargos da folha atualizado.');
  };

  const handleUpdateEntryAmount = (
    employeeId: string,
    field: 'bonusOrOvertimeCents' | 'discountsCents',
    rawValue: string
  ) => {
    if (isClosed) return;
    const cents = parseBRLInput(rawValue);
    setEntries((prev) => {
      const next = prev.map((e) => (e.employeeId === employeeId ? { ...e, [field]: cents } : e));
      return recalculatePayrollRun(next, rates.inssPatronalPct, rates.fgtsPct).entries;
    });
  };

  const handleRefreshCommissions = () => {
    if (isClosed) return;
    const empMap = new Map(employees.map((e) => [e.id, e]));
    setEntries((prev) => {
      const next = prev.map((entry) => {
        const emp = empMap.get(entry.employeeId);
        if (!emp) return entry;
        const commissionsCents = computeEmployeeCommissionsForMonth(emp, deals, selectedMonth);
        return { ...entry, commissionsCents };
      });
      return recalculatePayrollRun(next, rates.inssPatronalPct, rates.fgtsPct).entries;
    });
    setFeedback(`Comissões recalculadas com base nas vendas ganhas de ${formatMonthBR(selectedMonth)}.`);
  };

  const handleClosePayroll = async () => {
    if (isClosed || summary.entries.length === 0) return;
    const now = new Date().toISOString();
    const due = `${selectedMonth}-05`;
    const accountId = accounts[0]?.id || 'acc-principal';
    const payrollCatId =
      categories.find(
        (c) => c.id === 'cat-folha-salarios' || c.name.toLowerCase().includes('folha')
      )?.id || 'cat-folha-salarios';

    const txs: Transaction[] = summary.entries.map((entry) => ({
      id: `payroll-${selectedMonth}-${entry.employeeId}`,
      type: 'expense',
      status: 'pending',
      description: `Folha ${formatMonthBR(selectedMonth)} — ${entry.employeeName}`,
      amountCents: entry.netPayCents,
      competenceDate: `${selectedMonth}-01`,
      dueDate: due,
      settledDate: null,
      accountId,
      categoryId: payrollCatId,
      costCenterId: entry.costCenterId || null,
      notes: `Base ${formatBRL(entry.baseSalaryCents)} + Benef. ${formatBRL(
        entry.benefitsCents
      )} + Comissões ${formatBRL(entry.commissionsCents)} + Bônus ${formatBRL(
        entry.bonusOrOvertimeCents
      )} - Desc. ${formatBRL(entry.discountsCents)}`,
      createdAt: now,
      updatedAt: now
    }));

    const totalCharges = summary.entries.reduce(
      (acc, e) => acc + e.fgtsCents + e.inssPatronalCents,
      0
    );
    if (totalCharges > 0) {
      txs.push({
        id: `payroll-encargos-${selectedMonth}`,
        type: 'expense',
        status: 'pending',
        description: `Encargos Folha (FGTS/INSS) — ${formatMonthBR(selectedMonth)}`,
        amountCents: totalCharges,
        competenceDate: `${selectedMonth}-01`,
        dueDate: `${selectedMonth}-07`,
        settledDate: null,
        accountId,
        categoryId: payrollCatId,
        costCenterId: null,
        createdAt: now,
        updatedAt: now
      });
    }

    const run: PayrollRun = {
      id: existingRun?.id || `run-${selectedMonth}`,
      month: selectedMonth,
      status: 'closed',
      entries: summary.entries,
      totalNetPayCents: summary.totalNetPayCents,
      totalTaxesAndProvisionsCents: summary.totalTaxesAndProvisionsCents,
      totalCompanyCostCents: summary.totalCompanyCostCents,
      generatedTransactionIds: txs.map((t) => t.id),
      closedAt: now,
      createdAt: existingRun?.createdAt || now,
      updatedAt: now
    };

    await db.transaction('rw', [db.payrollRuns, db.transactions], async () => {
      await db.payrollRuns.put(run);
      await db.transactions.bulkPut(txs);
    });

    setFeedback(
      `Folha de ${formatMonthBR(selectedMonth)} fechada! ${txs.length} lançamento(s) gerados no Financeiro.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Configuração de Encargos & Mês */}
      <div className="surface-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Settings2 className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-lg font-semibold text-primary-theme">
                Fechamento de Folha &amp; Comissões
              </h2>
              <p className="text-base text-secondary-theme">
                Puxa automaticamente comissões de vendas ganhas e calcula encargos patronais.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="surface-elevated rounded-xl px-3.5 py-2 text-base text-primary-theme"
            />
            {!isClosed && (
              <button
                type="button"
                onClick={handleRefreshCommissions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold text-base"
              >
                <RefreshCw className="w-4 h-4" />
                Atualizar Comissões
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleClosePayroll()}
              disabled={isClosed || summary.entries.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base disabled:opacity-50"
            >
              {isClosed ? <Lock className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
              {isClosed ? 'Folha Fechada no Mês' : 'Fechar Folha & Lançar'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-theme text-base">
          <span className="text-secondary-theme font-medium">Regime de Encargos CLT:</span>
          <select
            value={regime}
            onChange={(e) => {
              const r = e.target.value as PayrollTaxRegime;
              setRegime(r);
              void handleSaveTaxRegime(r);
            }}
            className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
          >
            {(['simples_anexo_1_3', 'simples_anexo_4_presumido', 'custom'] as const).map((r) => (
              <option key={r} value={r}>
                {REGIME_LABELS[r]}
              </option>
            ))}
          </select>
          {regime === 'custom' && (
            <div className="flex items-center gap-2">
              <label className="text-secondary-theme">INSS Patr. %</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={customInss}
                onChange={(e) => setCustomInss(Number(e.target.value) || 0)}
                className="w-20 surface-elevated rounded-xl px-2.5 py-1.5 text-primary-theme"
              />
              <label className="text-secondary-theme">FGTS %</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={customFgts}
                onChange={(e) => setCustomFgts(Number(e.target.value) || 0)}
                className="w-20 surface-elevated rounded-xl px-2.5 py-1.5 text-primary-theme"
              />
              <button
                type="button"
                onClick={() => void handleSaveTaxRegime('custom', customInss, customFgts)}
                className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                Aplicar
              </button>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      {/* Resumo da Folha */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Total Líquido a Pagar</p>
          <p className="text-2xl font-bold text-primary-theme mt-1">
            {formatBRL(summary.totalNetPayCents)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Encargos + Provisões (13º/Férias)</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">
            {formatBRL(summary.totalTaxesAndProvisionsCents)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <p className="text-base text-secondary-theme">Custo Total Empresa</p>
          <p className="text-2xl font-bold text-rose-400 mt-1">
            {formatBRL(summary.totalCompanyCostCents)}
          </p>
        </div>
      </div>

      {/* Grade de Fechamento */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Colaborador</th>
                <th className="px-4 py-3 font-semibold text-right">Base + Benef.</th>
                <th className="px-4 py-3 font-semibold text-right">Comissões</th>
                <th className="px-4 py-3 font-semibold text-right">Bônus / H.E.</th>
                <th className="px-4 py-3 font-semibold text-right">INSS / IRRF / VT</th>
                <th className="px-4 py-3 font-semibold text-right">Outros Desc.</th>
                <th className="px-4 py-3 font-semibold text-right">Líquido</th>
                <th className="px-4 py-3 font-semibold text-right">Encargos/Prov.</th>
                <th className="px-4 py-3 font-semibold text-right">Holerite</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {summary.entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-secondary-theme">
                    Nenhum colaborador ativo encontrado para {formatMonthBR(selectedMonth)}.
                  </td>
                </tr>
              ) : (
                summary.entries.map((entry) => (
                  <tr key={entry.employeeId} className="hover:bg-slate-800/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-primary-theme">{entry.employeeName}</div>
                      <div className="text-secondary-theme uppercase">{entry.employmentType}</div>
                    </td>
                    <td className="px-4 py-3 text-right text-primary-theme">
                      {formatBRL(entry.baseSalaryCents + entry.benefitsCents)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-400 font-semibold">
                      {formatBRL(entry.commissionsCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isClosed ? (
                        <span>{formatBRL(entry.bonusOrOvertimeCents)}</span>
                      ) : (
                        <input
                          type="text"
                          defaultValue={(entry.bonusOrOvertimeCents / 100).toFixed(2).replace('.', ',')}
                          onBlur={(e) =>
                            handleUpdateEntryAmount(
                              entry.employeeId,
                              'bonusOrOvertimeCents',
                              e.target.value
                            )
                          }
                          className="w-24 surface-elevated rounded-lg px-2 py-1 text-right text-primary-theme"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-rose-400">
                      <div>
                        {formatBRL(
                          (entry.employeeInssCents || 0) +
                            (entry.irrfCents || 0) +
                            (entry.vtDiscountCents || 0)
                        )}
                      </div>
                      <div className="text-secondary-theme">
                        INSS {formatBRL(entry.employeeInssCents || 0)} · IR{' '}
                        {formatBRL(entry.irrfCents || 0)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isClosed ? (
                        <span className="text-rose-400">{formatBRL(entry.discountsCents)}</span>
                      ) : (
                        <input
                          type="text"
                          defaultValue={(entry.discountsCents / 100).toFixed(2).replace('.', ',')}
                          onBlur={(e) =>
                            handleUpdateEntryAmount(entry.employeeId, 'discountsCents', e.target.value)
                          }
                          className="w-24 surface-elevated rounded-lg px-2 py-1 text-right text-rose-400"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-primary-theme">
                      {formatBRL(entry.netPayCents)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-400">
                      {formatBRL(
                        entry.fgtsCents +
                          entry.inssPatronalCents +
                          entry.provision13thAndVacationCents
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setHoleriteEntry(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-400 font-semibold hover:bg-cyan-500/30"
                      >
                        <FileText className="w-4 h-4" />
                        Recibo
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Holerite / Recibo PDF */}
      <Modal
        open={Boolean(holeriteEntry)}
        onClose={() => setHoleriteEntry(null)}
        title={`Recibo de Pagamento — ${formatMonthBR(selectedMonth)}`}
        maxWidthClass="max-w-lg"
      >
        {holeriteEntry && (
          <div className="space-y-4 text-base">
            <div className="surface-elevated rounded-xl p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-secondary-theme">Colaborador</span>
                <strong className="text-primary-theme">{holeriteEntry.employeeName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Vínculo</span>
                <strong className="uppercase text-primary-theme">{holeriteEntry.employmentType}</strong>
              </div>
              <div className="border-t border-theme pt-2 flex justify-between">
                <span className="text-secondary-theme">Salário / Pró-labore Base</span>
                <span>{formatBRL(holeriteEntry.baseSalaryCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Benefícios</span>
                <span>{formatBRL(holeriteEntry.benefitsCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Comissões</span>
                <span className="text-emerald-400">{formatBRL(holeriteEntry.commissionsCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">Bônus / Horas Extras</span>
                <span>{formatBRL(holeriteEntry.bonusOrOvertimeCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">INSS Colaborador</span>
                <span className="text-rose-400">
                  -{formatBRL(holeriteEntry.employeeInssCents || 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-theme">IRRF (IRPF retido)</span>
                <span className="text-rose-400">-{formatBRL(holeriteEntry.irrfCents || 0)}</span>
              </div>
              {(holeriteEntry.vtDiscountCents || 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-secondary-theme">Vale-Transporte (6%)</span>
                  <span className="text-rose-400">
                    -{formatBRL(holeriteEntry.vtDiscountCents || 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-secondary-theme">Outros Descontos / Adiantamentos</span>
                <span className="text-rose-400">-{formatBRL(holeriteEntry.discountsCents)}</span>
              </div>
              <div className="border-t border-theme pt-2 flex justify-between text-lg font-bold">
                <span className="text-primary-theme">Valor Líquido</span>
                <span className="text-emerald-400">{formatBRL(holeriteEntry.netPayCents)}</span>
              </div>
              {holeriteEntry.fgtsCents > 0 && (
                <div className="text-secondary-theme pt-1">
                  FGTS do mês (depositado): {formatBRL(holeriteEntry.fgtsCents)}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 no-print">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Olá ${holeriteEntry.employeeName}, segue o resumo do seu pagamento referente a ${formatMonthBR(
                    selectedMonth
                  )}: Líquido ${formatBRL(holeriteEntry.netPayCents)} (Base ${formatBRL(
                    holeriteEntry.baseSalaryCents
                  )} + Benef. ${formatBRL(holeriteEntry.benefitsCents)} + Comissões ${formatBRL(
                    holeriteEntry.commissionsCents
                  )}).`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  const html = buildFormattedDocumentHtml({
                    settings: financeSettings,
                    kind: 'payslip',
                    documentSubtitle: `Competência ${formatMonthBR(selectedMonth)}`,
                    metaPairs: [
                      { label: 'Colaborador', value: holeriteEntry.employeeName },
                      { label: 'Vínculo', value: holeriteEntry.employmentType.toUpperCase() }
                    ],
                    columns: ['Descrição', 'Referência', 'Valor'],
                    rows: [
                      ['Salário / Pró-labore Base', 'Provento', formatBRL(holeriteEntry.baseSalaryCents)],
                      ['Benefícios', 'Provento', formatBRL(holeriteEntry.benefitsCents)],
                      ['Comissões', 'Provento', formatBRL(holeriteEntry.commissionsCents)],
                      ['Bônus / Horas Extras', 'Provento', formatBRL(holeriteEntry.bonusOrOvertimeCents)],
                      ['INSS Colaborador', 'Desconto Legal', `-${formatBRL(holeriteEntry.employeeInssCents || 0)}`],
                      ['IRRF (IRPF Retido na Fonte)', 'Desconto Legal', `-${formatBRL(holeriteEntry.irrfCents || 0)}`],
                      ...(holeriteEntry.vtDiscountCents
                        ? [['Vale-Transporte (6%)', 'Desconto Legal', `-${formatBRL(holeriteEntry.vtDiscountCents)}`]]
                        : []),
                      ['Outros Descontos / Adiantamentos', 'Desconto', `-${formatBRL(holeriteEntry.discountsCents)}`]
                    ],
                    totals: [
                      ...(holeriteEntry.fgtsCents > 0
                        ? [{ label: 'FGTS (Informativo)', value: formatBRL(holeriteEntry.fgtsCents) }]
                        : []),
                      {
                        label: 'Valor Líquido',
                        value: formatBRL(holeriteEntry.netPayCents),
                        highlight: true
                      }
                    ],
                    vars: {
                      colaborador: holeriteEntry.employeeName,
                      competencia: formatMonthBR(selectedMonth)
                    }
                  });
                  openFormattedPdfWindow(html);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                <Printer className="w-4 h-4" />
                Imprimir / PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
