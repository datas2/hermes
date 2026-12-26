import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, ExternalLink, MapPin, Plus, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';

export function FieldVisitsPage() {
  const { fieldVisits, partners, workOrders, employees } = useFinanceData();
  const today = todayISO();
  const [modalOpen, setModalOpen] = useState(false);

  const [partnerId, setPartnerId] = useState('');
  const [workOrderId, setWorkOrderId] = useState('');
  const [title, setTitle] = useState('');
  const [visitDate, setVisitDate] = useState(today);
  const [durationHours, setDurationHours] = useState(2);
  const [assignee, setAssignee] = useState('');

  const customers = useMemo(() => partners.filter((p) => p.role !== 'supplier'), [partners]);
  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId || !title.trim()) return;
    const now = new Date().toISOString();
    await db.fieldVisits.put({
      id: crypto.randomUUID(),
      partnerId,
      workOrderId: workOrderId || null,
      title: title.trim(),
      visitDate,
      durationHours,
      assignee: assignee.trim() || undefined,
      status: 'scheduled',
      createdAt: now,
      updatedAt: now
    });
    setTitle('');
    setModalOpen(false);
  };

  const buildMapsUrl = (partnerIdRef: string) => {
    const p = partnerMap.get(partnerIdRef);
    if (!p) return null;
    const query = [p.street, p.streetNumber, p.city, p.state].filter(Boolean).join(', ');
    if (!query) return null;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Calendar className="w-5 h-5 text-cyan-400" />
            Agenda de Visitas &amp; Roteiros em Campo
          </h3>
          <p className="text-base text-secondary-theme">
            Organize atendimentos presenciais por data e Cidade/UF com atalho de rota no mapa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPartnerId(customers[0]?.id || '');
            setAssignee(employees[0]?.name || '');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Agendar Visita
        </button>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse text-base">
          <thead>
            <tr className="border-b border-theme uppercase text-muted-theme">
              <th className="py-3 px-4">Data</th>
              <th className="py-3 px-4">Visita / Técnico</th>
              <th className="py-3 px-4">Cliente &amp; Cidade/UF</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {fieldVisits.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-secondary-theme">
                  Nenhuma visita técnica agendada.
                </td>
              </tr>
            ) : (
              fieldVisits.map((v) => {
                const p = partnerMap.get(v.partnerId);
                const mapsUrl = buildMapsUrl(v.partnerId);
                return (
                  <tr key={v.id} className="hover:bg-slate-800/20">
                    <td className="py-3 px-4 font-semibold text-primary-theme">
                      {formatDateBR(v.visitDate)}
                      {v.durationHours ? (
                        <span className="block text-muted-theme font-normal">
                          {v.durationHours}h
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-primary-theme">{v.title}</p>
                      {v.assignee && <p className="text-muted-theme">Técnico: {v.assignee}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-primary-theme">{p?.name || '—'}</p>
                      <p className="text-muted-theme inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {[p?.city, p?.state].filter(Boolean).join('/') || 'Sem endereço'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-medium ${
                          v.status === 'done'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-cyan-500/15 text-cyan-400'
                        }`}
                      >
                        {v.status === 'done' ? 'Realizada' : 'Agendada'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir rota no Google Maps"
                          className="inline-flex p-1.5 text-cyan-400 mr-1"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {v.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() =>
                            void db.fieldVisits.update(v.id, {
                              status: 'done',
                              updatedAt: new Date().toISOString()
                            })
                          }
                          title="Marcar visita como realizada"
                          className="p-1.5 text-emerald-400 mr-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void db.fieldVisits.delete(v.id)}
                        className="p-1.5 text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Agendar Visita em Campo">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Objetivo da Visita</label>
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Instalação e testes no local"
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
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({[c.city, c.state].filter(Boolean).join('/') || 'Sem UF'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">OS Vinculada (opcional)</label>
              <select
                value={workOrderId}
                onChange={(e) => setWorkOrderId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Nenhuma</option>
                {workOrders.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Data</label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Responsável / Técnico</label>
              <input
                type="text"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Duração Estimada (horas)</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value) || 1)}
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
              Agendar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
