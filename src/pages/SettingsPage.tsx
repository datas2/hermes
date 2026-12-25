import React, { useState } from 'react';
import { Download, FolderTree, Plus, Tags, Upload } from 'lucide-react';
import { db, exportBackupJson, importBackupJson } from '../db/database';
import { useFinanceData } from '../db/hooks';
import type { DreGroup } from '../types/finance';

const DRE_GROUP_LABELS: Record<DreGroup, string> = {
  receita_bruta: 'Receita Bruta',
  deducoes_impostos: 'Deduções / Impostos',
  custos_variaveis: 'Custos Variáveis / CMV',
  despesas_operacionais: 'Despesas Operacionais',
  resultado_financeiro: 'Resultado Financeiro',
  investimentos_distribuicao: 'Investimentos / Distribuição',
  transferencia: 'Transferência'
};

export function SettingsPage() {
  const { categories, costCenters } = useFinanceData();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<DreGroup>('despesas_operacionais');
  const [newCatType, setNewCatType] = useState<'income' | 'expense'>('expense');

  const [newCcName, setNewCcName] = useState('');
  const [newCcCode, setNewCcCode] = useState('');

  const handleExport = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hermes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Backup exportado com sucesso.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      setStatusMessage(
        `Backup restaurado: ${res.counts.accounts} conta(s), ${res.counts.transactions} lançamento(s), ${res.counts.snapshots} snapshot(s).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Erro ao importar backup.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const now = new Date().toISOString();
    await db.categories.put({
      id: crypto.randomUUID(),
      name: newCatName.trim(),
      dreGroup: newCatGroup,
      type: newCatType,
      color: newCatType === 'income' ? '#10b981' : '#f43f5e',
      active: true,
      createdAt: now,
      updatedAt: now
    });
    setNewCatName('');
  };

  const handleAddCostCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCcName.trim()) return;
    const now = new Date().toISOString();
    await db.costCenters.put({
      id: crypto.randomUUID(),
      name: newCcName.trim(),
      code: newCcCode.trim() || String(costCenters.length + 1).padStart(3, '0'),
      active: true,
      createdAt: now,
      updatedAt: now
    });
    setNewCcName('');
    setNewCcCode('');
  };

  return (
    <div className="space-y-6">
      {/* Backup & Restore */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-primary-theme">
            Backup &amp; Portabilidade (IndexedDB)
          </h3>
          <p className="text-base text-secondary-theme mt-1">
            Exporte todos os seus dados (contas, cartões, lançamentos, anexos, OFX e snapshots) em
            um arquivo <code className="font-mono">.json</code> ou restaure em outro navegador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Download className="w-4 h-4" />
            Exportar Backup (.json)
          </button>

          <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl surface-elevated hover:border-cyan-500/40 text-cyan-400 font-semibold text-base px-4 py-2.5">
            <Upload className="w-4 h-4" />
            Restaurar Backup (.json)
            <input type="file" accept=".json" onChange={(e) => void handleImport(e)} className="hidden" />
          </label>
        </div>

        {statusMessage && (
          <p className="text-base text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
            {statusMessage}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Plano de Contas DRE */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-emerald-400" />
            Plano de Contas (DRE)
          </h3>

          <form onSubmit={(e) => void handleAddCategory(e)} className="flex flex-wrap gap-2 text-base">
            <input
              type="text"
              placeholder="Nova categoria..."
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="flex-1 min-w-36 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <select
              value={newCatGroup}
              onChange={(e) => {
                const g = e.target.value as DreGroup;
                setNewCatGroup(g);
                setNewCatType(g === 'receita_bruta' ? 'income' : 'expense');
              }}
              className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {Object.entries(DRE_GROUP_LABELS)
                .filter(([k]) => k !== 'transferencia')
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
          </form>

          <div className="space-y-1.5 max-h-72 overflow-y-auto text-base">
            {categories.map((c) => (
              <div
                key={c.id}
                className="surface-elevated rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-primary-theme font-medium">{c.name}</span>
                <span className="text-base text-muted-theme">{DRE_GROUP_LABELS[c.dreGroup]}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Centros de Custo */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <Tags className="w-4 h-4 text-cyan-400" />
            Centros de Custo
          </h3>

          <form onSubmit={(e) => void handleAddCostCenter(e)} className="flex flex-wrap gap-2 text-base">
            <input
              type="text"
              placeholder="Código (ex: 004)"
              value={newCcCode}
              onChange={(e) => setNewCcCode(e.target.value)}
              className="w-28 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <input
              type="text"
              placeholder="Nome do centro de custo..."
              value={newCcName}
              onChange={(e) => setNewCcName(e.target.value)}
              className="flex-1 min-w-36 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
          </form>

          <div className="space-y-1.5 max-h-72 overflow-y-auto text-base">
            {costCenters.map((cc) => (
              <div
                key={cc.id}
                className="surface-elevated rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-primary-theme font-medium">{cc.name}</span>
                <span className="text-base font-mono text-muted-theme">{cc.code}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
