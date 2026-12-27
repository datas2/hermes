import React, { useState } from 'react';
import { Download, FolderTree, Lock, Plus, ShieldAlert, ShieldCheck, Sparkles, Tags, Unlock, Upload } from 'lucide-react';
import { db, exportBackupJson, importBackupJson } from '../db/database';
import {
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupEnvelope
} from '../lib/backupCrypto';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { loadDemoData } from '../lib/demoSeed';
import { currentMonthISO, formatDateBR, formatMonthBR, parseBRLInput } from '../lib/format';
import { AdminCockpitPage } from './AdminCockpitPage';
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
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [settingsTab, setSettingsTab] = useState<'general' | 'admin'>('general');
  const { categories, costCenters, closedMonths, financeSettings } = useFinanceData();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [monthToClose, setMonthToClose] = useState(currentMonthISO());
  const [reserveMonths, setReserveMonths] = useState(
    () => financeSettings?.emergencyReserveMonths ?? 6
  );
  const [approvalLimitInput, setApprovalLimitInput] = useState(() =>
    ((financeSettings?.purchaseApprovalLimitCents ?? 500_000) / 100).toFixed(2).replace('.', ',')
  );
  const [slaCritical, setSlaCritical] = useState(
    () => financeSettings?.slaPolicy?.criticalHours ?? 4
  );
  const [slaHigh, setSlaHigh] = useState(() => financeSettings?.slaPolicy?.highHours ?? 8);
  const [slaMedium, setSlaMedium] = useState(() => financeSettings?.slaPolicy?.mediumHours ?? 24);
  const [slaLow, setSlaLow] = useState(() => financeSettings?.slaPolicy?.lowHours ?? 48);

  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<DreGroup>('despesas_operacionais');
  const [newCatType, setNewCatType] = useState<'income' | 'expense'>('expense');

  const [newCcName, setNewCcName] = useState('');
  const [newCcCode, setNewCcCode] = useState('');
  const [backupPassword, setBackupPassword] = useState('');

  const handleExport = async () => {
    const json = await exportBackupJson();
    const payload = backupPassword.trim()
      ? await encryptBackupText(json, backupPassword.trim())
      : json;
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupPassword.trim()
      ? `hermes-backup-${new Date().toISOString().slice(0, 10)}.enc.json`
      : `hermes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(
      backupPassword.trim()
        ? 'Backup criptografado (AES-256-GCM) exportado com sucesso.'
        : 'Backup exportado com sucesso.'
    );
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const plainJson = isEncryptedBackupEnvelope(rawText)
        ? await decryptBackupText(rawText, backupPassword.trim())
        : rawText;
      const res = await importBackupJson(plainJson);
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

  const handleCloseMonth = async () => {
    const exists = closedMonths.some((c) => c.month === monthToClose);
    if (exists) return;
    await db.closedMonths.put({
      month: monthToClose,
      closedBy: user?.email || 'sistema',
      closedAt: new Date().toISOString()
    });
    setStatusMessage(`Mês ${formatMonthBR(monthToClose)} fechado com sucesso.`);
  };

  const handleReopenMonth = async (month: string) => {
    if (user?.role !== 'admin') {
      setStatusMessage('Apenas usuários Admin podem reabrir um mês fechado.');
      return;
    }
    await db.closedMonths.delete(month);
    setStatusMessage(`Mês ${formatMonthBR(month)} reaberto.`);
  };

  const handleSaveReserveMonths = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.financeSettings.put({
      id: 'default',
      emergencyReserveMonths: Math.max(1, Math.min(24, reserveMonths)),
      monthlySalesTargetCents: financeSettings?.monthlySalesTargetCents,
      purchaseApprovalLimitCents: parseBRLInput(approvalLimitInput),
      slaPolicy:
        user?.role === 'admin'
          ? {
              criticalHours: Math.max(1, slaCritical),
              highHours: Math.max(1, slaHigh),
              mediumHours: Math.max(1, slaMedium),
              lowHours: Math.max(1, slaLow),
              updatedBy: user.name || user.email,
              updatedAt: now
            }
          : financeSettings?.slaPolicy,
      updatedAt: now
    });
    setStatusMessage('Parâmetros e Política de SLA atualizados.');
  };

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => setSettingsTab('general')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
              settingsTab === 'general'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-secondary-theme hover:text-primary-theme'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Parâmetros &amp; Backup
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('admin')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
              settingsTab === 'admin'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-secondary-theme hover:text-primary-theme'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Cockpit Admin &amp; ReBAC
          </button>
        </div>
      )}

      {settingsTab === 'admin' && isAdmin ? (
        <AdminCockpitPage />
      ) : (
        <>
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
          <input
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            placeholder="Senha opcional (AES-256) p/ exportar/abrir"
            className="w-72 surface-elevated rounded-xl px-3.5 py-2.5 text-base text-primary-theme"
          />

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

          <button
            type="button"
            onClick={async () => {
              await loadDemoData();
              setStatusMessage('Dados de demonstração carregados com sucesso (6 meses).');
            }}
            className="inline-flex items-center gap-2 rounded-xl surface-elevated hover:border-amber-500/40 text-amber-400 font-semibold text-base px-4 py-2.5"
          >
            <Sparkles className="w-4 h-4" />
            Carregar Dados Demo
          </button>
        </div>

        {statusMessage && (
          <p className="text-base text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
            {statusMessage}
          </p>
        )}
      </div>

      {/* Fechamento Mensal & Meta Reserva */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" />
              Fechamento Mensal (Trava de Período)
            </h3>
            <p className="text-base text-secondary-theme mt-1">
              Bloqueia criação, edição, baixa ou conciliação em meses fechados. Apenas{' '}
              <strong>Admin</strong> pode reabrir.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={monthToClose}
              onChange={(e) => setMonthToClose(e.target.value)}
              className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
            />
            <button
              type="button"
              onClick={() => void handleCloseMonth()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-base px-4 py-2"
            >
              <Lock className="w-4 h-4" />
              Fechar Mês
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {closedMonths.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum mês fechado.</p>
            ) : (
              closedMonths
                .slice()
                .sort((a, b) => b.month.localeCompare(a.month))
                .map((cm) => (
                  <div
                    key={cm.month}
                    className="surface-elevated rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-base"
                  >
                    <div>
                      <span className="font-semibold text-primary-theme">
                        {formatMonthBR(cm.month)}
                      </span>
                      <span className="text-muted-theme ml-2">
                        por {cm.closedBy} em {formatDateBR(cm.closedAt)}
                      </span>
                    </div>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => void handleReopenMonth(cm.month)}
                        className="inline-flex items-center gap-1 text-cyan-400 hover:underline font-medium"
                      >
                        <Unlock className="w-4 h-4" />
                        Reabrir
                      </button>
                    )}
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Calibração de Métricas MPME
            </h3>
            <p className="text-base text-secondary-theme mt-1">
              Defina quantos meses de despesas operacionais representam uma Reserva de Emergência
              saudável para o seu negócio.
            </p>
          </div>

          <form onSubmit={(e) => void handleSaveReserveMonths(e)} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-base text-secondary-theme mb-1">
                Meta de Reserva (meses)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={reserveMonths}
                onChange={(e) => setReserveMonths(Number(e.target.value) || 6)}
                className="w-32 surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-base text-secondary-theme mb-1">
                Alçada Compras (R$)
              </label>
              <input
                type="text"
                value={approvalLimitInput}
                onChange={(e) => setApprovalLimitInput(e.target.value)}
                className="w-36 surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
              />
            </div>
            {user?.role === 'admin' && (
              <div className="w-full pt-3 border-t border-theme space-y-2">
                <p className="font-semibold text-primary-theme">
                  Política Oficial de SLA — Chamados (horas)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-secondary-theme mb-1">Crítica (h)</label>
                    <input
                      type="number"
                      min={1}
                      value={slaCritical}
                      onChange={(e) => setSlaCritical(Number(e.target.value) || 4)}
                      className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                  <div>
                    <label className="block text-secondary-theme mb-1">Alta (h)</label>
                    <input
                      type="number"
                      min={1}
                      value={slaHigh}
                      onChange={(e) => setSlaHigh(Number(e.target.value) || 8)}
                      className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                  <div>
                    <label className="block text-secondary-theme mb-1">Média (h)</label>
                    <input
                      type="number"
                      min={1}
                      value={slaMedium}
                      onChange={(e) => setSlaMedium(Number(e.target.value) || 24)}
                      className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                  <div>
                    <label className="block text-secondary-theme mb-1">Baixa (h)</label>
                    <input
                      type="number"
                      min={1}
                      value={slaLow}
                      onChange={(e) => setSlaLow(Number(e.target.value) || 48)}
                      className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                    />
                  </div>
                </div>
              </div>
            )}
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2"
            >
              Salvar
            </button>
          </form>
        </div>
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
        </>
      )}
    </div>
  );
}
