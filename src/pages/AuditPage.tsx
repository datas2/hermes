import { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  FileSearch,
  Lock,
  Printer,
  ShieldAlert,
  Trash2,
  Users
} from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveAccess } from '../lib/accessControl';
import {
  buildAuditCsv,
  computeAuditStats,
  filterAuditLogs,
  inferAuditCategory,
  inferAuditSeverity
} from '../lib/auditLogger';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { formatDateBR, todayISO, addDaysISO } from '../lib/format';
import type { AuditCategory, AuditSeverity } from '../types/finance';

const ACTION_LABELS: Record<string, string> = {
  CRIAR_TRANSACTIONS: 'Criou lançamento financeiro',
  ATUALIZAR_TRANSACTIONS: 'Alterou lançamento financeiro',
  EXCLUIR_TRANSACTIONS: 'Excluiu lançamento financeiro',
  CRIAR_CLOSEDMONTHS: 'Fechou competência mensal',
  EXCLUIR_CLOSEDMONTHS: 'Reabriu competência mensal',
  REABRIR_MES_FECHADO: 'Reabriu mês fechado (c/ motivo)',
  CRIAR_PURCHASEORDERS: 'Criou pedido de compra',
  ATUALIZAR_PURCHASEORDERS: 'Alterou pedido de compra',
  EXCLUIR_PURCHASEORDERS: 'Excluiu pedido de compra',
  CRIAR_DEALS: 'Criou negócio no CRM',
  ATUALIZAR_DEALS: 'Alterou negócio no CRM',
  EXCLUIR_DEALS: 'Excluiu negócio no CRM',
  CRIAR_EMPLOYEES: 'Cadastrou colaborador',
  ATUALIZAR_EMPLOYEES: 'Alterou colaborador',
  EXCLUIR_EMPLOYEES: 'Excluiu colaborador',
  CRIAR_PAYROLLRUNS: 'Gerou/fechou folha',
  ATUALIZAR_PAYROLLRUNS: 'Alterou folha de pagamento',
  CRIAR_TAXOBLIGATIONS: 'Criou guia fiscal',
  ATUALIZAR_TAXOBLIGATIONS: 'Alterou/quitou guia fiscal',
  EXCLUIR_TAXOBLIGATIONS: 'Excluiu guia fiscal',
  CRIAR_FISCALINVOICES: 'Lançou nota fiscal',
  ATUALIZAR_FISCALINVOICES: 'Alterou nota fiscal',
  EXCLUIR_FISCALINVOICES: 'Excluiu nota fiscal',
  CRIAR_FINANCESETTINGS: 'Criou configurações',
  ATUALIZAR_FINANCESETTINGS: 'Alterou configurações',
  CRIAR_ACCESSPOLICIES: 'Criou política de acesso',
  ATUALIZAR_ACCESSPOLICIES: 'Alterou política de acesso',
  CONCEDER_ATUALIZAR_ACESSO: 'Concedeu/atualizou acesso',
  REVOGAR_ACESSO: 'Revogou acesso de usuário',
  REATIVAR_ACESSO: 'Reativou acesso de usuário',
  EXPORTAR_BACKUP: 'Exportou backup',
  RESTAURAR_BACKUP: 'Restaurou backup',
  CARREGAR_DADOS_DEMO: 'Carregou dados demo'
};

function formatAuditAction(action: string): string {
  return ACTION_LABELS[action] || action.replace(/_/g, ' ');
}

const CATEGORY_LABELS: Record<AuditCategory, string> = {
  security: 'Segurança / Acesso',
  finance: 'Financeiro',
  commercial: 'Comercial',
  purchasing: 'Compras',
  people: 'Pessoas / RH',
  fiscal: 'Fiscal',
  system: 'Sistema'
};

const SEVERITY_LABELS: Record<AuditSeverity, string> = {
  info: 'Normal',
  warning: 'Atenção',
  critical: 'Crítico'
};

export function AuditPage() {
  const { user } = useAuth();
  const { auditLogs, accessPolicies, employees, financeSettings } = useFinanceData();

  const access = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AuditCategory>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AuditSeverity>('all');
  const [query, setQuery] = useState('');
  const [quickPreset, setQuickPreset] = useState<
    'all' | 'deletes' | 'security' | 'today' | '7d'
  >('all');

  const today = todayISO();

  const applyPreset = (preset: 'all' | 'deletes' | 'security' | 'today' | '7d') => {
    setQuickPreset(preset);
    setStartDate('');
    setEndDate('');
    setActorFilter('all');
    setCategoryFilter('all');
    setSeverityFilter('all');
    setQuery('');

    if (preset === 'deletes') {
      setQuery('EXCLUIR');
    } else if (preset === 'security') {
      setCategoryFilter('security');
    } else if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === '7d') {
      setStartDate(addDaysISO(today, -7));
      setEndDate(today);
    }
  };

  const actors = useMemo(
    () => [...new Set(auditLogs.map((l) => l.actorEmail))].sort(),
    [auditLogs]
  );

  const filtered = useMemo(
    () =>
      filterAuditLogs(auditLogs, {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        actor: actorFilter,
        category: categoryFilter,
        severity: severityFilter,
        query
      }),
    [auditLogs, startDate, endDate, actorFilter, categoryFilter, severityFilter, query]
  );

  const stats = useMemo(() => computeAuditStats(filtered), [filtered]);

  if (!user || (user.role !== 'admin' && !access.allowedModules.includes('audit'))) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 mx-auto text-rose-400" />
        <h2 className="text-lg font-semibold text-primary-theme">Acesso Restrito à Auditoria</h2>
        <p className="text-base text-secondary-theme">
          A trilha de auditoria do sistema é acessível somente para Admin e usuários explicitamente autorizados no Cockpit Admin.
        </p>
      </div>
    );
  }

  const handleExportCsv = () => {
    const csv = buildAuditCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria-hermes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const html = buildFormattedDocumentHtml({
      settings: financeSettings,
      kind: 'audit_report',
      documentSubtitle: `${filtered.length} evento(s) registrados`,
      metaPairs: [
        { label: 'Solicitado por', value: user.email },
        { label: 'Eventos Críticos', value: String(stats.criticalCount) },
        { label: 'Eventos Segurança', value: String(stats.securityCount) },
        { label: 'Exclusões', value: String(stats.deleteCount) }
      ],
      columns: ['Data/Hora', 'Ator', 'Categoria', 'Ação', 'Alvo / Detalhes'],
      rows: filtered.slice(0, 120).map((l) => [
        `${formatDateBR(l.timestamp.slice(0, 10))} ${l.timestamp.slice(11, 16)}`,
        l.actorEmail,
        CATEGORY_LABELS[inferAuditCategory(l)],
        l.action,
        `${l.target} — ${l.details}`
      ]),
      totals: [{ label: 'Total de Eventos Filtrados', value: String(filtered.length), highlight: true }]
    });
    openFormattedPdfWindow(html);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Exportação */}
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 flex items-center justify-center">
            <FileSearch className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-primary-theme">
              Auditoria do Sistema (Registro Imutável)
            </h2>
            <p className="text-base text-secondary-theme">
              Rastreamento automático de alterações críticas, exclusões, acessos RBAC/ReBAC e segurança.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-base"
          >
            <Printer className="w-4 h-4" />
            Gerar PDF
          </button>
        </div>
      </div>

      {/* Como funciona + Atalhos Rápidos */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <p className="text-base text-secondary-theme">
          <strong className="text-primary-theme">Como usar:</strong> toda criação, edição, exclusão, backup ou alteração de permissão é gravada aqui automaticamente (sem poder ser apagada). Para liberar esta tela a outro colaborador, acesse{' '}
          <strong className="text-cyan-400">Configurações &rarr; Cockpit Admin &amp; ReBAC</strong> e marque o módulo <em>Auditoria</em>.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-base">
          <span className="text-secondary-theme font-medium mr-1">Visões rápidas:</span>
          {[
            { id: 'all', label: 'Tudo' },
            { id: 'deletes', label: 'Somente Exclusões' },
            { id: 'security', label: 'Segurança & Acessos' },
            { id: 'today', label: 'Hoje' },
            { id: '7d', label: 'Últimos 7 dias' }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id as typeof quickPreset)}
              className={`px-3.5 py-1.5 rounded-xl font-semibold transition ${
                quickPreset === p.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme hover:text-primary-theme'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Eventos Filtrados</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-primary-theme mt-1.5">{stats.total}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Segurança &amp; Acessos</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-1.5">{stats.securityCount}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Exclusões</span>
            <Trash2 className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 mt-1.5">{stats.deleteCount}</p>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-secondary-theme text-base">
            <span>Ator Mais Ativo</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-base font-bold text-primary-theme mt-2 truncate">
            {stats.topActors[0]
              ? `${stats.topActors[0].actorEmail} (${stats.topActors[0].count})`
              : '—'}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="surface-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-base">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar ação, alvo, detalhe..."
          className="lg:col-span-2 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | AuditCategory)}
          className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
        >
          <option value="all">Todas categorias</option>
          {(Object.keys(CATEGORY_LABELS) as AuditCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'all' | AuditSeverity)}
          className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
        >
          <option value="all">Todas severidades</option>
          <option value="info">Normal</option>
          <option value="warning">Atenção</option>
          <option value="critical">Crítico</option>
        </select>
        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
        >
          <option value="all">Todos usuários</option>
          {actors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-1/2 surface-elevated rounded-xl px-2 py-2 text-primary-theme"
            title="Data início"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-1/2 surface-elevated rounded-xl px-2 py-2 text-primary-theme"
            title="Data fim"
          />
        </div>
      </div>

      {/* Tabela Imutável */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="surface-elevated text-secondary-theme">
              <tr>
                <th className="px-4 py-3 font-semibold">Data / Hora</th>
                <th className="px-4 py-3 font-semibold">Usuário</th>
                <th className="px-4 py-3 font-semibold">Categoria</th>
                <th className="px-4 py-3 font-semibold">Ação / Alvo</th>
                <th className="px-4 py-3 font-semibold">Detalhes</th>
                <th className="px-4 py-3 font-semibold">Nível</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-secondary-theme">
                    Nenhum evento de auditoria encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 200).map((log) => {
                  const cat = inferAuditCategory(log);
                  const sev = inferAuditSeverity(log);
                  return (
                    <tr key={log.id} className="hover:bg-slate-800/20">
                      <td className="px-4 py-3 whitespace-nowrap text-secondary-theme">
                        {formatDateBR(log.timestamp.slice(0, 10))} {log.timestamp.slice(11, 16)}
                      </td>
                      <td className="px-4 py-3 text-cyan-400">{log.actorEmail}</td>
                      <td className="px-4 py-3 text-primary-theme">{CATEGORY_LABELS[cat]}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-primary-theme">
                          {formatAuditAction(log.action)}
                        </div>
                        <div className="text-secondary-theme">{log.target}</div>
                      </td>
                      <td className="px-4 py-3 text-secondary-theme">{log.details}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            sev === 'critical'
                              ? 'bg-rose-500/20 text-rose-400'
                              : sev === 'warning'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-slate-500/20 text-slate-300'
                          }`}
                        >
                          {SEVERITY_LABELS[sev]}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
