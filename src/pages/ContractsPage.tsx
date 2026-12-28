import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileCheck2,
  Plus,
  RefreshCw,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { computeContractMetrics } from '../lib/commercialPlus';
import { addMonthsISO, formatBRL, formatDateBR, formatPercent, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { ContractRecurrence, ContractStatus, CustomerContract } from '../types/finance';

const CONTRACT_STATUS_META: Record<ContractStatus, { label: string; cls: string }> = {
  negotiating: { label: 'Aguardando Negociação', cls: 'bg-amber-500/15 text-amber-400' },
  review: { label: 'Em Revisão', cls: 'bg-cyan-500/15 text-cyan-400' },
  active: { label: 'Ativo', cls: 'bg-emerald-500/15 text-emerald-400' },
  renewing: { label: 'Em Renovação', cls: 'bg-indigo-500/15 text-indigo-400' },
  cancelled: { label: 'Cancelado', cls: 'bg-rose-500/15 text-rose-400' }
};

const RECURRENCE_LABELS: Record<ContractRecurrence, string> = {
  unica: 'Única',
  semanal: 'Semanal',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral'
};

export function ContractsPage() {
  const { user } = useAuth();
  const { contracts, partners } = useFinanceData();
  const today = todayISO();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<CustomerContract | null>(null);
  const [cancelModalContract, setCancelModalContract] = useState<CustomerContract | null>(null);
  const [churnReason, setChurnReason] = useState('');

  // Form
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [monthlyInput, setMonthlyInput] = useState('');
  const [recurrence, setRecurrence] = useState<ContractRecurrence>('mensal');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addMonthsISO(today, 12));
  const [adjustmentIndex, setAdjustmentIndex] = useState('IPCA');
  const [contractStatus, setContractStatus] = useState<ContractStatus>('negotiating');

  const nextContractCode = useMemo(() => {
    let maxCtr = 0;
    for (const c of contracts) {
      const m = (c.code || '').match(/^CTR-(\d+)$/i);
      if (m) maxCtr = Math.max(maxCtr, Number(m[1]) || 0);
    }
    return `CTR-${maxCtr + 1}`;
  }, [contracts]);

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const summary = useMemo(() => computeContractMetrics(contracts, today), [contracts, today]);
  const in30Days = addMonthsISO(today, 1);

  const openNewContract = () => {
    setEditingContract(null);
    setTitle('');
    setPartnerId(partners[0]?.id || '');
    setMonthlyInput('');
    setRecurrence('mensal');
    setStartDate(today);
    setEndDate(addMonthsISO(today, 12));
    setAdjustmentIndex('IPCA');
    setContractStatus('negotiating');
    setModalOpen(true);
  };

  const openContractDetail = (c: CustomerContract) => {
    setEditingContract(c);
    setTitle(c.title);
    setPartnerId(c.partnerId);
    setMonthlyInput((c.monthlyValueCents / 100).toFixed(2).replace('.', ','));
    setRecurrence(c.recurrence || 'mensal');
    setStartDate(c.startDate);
    setEndDate(c.endDate);
    setAdjustmentIndex(c.adjustmentIndex || 'IPCA');
    setContractStatus(c.status);
    setModalOpen(true);
  };

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingContract?.status === 'cancelled') return;
    const monthlyValueCents = parseBRLInput(monthlyInput);
    if (!title.trim() || !partnerId || monthlyValueCents <= 0) return;
    const now = new Date().toISOString();

    if (editingContract) {
      await db.contracts.update(editingContract.id, {
        partnerId,
        title: title.trim(),
        monthlyValueCents,
        recurrence,
        startDate,
        endDate,
        adjustmentIndex,
        status: contractStatus,
        updatedAt: now
      });
    } else {
      await db.contracts.put({
        id: crypto.randomUUID(),
        code: nextContractCode,
        partnerId,
        title: title.trim(),
        monthlyValueCents,
        recurrence,
        startDate,
        endDate,
        adjustmentIndex,
        status: 'negotiating',
        createdAt: now,
        updatedAt: now
      });
    }
    setTitle('');
    setMonthlyInput('');
    setEditingContract(null);
    setModalOpen(false);
  };

  const handleSetStatus = async (c: CustomerContract, status: ContractStatus) => {
    await db.contracts.update(c.id, {
      status,
      updatedAt: new Date().toISOString()
    });
  };

  const handleRenewContract = async (c: CustomerContract) => {
    await db.contracts.update(c.id, {
      endDate: addMonthsISO(c.endDate, 12),
      status: 'active',
      updatedAt: new Date().toISOString()
    });
  };

  const handleCancelContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalContract || !churnReason.trim()) return;
    await db.contracts.update(cancelModalContract.id, {
      status: 'cancelled',
      churnReason: churnReason.trim().slice(0, 120),
      cancelledBy: user?.email || user?.name || 'usuário',
      cancelledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    setCancelModalContract(null);
    setChurnReason('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Contratos Ativos</p>
          <p className="text-2xl font-bold text-primary-theme mt-1">{summary.activeCount}</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">MRR Contratado</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">
            {formatBRL(summary.activeMrrCents)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Renovam em 30 dias</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">{summary.expiringSoonCount}</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-base text-secondary-theme">Taxa de Churn</p>
          <p className="text-2xl font-bold text-rose-400 mt-1">
            {formatPercent(summary.churnRate, 1)}
          </p>
        </div>
      </div>

      {summary.expiringSoonCount > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center gap-3 text-base text-amber-300">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <span>
            Existem <strong>{summary.expiringSoonCount}</strong> contrato(s) vencendo nos próximos
            30 dias. Avalie reajuste ({`IPCA / IGP-M`}) e renovação.
          </span>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-emerald-400" />
          Carteira de Contratos Recorrentes
        </h3>
        <button
          type="button"
          onClick={openNewContract}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Contrato
        </button>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Contrato / Cliente</th>
                <th className="py-3 px-4">Vigência</th>
                <th className="py-3 px-4">Índice</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Mensalidade</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {contracts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-secondary-theme">
                    Nenhum contrato recorrente ativo. Contratos são criados automaticamente ao
                    ganhar vendas recorrentes no CRM.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => {
                  const p = partnerMap.get(c.partnerId);
                  const expiring = c.status !== 'cancelled' && c.endDate <= in30Days;
                  const meta = CONTRACT_STATUS_META[c.status] || CONTRACT_STATUS_META.active;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => openContractDetail(c)}
                      className="hover:bg-slate-800/20 cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-primary-theme">
                          {c.code ? `${c.code} — ` : ''}
                          {c.title}
                        </p>
                        <p className="text-muted-theme">
                          {p?.name || 'Cliente'} ·{' '}
                          {RECURRENCE_LABELS[c.recurrence || 'mensal']}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {formatDateBR(c.startDate)} → {formatDateBR(c.endDate)}
                        {expiring && (
                          <span className="ml-2 text-amber-400 font-semibold">(Vence em breve)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">{c.adjustmentIndex || '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full font-medium ${meta.cls}`}>
                          {meta.label}
                        </span>
                        {c.status === 'cancelled' && c.churnReason && (
                          <div className="text-rose-400 mt-1 max-w-xs">
                            Por {c.cancelledBy || '—'} em{' '}
                            {c.cancelledAt ? formatDateBR(c.cancelledAt) : '—'}: {c.churnReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-400">
                        {formatBRL(c.monthlyValueCents)}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.status !== 'cancelled' && (
                          <div className="inline-flex items-center gap-1">
                            {c.status !== 'review' && (
                              <button
                                type="button"
                                onClick={() => void handleSetStatus(c, 'review')}
                                title="Mover para Em Revisão"
                                className="px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-400 font-semibold inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Revisão
                              </button>
                            )}
                            {c.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => void handleSetStatus(c, 'active')}
                                title="Ativar Contrato"
                                className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Ativar
                              </button>
                            )}
                            {c.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => void handleRenewContract(c)}
                                title="Renovar +12 meses"
                                className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setCancelModalContract(c)}
                              title="Cancelar Contrato"
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingContract(null);
        }}
        title={
          editingContract
            ? editingContract.status === 'cancelled'
              ? `Contrato Cancelado — ${editingContract.code || editingContract.title}`
              : `Editar Contrato — ${editingContract.code || editingContract.title}`
            : 'Novo Contrato Recorrente'
        }
      >
        <form onSubmit={(e) => void handleSaveContract(e)} className="space-y-4 text-base">
          {editingContract?.status === 'cancelled' && (
            <div className="rounded-xl p-3 border border-rose-500/40 bg-rose-500/10 space-y-1 text-base">
              <div className="font-bold text-rose-400">Contrato Cancelado (somente leitura)</div>
              <p className="text-primary-theme">
                <strong>Quem cancelou:</strong> {editingContract.cancelledBy || '—'} ·{' '}
                <strong>Quando:</strong>{' '}
                {editingContract.cancelledAt ? formatDateBR(editingContract.cancelledAt) : '—'}
              </p>
              <p className="text-secondary-theme">
                <strong>Motivo:</strong> {editingContract.churnReason || 'Não informado'}
              </p>
            </div>
          )}

          <div>
            <label className="block text-secondary-theme mb-1">Título do Contrato</label>
            <input
              required
              disabled={editingContract?.status === 'cancelled'}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Cliente</label>
              <select
                required
                disabled={editingContract?.status === 'cancelled'}
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              >
                <option value="">Selecione...</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Valor (R$)</label>
              <input
                required
                disabled={editingContract?.status === 'cancelled'}
                type="text"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Recorrência</label>
              <select
                disabled={editingContract?.status === 'cancelled'}
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as ContractRecurrence)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              >
                {(Object.keys(RECURRENCE_LABELS) as ContractRecurrence[]).map((r) => (
                  <option key={r} value={r}>
                    {RECURRENCE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Índice de Reajuste</label>
              <input
                disabled={editingContract?.status === 'cancelled'}
                type="text"
                value={adjustmentIndex}
                onChange={(e) => setAdjustmentIndex(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Início</label>
              <input
                disabled={editingContract?.status === 'cancelled'}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Fim / Renovação</label>
              <input
                disabled={editingContract?.status === 'cancelled'}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme disabled:opacity-70"
              />
            </div>
            {editingContract && editingContract.status !== 'cancelled' && (
              <div className="sm:col-span-2">
                <label className="block text-secondary-theme mb-1">Status</label>
                <select
                  value={contractStatus}
                  onChange={(e) => setContractStatus(e.target.value as ContractStatus)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="negotiating">Aguardando Negociação</option>
                  <option value="review">Em Revisão</option>
                  <option value="active">Ativo</option>
                  <option value="renewing">Em Renovação</option>
                </select>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingContract(null);
              }}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              {editingContract?.status === 'cancelled' ? 'Fechar' : 'Cancelar'}
            </button>
            {editingContract?.status !== 'cancelled' && (
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                {editingContract ? 'Salvar Alterações' : 'Salvar Contrato'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelModalContract)}
        onClose={() => setCancelModalContract(null)}
        title="Registrar Cancelamento (Churn)"
        subtitle={cancelModalContract?.title}
      >
        <form onSubmit={(e) => void handleCancelContract(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">
              Motivo do Cancelamento (máx. 120 caracteres) *
            </label>
            <input
              required
              type="text"
              maxLength={120}
              value={churnReason}
              onChange={(e) => setChurnReason(e.target.value)}
              placeholder="Ex: Corte de custos, encerrou operação, migrou..."
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <div className="text-secondary-theme text-right mt-1">{churnReason.length}/120</div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelModalContract(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Voltar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-rose-500 text-slate-950 font-semibold"
            >
              Confirmar Churn
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
