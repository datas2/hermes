import React, { useMemo, useState } from 'react';
import { Banknote, Pencil, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeDreSummary } from '../lib/metrics';
import { currentMonthISO, formatBRL, formatMonthBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { EmploymentType } from '../types/finance';

export function PeoplePage() {
  const { employees, costCenters, transactions, categories, accounts } = useFinanceData();
  const curMonth = currentMonthISO();
  const today = todayISO();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('clt');
  const [compInput, setCompInput] = useState('');
  const [costCenterId, setCostCenterId] = useState('cc-geral');
  const [admissionDate, setAdmissionDate] = useState(today);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeEmployees = useMemo(() => employees.filter((e) => e.active), [employees]);

  const totals = useMemo(() => {
    let basePayrollCents = 0;
    let monthlyProvisionCents = 0; // 13º (1/12) + Férias+1/3 (~11.11%) para CLT

    for (const emp of activeEmployees) {
      basePayrollCents += emp.monthlyCompensationCents;
      if (emp.employmentType === 'clt') {
        monthlyProvisionCents += Math.round(emp.monthlyCompensationCents * (1 / 12 + 4 / 36));
      }
    }
    return {
      basePayrollCents,
      monthlyProvisionCents,
      totalMonthlyCostCents: basePayrollCents + monthlyProvisionCents
    };
  }, [activeEmployees]);

  const dre = useMemo(
    () => computeDreSummary(transactions, categories, [curMonth], 'competence'),
    [transactions, categories, curMonth]
  );

  const revenuePerEmployeeCents =
    activeEmployees.length > 0 ? Math.round(dre.receitaLiquidaCents / activeEmployees.length) : null;

  const openNew = () => {
    setEditingId(null);
    setName('');
    setRoleTitle('');
    setEmploymentType('clt');
    setCompInput('');
    setCostCenterId('cc-geral');
    setAdmissionDate(today);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyCompensationCents = parseBRLInput(compInput);
    if (!name.trim() || monthlyCompensationCents <= 0) return;
    const now = new Date().toISOString();
    const payload = {
      name: name.trim(),
      roleTitle: roleTitle.trim() || 'Colaborador',
      employmentType,
      monthlyCompensationCents,
      costCenterId: costCenterId || null,
      admissionDate,
      active: true,
      updatedAt: now
    };
    if (editingId) {
      await db.employees.update(editingId, payload);
    } else {
      await db.employees.put({
        id: crypto.randomUUID(),
        ...payload,
        createdAt: now
      });
    }
    setModalOpen(false);
  };

  const handleGenerateMonthlyPayroll = async () => {
    if (activeEmployees.length === 0) return;
    const now = new Date().toISOString();
    const due = `${curMonth}-05`;
    const accountId = accounts[0]?.id || 'acc-principal';
    const payrollCatId =
      categories.find((c) => c.id === 'cat-folha-prolabore')?.id ||
      categories.find((c) => c.type === 'expense')?.id ||
      '';

    await db.transactions.bulkPut(
      activeEmployees.map((emp) => ({
        id: crypto.randomUUID(),
        type: 'expense',
        status: 'pending',
        description: `Folha / Pagamento (${formatMonthBR(curMonth)}) — ${emp.name}`,
        amountCents: emp.monthlyCompensationCents,
        competenceDate: `${curMonth}-01`,
        dueDate: due,
        settledDate: null,
        accountId,
        categoryId: payrollCatId,
        costCenterId: emp.costCenterId || 'cc-geral',
        notes: `Gerado pelo módulo Pessoas (${emp.employmentType.toUpperCase()})`,
        createdAt: now,
        updatedAt: now
      }))
    );

    setFeedback(
      `${activeEmployees.length} lançamento(s) de folha/pró-labore gerados no Financeiro para ${formatMonthBR(curMonth)}.`
    );
  };

  const typeLabel = (t: EmploymentType) =>
    t === 'clt' ? 'CLT' : t === 'pj' ? 'PJ / Prestador' : 'Sócio (Pró-labore)';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Equipe Ativa</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-2">{activeEmployees.length}</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Folha Base Mensal</span>
            <Banknote className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">
            {formatBRL(totals.basePayrollCents)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Provisão 13º + Férias</span>
            <UserCheck className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-2">
            {formatBRL(totals.monthlyProvisionCents)}/mês
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Receita / Colaborador</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {revenuePerEmployeeCents !== null ? formatBRL(revenuePerEmployeeCents) : '—'}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between text-base text-emerald-300">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-primary-theme">
          Colaboradores, Sócios &amp; Folha
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={activeEmployees.length === 0}
            onClick={() => void handleGenerateMonthlyPayroll()}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-4 py-2.5 disabled:opacity-50"
          >
            <Banknote className="w-4 h-4" />
            Gerar Folha ({formatMonthBR(curMonth)}) no Financeiro
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Plus className="w-4 h-4" />
            Novo Colaborador
          </button>
        </div>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse text-base">
          <thead>
            <tr className="border-b border-theme uppercase text-muted-theme">
              <th className="py-3 px-4">Nome / Cargo</th>
              <th className="py-3 px-4">Vínculo</th>
              <th className="py-3 px-4">Centro de Custo</th>
              <th className="py-3 px-4 text-right">Remuneração Mensal</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {employees.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-secondary-theme">
                  Nenhum colaborador cadastrado.
                </td>
              </tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-800/20">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-primary-theme">{emp.name}</p>
                    <p className="text-muted-theme">{emp.roleTitle}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded-full surface-elevated text-secondary-theme">
                      {typeLabel(emp.employmentType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-secondary-theme">
                    {costCenters.find((c) => c.id === emp.costCenterId)?.name || '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-primary-theme">
                    {formatBRL(emp.monthlyCompensationCents)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(emp.id);
                        setName(emp.name);
                        setRoleTitle(emp.roleTitle);
                        setEmploymentType(emp.employmentType);
                        setCompInput((emp.monthlyCompensationCents / 100).toFixed(2).replace('.', ','));
                        setCostCenterId(emp.costCenterId || 'cc-geral');
                        setAdmissionDate(emp.admissionDate);
                        setModalOpen(true);
                      }}
                      className="p-1.5 text-cyan-400 mr-1"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void db.employees.delete(emp.id)}
                      className="p-1.5 text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Editar Colaborador' : 'Novo Colaborador / Sócio'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Nome</label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Cargo / Função</label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Tipo de Vínculo</label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="clt">CLT (calcula provisão 13º + férias)</option>
                <option value="pj">PJ / Prestador</option>
                <option value="socio">Sócio (Pró-labore)</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Remuneração Mensal (R$)</label>
              <input
                required
                type="text"
                value={compInput}
                onChange={(e) => setCompInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Centro de Custo</label>
              <select
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {cc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Data de Admissão</label>
              <input
                type="date"
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
