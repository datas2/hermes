import React, { useMemo, useState } from 'react';
import { HeartHandshake, Plus, Smile } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computeCustomerHealthScores, computeOperationsMetrics } from '../lib/operationsCs';
import { formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';

export function CustomerSuccessPage() {
  const { partners, tickets, npsSurveys, transactions, workOrders } = useFinanceData();
  const today = todayISO();
  const [modalOpen, setModalOpen] = useState(false);

  const [partnerId, setPartnerId] = useState('');
  const [score, setScore] = useState(9);
  const [comment, setComment] = useState('');

  const customers = useMemo(() => partners.filter((p) => p.role !== 'supplier'), [partners]);
  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const healthList = useMemo(
    () => computeCustomerHealthScores(partners, tickets, npsSurveys, transactions, today),
    [partners, tickets, npsSurveys, transactions, today]
  );

  const opMetrics = useMemo(
    () => computeOperationsMetrics(workOrders, tickets, npsSurveys, today),
    [workOrders, tickets, npsSurveys, today]
  );

  const handleSaveNps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId) return;
    const now = new Date().toISOString();
    await db.npsSurveys.put({
      id: crypto.randomUUID(),
      partnerId,
      score,
      comment: comment.trim() || undefined,
      respondedAt: today,
      createdAt: now
    });
    setComment('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>NPS Geral</span>
            <Smile className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {opMetrics.npsScore !== null ? opMetrics.npsScore : '—'}
          </p>
          <p className="text-muted-theme mt-1">{npsSurveys.length} resposta(s)</p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-secondary-theme">
            <span>Clientes em Risco</span>
            <HeartHandshake className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-2">
            {healthList.filter((h) => h.status === 'Risco').length}
          </p>
          <p className="text-muted-theme mt-1">Saúde abaixo de 50/100</p>
        </div>

        <div className="surface-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-secondary-theme">Pesquisa NPS</p>
            <p className="text-muted-theme">Registrar retorno do cliente</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPartnerId(customers[0]?.id || '');
              setScore(9);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold px-4 py-2.5"
          >
            <Plus className="w-4 h-4" />
            Registrar NPS
          </button>
        </div>
      </div>

      {/* Customer Health Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-theme">
          <h3 className="font-semibold text-primary-theme">
            Health Score da Carteira (Chamados + Financeiro + NPS)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Localização</th>
                <th className="py-3 px-4">Chamados Abertos</th>
                <th className="py-3 px-4">Faturas Atrasadas</th>
                <th className="py-3 px-4">Último NPS</th>
                <th className="py-3 px-4 text-right">Saúde (0–100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {healthList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-secondary-theme">
                    Nenhum cliente cadastrado.
                  </td>
                </tr>
              ) : (
                healthList.map((h) => (
                  <tr key={h.partnerId} className="hover:bg-slate-800/20">
                    <td className="py-3 px-4 font-medium text-primary-theme">{h.partnerName}</td>
                    <td className="py-3 px-4 text-secondary-theme">{h.cityState}</td>
                    <td className="py-3 px-4 text-secondary-theme">{h.openTickets}</td>
                    <td className="py-3 px-4 text-secondary-theme">{h.overdueInvoices}</td>
                    <td className="py-3 px-4 text-secondary-theme">
                      {h.latestNps !== null ? `${h.latestNps}/10` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`px-3 py-1 rounded-full font-semibold ${
                          h.status === 'Saudável'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : h.status === 'Atenção'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {h.score} ({h.status})
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent NPS */}
      {npsSurveys.length > 0 && (
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h4 className="font-semibold text-primary-theme">Respostas NPS Recentes</h4>
          <div className="space-y-2">
            {npsSurveys.slice(0, 6).map((n) => (
              <div key={n.id} className="surface-elevated rounded-xl px-4 py-2.5 flex justify-between gap-3">
                <div>
                  <span className="font-semibold text-primary-theme">
                    {partnerMap.get(n.partnerId)?.name || 'Cliente'}
                  </span>
                  {n.comment && <span className="text-secondary-theme ml-2">— &ldquo;{n.comment}&rdquo;</span>}
                </div>
                <span className="font-bold text-cyan-400 whitespace-nowrap">
                  Nota {n.score}/10 ({formatDateBR(n.respondedAt)})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Registrar Pesquisa NPS">
        <form onSubmit={(e) => void handleSaveNps(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Cliente</label>
            <select
              required
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Nota (0 a 10): {score}</label>
            <input
              type="range"
              min={0}
              max={10}
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Comentário (opcional)</label>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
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
              Salvar NPS
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
