import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  Compass,
  Eye,
  EyeOff,
  Network,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  computeEmployeePayrollEntry,
  hashSensitiveValue,
  maskDocument,
  maskPixKey,
  resolvePayrollRates
} from '../lib/peoplePayroll';
import { computeDreSummary } from '../lib/metrics';
import { currentMonthISO, formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import { PayrollClosingPage } from './PayrollClosingPage';
import { LeaveManagementPage } from './LeaveManagementPage';
import { PeopleDevelopmentPage } from './PeopleDevelopmentPage';
import { OrgChartPage } from './OrgChartPage';
import {
  resolveDevelopmentAccess,
  TERMINATION_CATEGORY_LABELS
} from '../lib/peopleCareer';
import type { Employee, EmploymentType, TerminationCategory } from '../types/finance';

type PeopleSubTab = 'team' | 'payroll' | 'leaves' | 'org' | 'development';

const TYPE_LABELS: Record<EmploymentType, string> = {
  clt: 'CLT',
  pj: 'PJ',
  socio: 'Pró-labore / Sócio',
  estagio: 'Estágio'
};

export function PeoplePage() {
  const { user } = useAuth();
  const { employees, costCenters, transactions, categories, financeSettings } = useFinanceData();
  const curMonth = currentMonthISO();
  const today = todayISO();
  const isAdmin = user?.role === 'admin';
  const isHrOrAdmin = user?.role === 'admin' || user?.role === 'rh';
  const canManagePayrollArea = isHrOrAdmin || user?.role === 'financeiro';
  const devAccess = useMemo(() => resolveDevelopmentAccess(user, employees), [user, employees]);
  const canSeeDevelopment = devAccess.canManageAll || devAccess.accessibleEmployeeIds.length > 0;

  const [activeTab, setActiveTab] = useState<PeopleSubTab>(
    canManagePayrollArea ? 'team' : 'development'
  );

  useEffect(() => {
    if (!canManagePayrollArea && activeTab !== 'development') {
      setActiveTab('development');
    } else if (activeTab === 'development' && !canSeeDevelopment) {
      setActiveTab('team');
    }
  }, [canManagePayrollArea, canSeeDevelopment, activeTab]);
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>('active');
  const [revealedPixIds, setRevealedPixIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  // Employee Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [managerName, setManagerName] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('clt');
  const [compInput, setCompInput] = useState('');
  const [benefitsInput, setBenefitsInput] = useState('0,00');
  const [vtInput, setVtInput] = useState('0,00');
  const [dependentsInput, setDependentsInput] = useState('0');
  const [commissionInput, setCommissionInput] = useState('0');
  const [costCenterId, setCostCenterId] = useState('cc-geral');
  const [admissionDate, setAdmissionDate] = useState(today);
  const [rawDocument, setRawDocument] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [driverCode, setDriverCode] = useState('');
  const [cnhCategory, setCnhCategory] = useState('');
  const [cnhExpiresAt, setCnhExpiresAt] = useState('');
  const [cnhEar, setCnhEar] = useState(false);
  const [schoolCourseExpiresAt, setSchoolCourseExpiresAt] = useState('');
  const [passengerCourseExpiresAt, setPassengerCourseExpiresAt] = useState('');

  // Termination Modal
  const [terminatingEmp, setTerminatingEmp] = useState<Employee | null>(null);
  const [terminationDate, setTerminationDate] = useState(today);
  const [terminationCategory, setTerminationCategory] = useState<TerminationCategory>('resignation');
  const [terminationReason, setTerminationReason] = useState('');

  const rates = useMemo(() => resolvePayrollRates(financeSettings), [financeSettings]);
  const activeEmployees = useMemo(() => employees.filter((e) => e.active), [employees]);
  const costCenterMap = useMemo(() => new Map(costCenters.map((c) => [c.id, c])), [costCenters]);

  const filteredEmployees = useMemo(() => {
    if (statusFilter === 'active') return employees.filter((e) => e.active);
    if (statusFilter === 'inactive') return employees.filter((e) => !e.active);
    return employees;
  }, [employees, statusFilter]);

  const totals = useMemo(() => {
    let basePlusBenefitsCents = 0;
    let totalCompanyCostCents = 0;
    for (const emp of activeEmployees) {
      const entry = computeEmployeePayrollEntry({
        employee: emp,
        commissionsCents: 0,
        inssPatronalPct: rates.inssPatronalPct,
        fgtsPct: rates.fgtsPct
      });
      basePlusBenefitsCents += entry.netPayCents;
      totalCompanyCostCents += entry.totalCompanyCostCents;
    }
    return {
      basePlusBenefitsCents,
      chargesAndProvisionsCents: totalCompanyCostCents - basePlusBenefitsCents,
      totalCompanyCostCents
    };
  }, [activeEmployees, rates.inssPatronalPct, rates.fgtsPct]);

  const dre = useMemo(
    () => computeDreSummary(transactions, categories, [curMonth], 'competence'),
    [transactions, categories, curMonth]
  );

  const revenuePerEmployeeCents =
    activeEmployees.length > 0 ? Math.round(dre.receitaLiquidaCents / activeEmployees.length) : null;

  const openNew = () => {
    setEditingEmp(null);
    setName('');
    setEmail('');
    setRoleTitle('');
    setDepartment('');
    setManagerName('');
    setEmploymentType('clt');
    setCompInput('');
    setBenefitsInput('0,00');
    setVtInput('0,00');
    setDependentsInput('0');
    setCommissionInput('0');
    setCostCenterId(costCenters[0]?.id || 'cc-geral');
    setAdmissionDate(today);
    setRawDocument('');
    setPixKey('');
    setDriverCode('');
    setCnhCategory('');
    setCnhExpiresAt('');
    setCnhEar(false);
    setSchoolCourseExpiresAt('');
    setPassengerCourseExpiresAt('');
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditingEmp(emp);
    setName(emp.name);
    setEmail(emp.email || '');
    setRoleTitle(emp.roleTitle);
    setDepartment(emp.department || '');
    setManagerName(emp.managerName || '');
    setEmploymentType(emp.employmentType);
    setCompInput((emp.monthlyCompensationCents / 100).toFixed(2).replace('.', ','));
    setBenefitsInput(((emp.benefitsCents || 0) / 100).toFixed(2).replace('.', ','));
    setVtInput(((emp.transportVoucherCents || 0) / 100).toFixed(2).replace('.', ','));
    setDependentsInput(String(emp.dependentsCount || 0));
    setCommissionInput(String(emp.commissionPercent || 0));
    setCostCenterId(emp.costCenterId || 'cc-geral');
    setAdmissionDate(emp.admissionDate);
    setRawDocument('');
    setPixKey(emp.pixKey || '');
    setDriverCode(emp.driverCode || '');
    setCnhCategory(emp.cnhCategory || '');
    setCnhExpiresAt(emp.cnhExpiresAt || '');
    setCnhEar(Boolean(emp.cnhEar));
    setSchoolCourseExpiresAt(emp.schoolCourseExpiresAt || '');
    setPassengerCourseExpiresAt(emp.passengerCourseExpiresAt || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyCompensationCents = parseBRLInput(compInput);
    if (!name.trim() || monthlyCompensationCents <= 0) return;

    const benefitsCents = parseBRLInput(benefitsInput);
    const transportVoucherCents = parseBRLInput(vtInput);
    const dependentsCount = Math.max(0, Math.floor(Number(dependentsInput) || 0));
    const commissionPercent = isHrOrAdmin
      ? Math.max(0, Math.min(50, Number(commissionInput) || 0))
      : editingEmp?.commissionPercent || 0;
    const now = new Date().toISOString();

    let documentMasked = editingEmp?.documentMasked;
    let documentHash = editingEmp?.documentHash;
    if (rawDocument.trim()) {
      documentMasked = maskDocument(rawDocument.trim());
      documentHash = await hashSensitiveValue(rawDocument.trim());
    }

    const payload: Omit<Employee, 'id' | 'createdAt'> = {
      name: name.trim(),
      email: email.trim() || undefined,
      roleTitle: roleTitle.trim() || 'Colaborador',
      department: department.trim() || undefined,
      managerName: managerName.trim() || undefined,
      employmentType,
      monthlyCompensationCents,
      benefitsCents,
      transportVoucherCents,
      dependentsCount,
      commissionPercent,
      costCenterId: costCenterId || null,
      admissionDate,
      terminationDate: editingEmp?.terminationDate,
      terminationReason: editingEmp?.terminationReason,
      documentMasked,
      documentHash,
      pixKey: pixKey.trim() || undefined,
      driverCode: driverCode.trim() ? driverCode.trim().toUpperCase() : undefined,
      cnhCategory: cnhCategory.trim() ? cnhCategory.trim().toUpperCase() : undefined,
      cnhExpiresAt: cnhExpiresAt || undefined,
      cnhEar,
      schoolCourseExpiresAt: schoolCourseExpiresAt || undefined,
      passengerCourseExpiresAt: passengerCourseExpiresAt || undefined,
      active: editingEmp ? editingEmp.active : true,
      updatedAt: now
    };

    if (editingEmp) {
      await db.employees.update(editingEmp.id, payload);
      setFeedback(`Cadastro de ${payload.name} atualizado.`);
    } else {
      await db.employees.put({
        id: crypto.randomUUID(),
        ...payload,
        createdAt: now
      });
      setFeedback(`Colaborador ${payload.name} cadastrado.`);
    }
    setModalOpen(false);
  };

  const handleConfirmTerminate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminatingEmp) return;
    await db.employees.update(terminatingEmp.id, {
      active: false,
      terminationDate,
      terminationCategory,
      terminationReason: terminationReason.trim() || TERMINATION_CATEGORY_LABELS[terminationCategory],
      updatedAt: new Date().toISOString()
    });
    setFeedback(`${terminatingEmp.name} marcado como desligado em ${formatDateBR(terminationDate)}.`);
    setTerminatingEmp(null);
  };

  return (
    <div className="space-y-6">
      {/* Sub-abas do Módulo */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {canManagePayrollArea && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                activeTab === 'team'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme'
              }`}
            >
              <Users className="w-4 h-4" />
              Equipe &amp; Contratos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payroll')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                activeTab === 'payroll'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme'
              }`}
            >
              <Banknote className="w-4 h-4" />
              Fechamento de Folha &amp; Comissões
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaves')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                activeTab === 'leaves'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme'
              }`}
            >
              <Calendar className="w-4 h-4" />
              Férias &amp; Ausências
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('org')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                activeTab === 'org'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme'
              }`}
            >
              <Network className="w-4 h-4" />
              Organograma
            </button>
          </>
        )}
        {canSeeDevelopment && (
          <button
            type="button"
            onClick={() => setActiveTab('development')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
              activeTab === 'development'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-secondary-theme hover:text-primary-theme'
            }`}
          >
            <Compass className="w-4 h-4" />
            {isHrOrAdmin ? 'Desenvolvimento, 1:1 & Carreira' : 'Meu Desenvolvimento'}
          </button>
        )}
      </div>

      {activeTab === 'payroll' && canManagePayrollArea && <PayrollClosingPage />}
      {activeTab === 'leaves' && canManagePayrollArea && <LeaveManagementPage />}
      {activeTab === 'org' && canManagePayrollArea && <OrgChartPage />}
      {activeTab === 'development' && canSeeDevelopment && <PeopleDevelopmentPage />}

      {activeTab === 'team' && canManagePayrollArea && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Colaboradores Ativos</span>
                <Users className="w-4 h-4 text-cyan-400" />
              </div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {activeEmployees.length}
              </p>
              <p className="text-base text-muted-theme mt-1">
                {employees.length - activeEmployees.length} desligado(s)
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Folha Base + Benefícios</span>
                <Banknote className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-primary-theme mt-2">
                {formatBRL(totals.basePlusBenefitsCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">Remuneração fixa mensal</p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Encargos + Provisões CLT</span>
                <ShieldCheck className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {formatBRL(totals.chargesAndProvisionsCents)}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Custo total: {formatBRL(totals.totalCompanyCostCents)}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-secondary-theme text-base">
                <span>Receita / Colaborador</span>
                <UserCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {revenuePerEmployeeCents !== null ? formatBRL(revenuePerEmployeeCents) : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">Competência mês atual</p>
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

          {/* Toolbar */}
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['active', 'inactive', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3.5 py-2 rounded-xl text-base font-semibold ${
                    statusFilter === st
                      ? 'bg-emerald-500 text-slate-950'
                      : 'surface-elevated text-secondary-theme'
                  }`}
                >
                  {st === 'active' ? 'Ativos' : st === 'inactive' ? 'Desligados' : 'Todos'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Novo Colaborador
            </button>
          </div>

          {/* Lista */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-base">
                <thead>
                  <tr className="border-b border-theme uppercase text-muted-theme">
                    <th className="py-3 px-4">Colaborador / Cargo</th>
                    <th className="py-3 px-4">Vínculo / Centro</th>
                    <th className="py-3 px-4">CPF/CNPJ &amp; PIX</th>
                    <th className="py-3 px-4 text-right">Salário + Benef.</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-secondary-theme">
                        Nenhum colaborador encontrado nesta visualização.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const pixRevealed = Boolean(revealedPixIds[emp.id]);
                      return (
                        <tr key={emp.id} className="hover:bg-slate-800/20">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-primary-theme">
                              {emp.name}
                              {!emp.active && (
                                <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400">
                                  Desligado
                                </span>
                              )}
                            </p>
                            <p className="text-muted-theme">
                              {emp.roleTitle}
                              {emp.department ? ` • ${emp.department}` : ''} • Adm.:{' '}
                              {formatDateBR(emp.admissionDate)}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-secondary-theme">
                            <div>{TYPE_LABELS[emp.employmentType]}</div>
                            <div>
                              {emp.costCenterId
                                ? costCenterMap.get(emp.costCenterId)?.name || '—'
                                : '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-secondary-theme">
                            <div>Doc.: {emp.documentMasked || 'Não informado'}</div>
                            <div className="flex items-center gap-1.5">
                              <span>
                                PIX:{' '}
                                {emp.pixKey
                                  ? pixRevealed && isAdmin
                                    ? emp.pixKey
                                    : maskPixKey(emp.pixKey)
                                  : '—'}
                              </span>
                              {emp.pixKey && isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedPixIds((prev) => ({
                                      ...prev,
                                      [emp.id]: !prev[emp.id]
                                    }))
                                  }
                                  title={pixRevealed ? 'Ocultar PIX' : 'Revelar PIX (Admin)'}
                                  className="text-cyan-400 hover:text-cyan-300"
                                >
                                  {pixRevealed ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="font-semibold text-primary-theme">
                              {formatBRL(emp.monthlyCompensationCents + (emp.benefitsCents || 0))}
                            </div>
                            {(emp.benefitsCents || 0) > 0 && (
                              <div className="text-muted-theme">
                                Base {formatBRL(emp.monthlyCompensationCents)} + Benef.{' '}
                                {formatBRL(emp.benefitsCents || 0)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(emp)}
                                title="Editar"
                                className="p-1.5 rounded-lg text-secondary-theme hover:text-primary-theme"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {emp.active ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTerminatingEmp(emp);
                                    setTerminationDate(today);
                                    setTerminationReason('');
                                  }}
                                  title="Registrar Desligamento"
                                  className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/10"
                                >
                                  <UserMinus className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void db.employees.update(emp.id, {
                                      active: true,
                                      terminationDate: undefined,
                                      terminationReason: undefined,
                                      updatedAt: new Date().toISOString()
                                    })
                                  }
                                  title="Reativar"
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 font-semibold"
                                >
                                  Reativar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void db.employees.delete(emp.id)}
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
        </>
      )}

      {/* Modal Cadastro/Edição de Colaborador */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEmp ? 'Editar Colaborador' : 'Novo Colaborador'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Nome completo *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">E-mail (p/ comissões)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Cargo *</label>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Departamento</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Comercial, Operações..."
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Gestor direto</label>
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Vínculo</label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              >
                <option value="clt">CLT</option>
                <option value="pj">PJ</option>
                <option value="socio">Pró-labore / Sócio</option>
                <option value="estagio">Estágio</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Salário / Pró-labore (R$) *</label>
              <input
                type="text"
                required
                value={compInput}
                onChange={(e) => setCompInput(e.target.value)}
                placeholder="3500,00"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Benefícios VR/Plano (R$)</label>
              <input
                type="text"
                value={benefitsInput}
                onChange={(e) => setBenefitsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">
                Vale-Transporte Recebido (R$) — desc. 6% CLT
              </label>
              <input
                type="text"
                value={vtInput}
                onChange={(e) => setVtInput(e.target.value)}
                placeholder="0,00"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Dependentes (IRRF)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={dependentsInput}
                onChange={(e) => setDependentsInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Comissão Comercial (%) — editável apenas por Admin e RH
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              disabled={!isHrOrAdmin}
              value={commissionInput}
              onChange={(e) => setCommissionInput(e.target.value)}
              className="w-full sm:w-48 surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Centro de Custo</label>
              <select
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Data de Admissão</label>
              <input
                type="date"
                required
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">
                CPF / CNPJ (salvo apenas com hash SHA-256 + máscara)
              </label>
              <input
                type="text"
                value={rawDocument}
                onChange={(e) => setRawDocument(e.target.value)}
                placeholder={editingEmp?.documentMasked || '000.000.000-00'}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Chave PIX (mascarada na tela)</label>
              <input
                type="text"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="CPF, e-mail, telefone ou aleatória"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-secondary-theme mb-1">Código Motorista (Checklist)</label>
              <input
                type="text"
                value={driverCode}
                onChange={(e) => setDriverCode(e.target.value.toUpperCase())}
                placeholder="Ex.: MOT-01"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Categoria CNH</label>
              <input
                type="text"
                value={cnhCategory}
                onChange={(e) => setCnhCategory(e.target.value.toUpperCase())}
                placeholder="Ex.: B, AB, D"
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme uppercase"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento CNH</label>
              <input
                type="date"
                value={cnhExpiresAt}
                onChange={(e) => setCnhExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <label className="flex items-center gap-2 text-primary-theme cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={cnhEar}
                onChange={(e) => setCnhEar(e.target.checked)}
                className="rounded"
              />
              CNH com EAR (Passageiros)
            </label>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. Curso Escolar</label>
              <input
                type="date"
                value={schoolCourseExpiresAt}
                onChange={(e) => setSchoolCourseExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. Curso Passageiros</label>
              <input
                type="date"
                value={passengerCourseExpiresAt}
                onChange={(e) => setPassengerCourseExpiresAt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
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
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Colaborador
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Desligamento */}
      <Modal
        open={Boolean(terminatingEmp)}
        onClose={() => setTerminatingEmp(null)}
        title={`Registrar Desligamento — ${terminatingEmp?.name || ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmTerminate} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Data do Desligamento</label>
            <input
              type="date"
              required
              value={terminationDate}
              onChange={(e) => setTerminationDate(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Categoria do Desligamento</label>
            <select
              value={terminationCategory}
              onChange={(e) => setTerminationCategory(e.target.value as TerminationCategory)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            >
              {(Object.keys(TERMINATION_CATEGORY_LABELS) as TerminationCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {TERMINATION_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Detalhamento / Observações</label>
            <input
              type="text"
              value={terminationReason}
              onChange={(e) => setTerminationReason(e.target.value)}
              placeholder="Pedido de demissão, redução de quadro, término de contrato..."
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTerminatingEmp(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold"
            >
              Confirmar Desligamento
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
