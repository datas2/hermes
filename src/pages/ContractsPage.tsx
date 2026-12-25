import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileCheck2, Plus, RefreshCw, XCircle } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeContractMetrics } from '../lib/commercialPlus';
import { addMonthsISO, formatBRL, formatDateBR, formatPercent, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { CustomerContract } from '../types/finance';

export function ContractsPage() {
  const { contracts, partners } = useFinanceData();
  const today = todayISO();
  const [modalOpen, setModalOpen] = useState(false);
  const [cancelModalContract, setCancelModalContract] = useState<CustomerContract | null>(null);
  const [churnReason, setChurnReason] = useState('');

  // Form
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [monthlyInput, setMonthlyInput] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addMonthsISO(today, 12));
  const [adjustmentIndex, setAdjustmentIndex] = useState('IPCA');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
  const summary = useMemo(() => computeContractMetrics(contracts, today), [contracts, today]);
  const in30Days = addMonthsISO(today, 1);

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyValueCents = parseBRLInput(monthlyInput);
    if (!title.trim() || !partnerId || monthlyValueCents <= 0) return;
    const now = new Date().toISOString();
    await db.contracts.put({
      id: crypto.randomUUID(),
      partnerId,
      title: title.trim(),
      monthlyValueCents,
      startDate,
      endDate,
      adjustmentIndex,
      status: 'active',
      createdAt: now,
      updatedAt: now
    });
    setTitle('');
    setMonthlyInput('');
    setModalOpen(false);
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
    if (!cancelModalContract) return;
    await db.contracts.update(cancelModalContract.id, {
      status: 'cancelled',
      churnReason: churnReason.trim() || 'Não informado',
      cancelledAt: today,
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
          onClick={() => {
            setPartnerId(partners[0]?.id || '');
            setModalOpen(true);
          }}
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
                  return (
                    <tr key={c.id} className="hover:bg-slate-800/20">
                      <td className="py-3 px-4">
                        <p className="font-medium text-primary-theme">{c.title}</p>
                        <p className="text-muted-theme">{p?.name || 'Cliente'}</p>
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {formatDateBR(c.startDate)} → {formatDateBR(c.endDate)}
                        {expiring && (
                          <span className="ml-2 text-amber-400 font-semibold">(Vence em breve)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">{c.adjustmentIndex || '—'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                            c.status === 'cancelled'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {c.status === 'cancelled' ? 'Cancelado (Churn)' : 'Ativo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-400">
                        {formatBRL(c.monthlyValueCents)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {c.status !== 'cancelled' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleRenewContract(c)}
                              title="Renovar +12 meses"
                              className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10 mr-1"
                            >
                              <RefreshCw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setCancelModalContract(c)}
                              title="Registrar Cancelamento (Churn)"
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Novo Contrato Recorrente">
        <form onSubmit={(e) => void handleSaveContract(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Título do Contrato</label>
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Cliente</label>
              <select
                required
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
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
              <label className="block text-secondary-theme mb-1">Mensalidade (R$)</label>
              <input
                required
                type="text"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Início</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Fim / Renovação</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Índice de Reajuste</label>
              <input
                type="text"
                value={adjustmentIndex}
                onChange={(e) => setAdjustmentIndex(e.target.value)}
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
              Salvar Contrato
            </button>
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
            <label className="block text-secondary-theme mb-1">Motivo do Cancelamento</label>
            <input
              required
              type="text"
              value={churnReason}
              onChange={(e) => setChurnReason(e.target.value)}
              placeholder="Ex: Corte de custos, encerrou operação, migrou..."
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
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
