import React, { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Download,
  FileText,
  FolderTree,
  History,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tags,
  Trash2,
  Unlock,
  Upload
} from 'lucide-react';
import { db, exportBackupJson, importBackupJson } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { loadDemoData } from '../lib/demoSeed';
import {
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupEnvelope
} from '../lib/backupCrypto';
import { logAuditEvent, runWithAuditSuppressed } from '../lib/auditLogger';
import { currentMonthISO, formatDateBR, formatMonthBR, parseBRLInput } from '../lib/format';
import { Modal } from '../components/Modal';
import { AdminCockpitPage } from './AdminCockpitPage';
import {
  DEFAULT_DOCUMENT_TEMPLATES,
  DOCUMENT_TEMPLATE_LABELS
} from '../lib/pdfDocument';
import type { DocumentTemplate, DocumentTemplateKind, DreGroup } from '../types/finance';

type SettingsTab = 'company' | 'closing' | 'accounts' | 'calibration' | 'templates' | 'admin';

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
  const { user, health } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('company');
  const { categories, costCenters, closedMonths, financeSettings, auditLogs } = useFinanceData();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [monthToClose, setMonthToClose] = useState(currentMonthISO());
  const [reopeningMonth, setReopeningMonth] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const [reserveMonths, setReserveMonths] = useState(
    () => financeSettings?.emergencyReserveMonths ?? 6
  );
  const [approvalLimitInput, setApprovalLimitInput] = useState(() =>
    ((financeSettings?.purchaseApprovalLimitCents ?? 500_000) / 100).toFixed(2).replace('.', ',')
  );
  const [salesTargetInput, setSalesTargetInput] = useState(() =>
    ((financeSettings?.monthlySalesTargetCents ?? 0) / 100).toFixed(2).replace('.', ',')
  );
  const [stockAlertDays, setStockAlertDays] = useState(
    () => financeSettings?.stockCoverageAlertDays ?? 15
  );
  const [inactivityMinutes, setInactivityMinutes] = useState(
    () => financeSettings?.inactivityTimeoutMinutes ?? 0
  );
  const [crmStalledDays, setCrmStalledDays] = useState(
    () => financeSettings?.crmStalledDays ?? 7
  );
  const [commercialTargetMarginPct, setCommercialTargetMarginPct] = useState(
    () => financeSettings?.commercialTargetMarginPct ?? 30
  );
  const [defaultContractAdjustmentIndex, setDefaultContractAdjustmentIndex] = useState<
    'IPCA' | 'IGP-M' | 'INPC' | 'Fixo'
  >(() => financeSettings?.defaultContractAdjustmentIndex ?? 'IPCA');
  const [logisticsMaintWarnKm, setLogisticsMaintWarnKm] = useState(
    () => financeSettings?.logisticsMaintWarnKm ?? 1000
  );
  const [logisticsMaintWarnDays, setLogisticsMaintWarnDays] = useState(
    () => financeSettings?.logisticsMaintWarnDays ?? 15
  );
  const [logisticsFuelDropPct, setLogisticsFuelDropPct] = useState(
    () => financeSettings?.logisticsFuelDropPct ?? 15
  );
  const [logisticsDocWarnDays, setLogisticsDocWarnDays] = useState(
    () => financeSettings?.logisticsDocWarnDays ?? 30
  );
  const [logisticsBenchmarkInput, setLogisticsBenchmarkInput] = useState(() =>
    ((financeSettings?.logisticsCorrectiveBenchmarkCents ?? 950_00) / 100)
      .toFixed(2)
      .replace('.', ',')
  );
  const [enableDriverPortal, setEnableDriverPortal] = useState(
    () => financeSettings?.enableDriverChecklistPortal ?? true
  );
  const [slaCritical, setSlaCritical] = useState(
    () => financeSettings?.slaPolicy?.criticalHours ?? 4
  );
  const [slaHigh, setSlaHigh] = useState(() => financeSettings?.slaPolicy?.highHours ?? 8);
  const [slaMedium, setSlaMedium] = useState(() => financeSettings?.slaPolicy?.mediumHours ?? 24);
  const [slaLow, setSlaLow] = useState(() => financeSettings?.slaPolicy?.lowHours ?? 48);

  // Dados da Empresa
  const [companyName, setCompanyName] = useState(() => financeSettings?.companyName || '');
  const [companyDocument, setCompanyDocument] = useState(() => financeSettings?.companyDocument || '');
  const [companyAddress, setCompanyAddress] = useState(() => financeSettings?.companyAddress || '');
  const [companyPhone, setCompanyPhone] = useState(() => financeSettings?.companyPhone || '');
  const [companyEmail, setCompanyEmail] = useState(() => financeSettings?.companyEmail || '');
  const [companyLogoDataUrl, setCompanyLogoDataUrl] = useState(
    () => financeSettings?.companyLogoDataUrl || ''
  );

  // Modelos de Documentos PDF
  const [editingTplKind, setEditingTplKind] = useState<DocumentTemplateKind>('proposal');
  const [tplDraft, setTplDraft] = useState<DocumentTemplate>(
    () => financeSettings?.documentTemplates?.proposal || DEFAULT_DOCUMENT_TEMPLATES.proposal
  );

  // Backup & Zona de Perigo
  const [backupPassword, setBackupPassword] = useState('');
  const [lastBackupAt, setLastBackupAt] = useState(
    () => localStorage.getItem('hermes_last_backup_at') || ''
  );
  const [confirmResetText, setConfirmResetText] = useState('');

  // Categorias & Centros
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<DreGroup>('despesas_operacionais');
  const [newCatType, setNewCatType] = useState<'income' | 'expense'>('expense');
  const [newCcName, setNewCcName] = useState('');
  const [newCcCode, setNewCcCode] = useState('');

  const reopenHistory = useMemo(
    () => auditLogs.filter((l) => l.action === 'REABRIR_MES_FECHADO'),
    [auditLogs]
  );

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
    const nowIso = new Date().toISOString();
    localStorage.setItem('hermes_last_backup_at', nowIso);
    setLastBackupAt(nowIso);
    logAuditEvent({
      action: 'EXPORTAR_BACKUP',
      target: backupPassword.trim() ? 'Backup Criptografado AES-256' : 'Backup JSON',
      details: 'Exportação completa da base IndexedDB',
      category: 'security',
      severity: 'warning'
    });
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
      const res = await runWithAuditSuppressed(() => importBackupJson(plainJson));
      logAuditEvent({
        action: 'RESTAURAR_BACKUP',
        target: file.name,
        details: `${res.counts.accounts} conta(s), ${res.counts.transactions} lançamento(s)`,
        category: 'security',
        severity: 'critical'
      });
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

  const handleConfirmReopenMonth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopeningMonth || !reopenReason.trim() || user?.role !== 'admin') return;
    const now = new Date().toISOString();
    await db.transaction('rw', [db.closedMonths, db.auditLogs], async () => {
      await db.closedMonths.delete(reopeningMonth);
      await db.auditLogs.put({
        id: crypto.randomUUID(),
        timestamp: now,
        actorEmail: user.email,
        action: 'REABRIR_MES_FECHADO',
        target: reopeningMonth,
        details: `Motivo: ${reopenReason.trim()}`
      });
    });
    setStatusMessage(`Mês ${formatMonthBR(reopeningMonth)} reaberto (motivo registrado na auditoria).`);
    setReopeningMonth(null);
    setReopenReason('');
  };

  const handleSaveReserveMonths = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.financeSettings.put({
      ...financeSettings,
      id: 'default',
      emergencyReserveMonths: Math.max(1, Math.min(24, reserveMonths)),
      monthlySalesTargetCents: parseBRLInput(salesTargetInput),
      crmStalledDays: Math.max(1, Math.min(90, crmStalledDays)),
      commercialTargetMarginPct: Math.max(0, Math.min(100, commercialTargetMarginPct)),
      defaultContractAdjustmentIndex,
      logisticsMaintWarnKm: Math.max(100, logisticsMaintWarnKm),
      logisticsMaintWarnDays: Math.max(1, logisticsMaintWarnDays),
      logisticsFuelDropPct: Math.max(5, Math.min(80, logisticsFuelDropPct)),
      logisticsDocWarnDays: Math.max(1, logisticsDocWarnDays),
      logisticsCorrectiveBenchmarkCents: Math.max(0, parseBRLInput(logisticsBenchmarkInput)),
      enableDriverChecklistPortal:
        user?.role === 'admin'
          ? enableDriverPortal
          : financeSettings?.enableDriverChecklistPortal,
      purchaseApprovalLimitCents: parseBRLInput(approvalLimitInput),
      stockCoverageAlertDays: Math.max(1, Math.min(365, stockAlertDays)),
      inactivityTimeoutMinutes: Math.max(0, inactivityMinutes),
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
    setStatusMessage('Parâmetros globais, metas e política de SLA atualizados.');
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.financeSettings.put({
      ...financeSettings,
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? reserveMonths,
      companyName: companyName.trim() || undefined,
      companyDocument: companyDocument.trim() || undefined,
      companyAddress: companyAddress.trim() || undefined,
      companyPhone: companyPhone.trim() || undefined,
      companyEmail: companyEmail.trim() || undefined,
      companyLogoDataUrl: companyLogoDataUrl || undefined,
      updatedAt: now
    });
    setStatusMessage('Dados institucionais e logo da empresa salvos.');
  };

  const handleSelectTplKind = (kind: DocumentTemplateKind) => {
    setEditingTplKind(kind);
    setTplDraft(financeSettings?.documentTemplates?.[kind] || DEFAULT_DOCUMENT_TEMPLATES[kind]);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.financeSettings.put({
      ...financeSettings,
      id: 'default',
      emergencyReserveMonths: financeSettings?.emergencyReserveMonths ?? reserveMonths,
      documentTemplates: {
        ...(financeSettings?.documentTemplates || {}),
        [editingTplKind]: tplDraft
      },
      updatedAt: now
    });
    setStatusMessage(`Modelo de "${DOCUMENT_TEMPLATE_LABELS[editingTplKind]}" salvo!`);
  };

  const handleResetLocalDatabase = async () => {
    if (!isAdmin || confirmResetText.trim().toUpperCase() !== 'ZERAR') return;
    await db.delete();
    localStorage.removeItem('hermes_last_backup_at');
    window.location.reload();
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Building2; adminOnly?: boolean }[] = [
    { id: 'company', label: 'Dados da Empresa', icon: Building2 },
    { id: 'closing', label: 'Fechamento Mensal', icon: Lock },
    { id: 'accounts', label: 'Plano de Contas & Centros', icon: Tags },
    { id: 'calibration', label: 'Calibração, Saúde & Perigo', icon: Sliders },
    { id: 'templates', label: 'Modelos de PDF', icon: FileText },
    { id: 'admin', label: 'Cockpit Admin & ReBAC', icon: ShieldAlert, adminOnly: true }
  ];

  return (
    <div className="space-y-6">
      {/* Navegação por Abas */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
        {tabs
          .filter((t) => !t.adminOnly || isAdmin)
          .map((t) => {
            const Icon = t.icon;
            const active = settingsTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSettingsTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-secondary-theme hover:text-primary-theme'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
      </div>

      {statusMessage && (
        <div className="text-base text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      {/* ABA 1: Dados da Empresa & Backup */}
      {settingsTab === 'company' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleSaveCompany(e)}
            className="surface-card rounded-2xl p-6 space-y-4 text-base"
          >
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <Building2 className="w-5 h-5 text-cyan-400" />
              Dados Institucionais da Empresa (PDFs &amp; Documentos)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Razão Social / Nome Fantasia"
                className="surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
              <input
                type="text"
                value={companyDocument}
                onChange={(e) => setCompanyDocument(e.target.value)}
                placeholder="CNPJ"
                className="surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
              <input
                type="text"
                value={companyPhone}
                onChange={(e) => setCompanyPhone(e.target.value)}
                placeholder="Telefone / WhatsApp"
                className="surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
              <input
                type="email"
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                placeholder="E-mail institucional"
                className="surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <input
              type="text"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
              placeholder="Endereço completo"
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer px-4 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold">
                Upload Logo (PNG/JPG/SVG)
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setCompanyLogoDataUrl(String(reader.result || ''));
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {companyLogoDataUrl && (
                <>
                  <img
                    src={companyLogoDataUrl}
                    alt="Logo"
                    className="h-12 max-w-36 object-contain rounded bg-white p-1"
                  />
                  <button
                    type="button"
                    onClick={() => setCompanyLogoDataUrl('')}
                    className="text-rose-400 font-semibold"
                  >
                    Remover logo
                  </button>
                </>
              )}
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
            >
              Salvar Dados &amp; Logo
            </button>
          </form>

          {/* Backup & Portabilidade */}
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-primary-theme">
                Backup &amp; Portabilidade (IndexedDB)
              </h3>
              <p className="text-base text-secondary-theme mt-1">
                Exporte todos os dados ou restaure em outro navegador. Informe uma senha para criptografar com AES-256-GCM.
              </p>
              <p className="text-base text-amber-400 mt-1">
                {lastBackupAt
                  ? `Último backup exportado em: ${formatDateBR(lastBackupAt.slice(0, 10))}`
                  : 'Nenhum backup exportado neste navegador ainda.'}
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
              <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-4 py-2.5">
                <Upload className="w-4 h-4" />
                Restaurar Backup (.json)
                <input type="file" accept=".json" onChange={(e) => void handleImport(e)} className="hidden" />
              </label>
              <button
                type="button"
                onClick={async () => {
                  await loadDemoData();
                  setStatusMessage('Dados de demonstração carregados com sucesso.');
                }}
                className="inline-flex items-center gap-2 rounded-xl surface-elevated text-amber-400 font-semibold text-base px-4 py-2.5"
              >
                <Sparkles className="w-4 h-4" />
                Carregar Dados Demo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: Fechamento Mensal (Fechar / Reabrir com Motivo) */}
      {settingsTab === 'closing' && (
        <div className="space-y-6">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-400" />
                Fechamento Mensal (Trava de Período)
              </h3>
              <p className="text-base text-secondary-theme mt-1">
                Meses fechados bloqueiam edições nos lançamentos da competência. Para reabrir, é obrigatório informar um motivo (registrado na auditoria).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="month"
                value={monthToClose}
                onChange={(e) => setMonthToClose(e.target.value)}
                className="surface-elevated rounded-xl px-3.5 py-2.5 text-base text-primary-theme"
              />
              <button
                type="button"
                onClick={() => void handleCloseMonth()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-base px-4 py-2.5"
              >
                <Lock className="w-4 h-4" />
                Fechar Mês
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {closedMonths.length === 0 ? (
                <p className="text-base text-muted-theme">Nenhum mês fechado ainda.</p>
              ) : (
                closedMonths
                  .slice()
                  .sort((a, b) => b.month.localeCompare(a.month))
                  .map((cm) => (
                    <div
                      key={cm.month}
                      className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-base"
                    >
                      <div>
                        <span className="font-semibold text-primary-theme">
                          {formatMonthBR(cm.month)}
                        </span>
                        <span className="text-muted-theme ml-2">
                          fechado em {formatDateBR(cm.closedAt.slice(0, 10))} por {cm.closedBy}
                        </span>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setReopeningMonth(cm.month);
                            setReopenReason('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 font-semibold hover:bg-rose-500/25"
                        >
                          <Unlock className="w-4 h-4" />
                          Reabrir (c/ motivo)
                        </button>
                      )}
                    </div>
                  ))
              )}
            </div>
          </div>

          {/* Histórico de Reaberturas */}
          <div className="surface-card rounded-2xl p-6 space-y-3">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <History className="w-5 h-5 text-cyan-400" />
              Histórico de Reaberturas de Mês ({reopenHistory.length})
            </h3>
            {reopenHistory.length === 0 ? (
              <p className="text-base text-secondary-theme">
                Nenhuma reabertura de competência registrada até o momento.
              </p>
            ) : (
              <div className="space-y-2 text-base">
                {reopenHistory.map((log) => (
                  <div
                    key={log.id}
                    className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap justify-between gap-2"
                  >
                    <div>
                      <strong className="text-primary-theme">{formatMonthBR(log.target)}</strong> —{' '}
                      <span className="text-amber-300">{log.details}</span>
                    </div>
                    <span className="text-muted-theme">
                      {formatDateBR(log.timestamp.slice(0, 10))} • {log.actorEmail}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: Plano de Contas (DRE) & Centros de Custo */}
      {settingsTab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <Tags className="w-5 h-5 text-emerald-400" />
              Plano de Contas (DRE)
            </h3>
            <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2 text-base">
              <input
                type="text"
                placeholder="Nova categoria..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 min-w-40 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
              <select
                value={newCatType}
                onChange={(e) => setNewCatType(e.target.value as 'income' | 'expense')}
                className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="expense">Saída</option>
                <option value="income">Entrada</option>
              </select>
              <select
                value={newCatGroup}
                onChange={(e) => setNewCatGroup(e.target.value as DreGroup)}
                className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {(Object.keys(DRE_GROUP_LABELS) as DreGroup[]).map((g) => (
                  <option key={g} value={g}>
                    {DRE_GROUP_LABELS[g]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Adicionar
              </button>
            </form>

            <div className="space-y-1.5 max-h-80 overflow-y-auto text-base">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="surface-elevated rounded-xl px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="text-primary-theme font-medium">{c.name}</span>
                  </div>
                  <span className="text-muted-theme">{DRE_GROUP_LABELS[c.dreGroup]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-4">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <FolderTree className="w-5 h-5 text-cyan-400" />
              Centros de Custo
            </h3>
            <form onSubmit={handleAddCostCenter} className="flex flex-wrap gap-2 text-base">
              <input
                type="text"
                placeholder="Código (ex: 004)"
                value={newCcCode}
                onChange={(e) => setNewCcCode(e.target.value)}
                className="w-32 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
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
                className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Adicionar
              </button>
            </form>

            <div className="space-y-1.5 max-h-80 overflow-y-auto text-base">
              {costCenters.map((cc) => (
                <div
                  key={cc.id}
                  className="surface-elevated rounded-xl px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-primary-theme font-medium">{cc.name}</span>
                  <span className="font-mono text-muted-theme">{cc.code}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 4: Calibração de Métricas, Saúde & Zona de Perigo */}
      {settingsTab === 'calibration' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Calibração de Métricas MPME &amp; SLA
              </h3>
              <p className="text-base text-secondary-theme mt-1">
                Metas globais, alçada de aprovação, alertas e tempo de inatividade.
              </p>
            </div>

            <form onSubmit={(e) => void handleSaveReserveMonths(e)} className="space-y-4 text-base">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-secondary-theme mb-1">Reserva (meses)</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={reserveMonths}
                    onChange={(e) => setReserveMonths(Number(e.target.value) || 6)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Alçada Compras (R$)</label>
                  <input
                    type="text"
                    value={approvalLimitInput}
                    onChange={(e) => setApprovalLimitInput(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Meta Vendas/Mês (R$)</label>
                  <input
                    type="text"
                    value={salesTargetInput}
                    onChange={(e) => setSalesTargetInput(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Alerta Estoque (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={stockAlertDays}
                    onChange={(e) => setStockAlertDays(Number(e.target.value) || 15)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Auto-logout (min, 0=off)</label>
                  <input
                    type="number"
                    min={0}
                    max={480}
                    value={inactivityMinutes}
                    onChange={(e) => setInactivityMinutes(Number(e.target.value) || 0)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Card parado CRM (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={crmStalledDays}
                    onChange={(e) => setCrmStalledDays(Number(e.target.value) || 7)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Meta Margem Com. (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={commercialTargetMarginPct}
                    onChange={(e) => setCommercialTargetMarginPct(Number(e.target.value) || 0)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Reajuste Padrão CTR</label>
                  <select
                    value={defaultContractAdjustmentIndex}
                    onChange={(e) =>
                      setDefaultContractAdjustmentIndex(
                        e.target.value as 'IPCA' | 'IGP-M' | 'INPC' | 'Fixo'
                      )
                    }
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="IPCA">IPCA</option>
                    <option value="IGP-M">IGP-M</option>
                    <option value="INPC">INPC</option>
                    <option value="Fixo">Fixo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Revisão Frota (km)</label>
                  <input
                    type="number"
                    min={100}
                    value={logisticsMaintWarnKm}
                    onChange={(e) => setLogisticsMaintWarnKm(Number(e.target.value) || 1000)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Revisão Frota (dias)</label>
                  <input
                    type="number"
                    min={1}
                    value={logisticsMaintWarnDays}
                    onChange={(e) => setLogisticsMaintWarnDays(Number(e.target.value) || 15)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Queda km/L Alerta (%)</label>
                  <input
                    type="number"
                    min={5}
                    max={80}
                    value={logisticsFuelDropPct}
                    onChange={(e) => setLogisticsFuelDropPct(Number(e.target.value) || 15)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Alerta Docs/CNH (dias)</label>
                  <input
                    type="number"
                    min={1}
                    value={logisticsDocWarnDays}
                    onChange={(e) => setLogisticsDocWarnDays(Number(e.target.value) || 30)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">Benchmark Corretiva (R$)</label>
                  <input
                    type="text"
                    value={logisticsBenchmarkInput}
                    onChange={(e) => setLogisticsBenchmarkInput(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
              </div>

              {isAdmin && (
                <div className="pt-3 border-t border-theme space-y-3">
                  <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableDriverPortal}
                      onChange={(e) => setEnableDriverPortal(e.target.checked)}
                      className="rounded"
                    />
                    Ativar Portal do Checklist do Motorista na tela inicial (sem login)
                  </label>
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
                className="rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold px-5 py-2.5"
              >
                Salvar Parâmetros
              </button>
            </form>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-4 text-base">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-400" />
              Saúde de Segurança &amp; Zona de Perigo
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">Google OAuth</div>
                <div
                  className={
                    health?.oauthConfigured
                      ? 'text-emerald-400 font-semibold'
                      : 'text-amber-400 font-semibold'
                  }
                >
                  {health?.oauthConfigured ? 'Configurado' : 'Modo Local'}
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3.5">
                <div className="text-secondary-theme">Dev Login</div>
                <div
                  className={
                    health?.allowDevLogin
                      ? 'text-amber-400 font-semibold'
                      : 'text-emerald-400 font-semibold'
                  }
                >
                  {health?.allowDevLogin ? 'Habilitado (Dev)' : 'Desabilitado'}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="pt-4 border-t border-rose-500/30 space-y-2.5">
                <div className="font-semibold text-rose-400 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4" />
                  Zona de Perigo: Zerar Base Local (IndexedDB)
                </div>
                <p className="text-secondary-theme">
                  Digite <strong>ZERAR</strong> para apagar todos os dados locais deste navegador.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={confirmResetText}
                    onChange={(e) => setConfirmResetText(e.target.value)}
                    placeholder="Digite ZERAR"
                    className="w-44 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                  <button
                    type="button"
                    disabled={confirmResetText.trim().toUpperCase() !== 'ZERAR'}
                    onClick={() => void handleResetLocalDatabase()}
                    className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold disabled:opacity-40"
                  >
                    Limpar Tudo
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 5: Modelos de Documentos PDF por Setor */}
      {settingsTab === 'templates' && (
        <form
          onSubmit={(e) => void handleSaveTemplate(e)}
          className="surface-card rounded-2xl p-6 space-y-4 text-base"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-400" />
              Modelos de Documentos PDF por Setor
            </h3>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DOCUMENT_TEMPLATE_LABELS) as DocumentTemplateKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleSelectTplKind(k)}
                  className={`px-3 py-1.5 rounded-xl font-semibold ${
                    editingTplKind === k
                      ? 'bg-emerald-500 text-slate-950'
                      : 'surface-elevated text-secondary-theme'
                  }`}
                >
                  {DOCUMENT_TEMPLATE_LABELS[k]}
                </button>
              ))}
            </div>
          </div>

          <p className="text-secondary-theme">
            Variáveis disponíveis: <code className="font-mono">{'{{empresa}}'}</code>,{' '}
            <code className="font-mono">{'{{cliente}}'}</code>,{' '}
            <code className="font-mono">{'{{fornecedor}}'}</code>,{' '}
            <code className="font-mono">{'{{colaborador}}'}</code>,{' '}
            <code className="font-mono">{'{{codigo}}'}</code>,{' '}
            <code className="font-mono">{'{{competencia}}'}</code>.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Título do Cabeçalho</label>
              <input
                type="text"
                value={tplDraft.headerTitle}
                onChange={(e) => setTplDraft((p) => ({ ...p, headerTitle: e.target.value }))}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Cor de Destaque</label>
              <input
                type="color"
                value={tplDraft.accentColor}
                onChange={(e) => setTplDraft((p) => ({ ...p, accentColor: e.target.value }))}
                className="w-full h-11 surface-elevated rounded-xl p-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Texto de Abertura</label>
            <textarea
              rows={2}
              value={tplDraft.introText}
              onChange={(e) => setTplDraft((p) => ({ ...p, introText: e.target.value }))}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Rodapé / Termos Padrão</label>
            <textarea
              rows={2}
              value={tplDraft.footerNotes}
              onChange={(e) => setTplDraft((p) => ({ ...p, footerNotes: e.target.value }))}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-5">
              <label className="flex items-center gap-2 cursor-pointer text-primary-theme">
                <input
                  type="checkbox"
                  checked={tplDraft.showLogo}
                  onChange={(e) => setTplDraft((p) => ({ ...p, showLogo: e.target.checked }))}
                  className="w-4 h-4 rounded"
                />
                Exibir Logo da Empresa
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-primary-theme">
                <input
                  type="checkbox"
                  checked={tplDraft.showSignatureBlock}
                  onChange={(e) =>
                    setTplDraft((p) => ({ ...p, showSignatureBlock: e.target.checked }))
                  }
                  className="w-4 h-4 rounded"
                />
                Exibir Bloco de Assinaturas
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTplDraft(DEFAULT_DOCUMENT_TEMPLATES[editingTplKind])}
                className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme font-semibold"
              >
                Restaurar Padrão
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                Salvar Modelo
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ABA 6: Cockpit Admin & ReBAC */}
      {settingsTab === 'admin' && isAdmin && <AdminCockpitPage />}

      {/* Modal: Motivo Obrigatório para Reabrir Mês */}
      <Modal
        open={Boolean(reopeningMonth)}
        onClose={() => setReopeningMonth(null)}
        title={`Reabrir Competência ${reopeningMonth ? formatMonthBR(reopeningMonth) : ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmReopenMonth(e)} className="space-y-4 text-base">
          <p className="text-secondary-theme">
            Reabrir um mês fechado permite alterar ou excluir lançamentos da competência. Informe o motivo abaixo (ficará gravado na auditoria):
          </p>
          <textarea
            rows={3}
            required
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Ex.: Ajuste de nota fiscal emitida em atraso, correção de conciliação OFX..."
            className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReopeningMonth(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold"
            >
              Confirmar Reabertura
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
