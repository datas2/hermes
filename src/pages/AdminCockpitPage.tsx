import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  History,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  ALL_METRICS_META,
  ALL_MODULE_META,
  buildAllowedEmailsEnvLine,
  DEFAULT_ROLE_TEMPLATES,
  REBAC_SCOPE_LABELS
} from '../lib/accessControl';
import { formatDateBR } from '../lib/format';
import type {
  AccessPolicy,
  AppModuleId,
  MetricsAreaId,
  RebacScope,
  UserRole
} from '../types/finance';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin (Total)',
  financeiro: 'Financeiro',
  comercial: 'Comercial',
  operacoes: 'Operações & CS',
  logistica: 'Logística & Frota',
  compras: 'Compras',
  rh: 'RH & Pessoas'
};

export function AdminCockpitPage() {
  const { user } = useAuth();
  const { employees, accessPolicies, auditLogs } = useFinanceData();

  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [role, setRole] = useState<UserRole>('comercial');
  const [rebacScope, setRebacScope] = useState<RebacScope>(
    DEFAULT_ROLE_TEMPLATES.comercial.rebacScope
  );
  const [allowedModules, setAllowedModules] = useState<AppModuleId[]>(
    DEFAULT_ROLE_TEMPLATES.comercial.allowedModules
  );
  const [allowedMetrics, setAllowedMetrics] = useState<MetricsAreaId[]>(
    DEFAULT_ROLE_TEMPLATES.comercial.allowedMetrics
  );
  const [canExportData, setCanExportData] = useState(false);
  const [canApprovePurchases, setCanApprovePurchases] = useState(false);
  const [canManagePayroll, setCanManagePayroll] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const userPolicies = useMemo(
    () => accessPolicies.filter((p) => p.subjectType === 'user'),
    [accessPolicies]
  );

  const envLine = useMemo(() => buildAllowedEmailsEnvLine(accessPolicies), [accessPolicies]);

  if (user?.role !== 'admin') {
    return (
      <div className="surface-card rounded-2xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 mx-auto text-rose-400" />
        <h2 className="text-lg font-semibold text-primary-theme">Acesso Restrito ao Admin</h2>
        <p className="text-base text-secondary-theme">
          Apenas administradores podem gerenciar políticas RBAC, ReBAC e permissões de novos colaboradores.
        </p>
      </div>
    );
  }

  const applyRoleTemplate = (newRole: UserRole) => {
    setRole(newRole);
    const tpl = DEFAULT_ROLE_TEMPLATES[newRole];
    setRebacScope(tpl.rebacScope);
    setAllowedModules([...tpl.allowedModules]);
    setAllowedMetrics([...tpl.allowedMetrics]);
    setCanExportData(tpl.canExportData);
    setCanApprovePurchases(tpl.canApprovePurchases);
    setCanManagePayroll(tpl.canManagePayroll);
  };

  const toggleModule = (mod: AppModuleId) => {
    setAllowedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const toggleMetric = (m: MetricsAreaId) => {
    setAllowedMetrics((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const handleSaveUserPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail) return;
    const now = new Date().toISOString();

    const policy: AccessPolicy = {
      id: `user:${cleanEmail}`,
      subjectType: 'user',
      subjectKey: cleanEmail,
      employeeId: selectedEmpId || null,
      role,
      rebacScope,
      allowedModules,
      allowedMetrics,
      canExportData,
      canApprovePurchases,
      canManagePayroll,
      active: true,
      updatedBy: user.email,
      updatedAt: now
    };

    await db.transaction('rw', [db.accessPolicies, db.auditLogs], async () => {
      await db.accessPolicies.put(policy);
      await db.auditLogs.put({
        id: crypto.randomUUID(),
        timestamp: now,
        actorEmail: user.email,
        action: 'CONCEDER_ATUALIZAR_ACESSO',
        target: cleanEmail,
        details: `Perfil ${role} • Escopo ReBAC: ${REBAC_SCOPE_LABELS[rebacScope]} • ${allowedModules.length} módulo(s)`
      });
    });

    setFeedback(`Privilégios de ${cleanEmail} salvos com princípio de menor privilégio.`);
  };

  const handleTogglePolicyActive = async (pol: AccessPolicy) => {
    const now = new Date().toISOString();
    const nextActive = !pol.active;
    await db.transaction('rw', [db.accessPolicies, db.auditLogs], async () => {
      await db.accessPolicies.update(pol.id, { active: nextActive, updatedAt: now });
      await db.auditLogs.put({
        id: crypto.randomUUID(),
        timestamp: now,
        actorEmail: user.email,
        action: nextActive ? 'REATIVAR_ACESSO' : 'REVOGAR_ACESSO',
        target: pol.subjectKey,
        details: nextActive ? 'Acesso reativado' : 'Acesso revogado imediatamente'
      });
    });
  };

  const handleLoadIntoForm = (pol: AccessPolicy) => {
    setTargetEmail(pol.subjectKey);
    setSelectedEmpId(pol.employeeId || '');
    setRole(pol.role);
    setRebacScope(pol.rebacScope);
    setAllowedModules(pol.allowedModules);
    setAllowedMetrics(pol.allowedMetrics);
    setCanExportData(pol.canExportData);
    setCanApprovePurchases(pol.canApprovePurchases);
    setCanManagePayroll(pol.canManagePayroll);
  };

  return (
    <div className="space-y-6">
      {/* Banner Mínimo Privilégio */}
      <div className="surface-card rounded-2xl p-5 border-emerald-500/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-primary-theme">
              Cockpit Administrativo — RBAC, ReBAC &amp; Mínimo Privilégio
            </h2>
            <p className="text-base text-secondary-theme">
              Atribua acessos granulares por colaborador (módulos, métricas, ações e escopo de dados ReBAC).
            </p>
          </div>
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

      {/* Formulário: Atribuir Config p/ Novo Colaborador */}
      <form onSubmit={handleSaveUserPolicy} className="surface-card rounded-2xl p-5 space-y-5 text-base">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-cyan-400" />
            Atribuir Acesso &amp; Privilégios para Colaborador
          </h3>
          <button
            type="button"
            onClick={() => applyRoleTemplate(role)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-elevated text-amber-400 font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            Aplicar Mínimo Privilégio do Perfil
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-secondary-theme mb-1">Colaborador (opcional)</label>
            <select
              value={selectedEmpId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedEmpId(id);
                const emp = employees.find((x) => x.id === id);
                if (emp?.email) setTargetEmail(emp.email);
              }}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value="">Novo colaborador / e-mail avulso</option>
              {employees
                .filter((e) => e.active)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} {e.email ? `(${e.email})` : ''}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">E-mail de Login *</label>
            <input
              type="email"
              required
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder="colaborador@empresa.com"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Perfil Base (RBAC)</label>
            <select
              value={role}
              onChange={(e) => applyRoleTemplate(e.target.value as UserRole)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Escopo de Dados (ReBAC)</label>
            <select
              value={rebacScope}
              onChange={(e) => setRebacScope(e.target.value as RebacScope)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              {(Object.keys(REBAC_SCOPE_LABELS) as RebacScope[]).map((sc) => (
                <option key={sc} value={sc}>
                  {REBAC_SCOPE_LABELS[sc]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Módulos Permitidos */}
        <div className="space-y-2">
          <div className="font-semibold text-primary-theme">Módulos Visíveis no Menu:</div>
          <div className="flex flex-wrap gap-2">
            {ALL_MODULE_META.map((mod) => {
              const checked = allowedModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  className={`px-3 py-1.5 rounded-xl font-medium border transition ${
                    checked
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'surface-elevated border-transparent text-secondary-theme'
                  }`}
                >
                  {mod.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Abas de Métricas */}
        <div className="space-y-2">
          <div className="font-semibold text-primary-theme">Abas de Métricas Permitidas:</div>
          <div className="flex flex-wrap gap-2">
            {ALL_METRICS_META.map((m) => {
              const checked = allowedMetrics.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleMetric(m.id)}
                  className={`px-3 py-1.5 rounded-xl font-medium border transition ${
                    checked
                      ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                      : 'surface-elevated border-transparent text-secondary-theme'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Capacidades Sensíveis */}
        <div className="flex flex-wrap gap-5 pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-primary-theme">
            <input
              type="checkbox"
              checked={canExportData}
              onChange={(e) => setCanExportData(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Exportar backups / CSVs
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-primary-theme">
            <input
              type="checkbox"
              checked={canApprovePurchases}
              onChange={(e) => setCanApprovePurchases(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Aprovar pedidos acima da alçada
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-primary-theme">
            <input
              type="checkbox"
              checked={canManagePayroll}
              onChange={(e) => setCanManagePayroll(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Gerenciar Folha &amp; Férias
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
          >
            Salvar &amp; Aplicar Política
          </button>
        </div>
      </form>

      {/* Políticas Individuais Atribuídas + .env snippet */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-400" />
            Acessos Atribuídos ({userPolicies.length})
          </h3>
          {userPolicies.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(envLine);
                setFeedback('Linha ALLOWED_EMAILS copiada para a área de transferência.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base"
            >
              <Copy className="w-4 h-4" />
              Copiar ALLOWED_EMAILS (.env)
            </button>
          )}
        </div>

        {userPolicies.length === 0 ? (
          <p className="text-base text-secondary-theme">
            Nenhuma política individual atribuída ainda. Todos os usuários usam o padrão de menor privilégio do seu perfil.
          </p>
        ) : (
          <div className="space-y-2.5">
            {userPolicies.map((pol) => (
              <div
                key={pol.id}
                className={`surface-elevated rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 text-base ${
                  pol.active ? 'border-transparent' : 'border-rose-500/40 opacity-75'
                }`}
              >
                <div>
                  <div className="font-semibold text-primary-theme">
                    {pol.subjectKey} •{' '}
                    <span className="text-cyan-400">{ROLE_LABELS[pol.role]}</span>
                    {!pol.active && (
                      <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400">
                        Revogado
                      </span>
                    )}
                  </div>
                  <div className="text-secondary-theme">
                    ReBAC: <strong>{REBAC_SCOPE_LABELS[pol.rebacScope]}</strong> •{' '}
                    {pol.allowedModules.length} módulo(s) • {pol.allowedMetrics.length} métrica(s)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadIntoForm(pol)}
                    className="px-3 py-1.5 rounded-lg surface-card text-cyan-400 font-semibold"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePolicyActive(pol)}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      pol.active
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {pol.active ? 'Revogar' : 'Reativar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void db.accessPolicies.delete(pol.id)}
                    className="p-1.5 text-secondary-theme hover:text-rose-400"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trilha de Auditoria */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
          <History className="w-5 h-5 text-cyan-400" />
          Trilha de Auditoria de Privilégios ({auditLogs.length})
        </h3>
        {auditLogs.length === 0 ? (
          <p className="text-base text-secondary-theme flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-muted-theme" />
            Nenhuma alteração de permissão registrada ainda.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto text-base">
            {auditLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="surface-elevated rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-primary-theme">{log.action}</span> em{' '}
                  <span className="text-cyan-400">{log.target}</span>
                  <div className="text-secondary-theme">{log.details}</div>
                </div>
                <div className="text-muted-theme text-right">
                  <div>{formatDateBR(log.timestamp.slice(0, 10))}</div>
                  <div>por {log.actorEmail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
