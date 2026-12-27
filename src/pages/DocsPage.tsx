import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookMarked,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  GitBranch,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Search,
  Users
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../db/hooks';
import { resolveEffectiveAccess } from '../lib/accessControl';
import {
  filterSystemDocs,
  ONBOARDING_CHECKLIST_DOCS,
  ROLE_SUMMARY_DOCS,
  type DocSectionCategory
} from '../lib/systemDocs';
import type { NavTab } from '../components/Layout';

const STORAGE_KEY = 'hermes_docs_onboarding_done';

export function DocsPage({
  onNavigate
}: {
  onNavigate: (tab: NavTab, subTab?: string) => void;
}) {
  const { user, health } = useAuth();
  const { accessPolicies, employees } = useFinanceData();
  const access = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | DocSectionCategory>('all');
  const [doneSteps, setDoneSteps] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const toggleStep = (id: string) => {
    setDoneSteps((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const { sections, glossary, troubleshooting } = useMemo(
    () => filterSystemDocs(query, category),
    [query, category]
  );

  const showOnboarding = !query.trim() && (category === 'all' || category === 'get_started');

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-primary-theme">
              Documentação &amp; Central de Ajuda do Hermes
            </h2>
            <p className="text-base text-secondary-theme">
              Primeiros passos, rotinas recomendadas, glossário de métricas, fluxos por perfil e solução de problemas.
            </p>
          </div>
        </div>

        <span className="px-3.5 py-1.5 rounded-xl surface-elevated text-base font-semibold text-emerald-400">
          Modo atual: {health?.storageMode === 'postgres' ? 'PostgreSQL (Produção)' : 'Demo Local (IndexedDB)'}
        </span>
      </div>

      {/* Busca & Filtros */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="w-4 h-4 text-muted-theme absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por módulo, EBITDA, Fator R, OFX, PDF, RBAC, erro..."
            className="w-full surface-elevated rounded-xl pl-10 pr-4 py-2.5 text-base text-primary-theme"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Tudo' },
            { id: 'get_started', label: 'Primeiros Passos' },
            { id: 'routines', label: 'Rotinas' },
            { id: 'modules', label: 'Módulos' },
            { id: 'glossary', label: 'Glossário' },
            { id: 'troubleshooting', label: 'Problemas' }
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id as 'all' | DocSectionCategory)}
              className={`px-3.5 py-2 rounded-xl text-base font-semibold transition ${
                category === c.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'surface-elevated text-secondary-theme hover:text-primary-theme'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Checklist Interativo de Implantação */}
      {showOnboarding && (
        <div className="surface-card rounded-2xl p-5 space-y-4 border-emerald-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-primary-theme flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-emerald-400" />
              Checklist de Implantação para Novos Clientes
            </h3>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold text-base">
              {doneSteps.length} / {ONBOARDING_CHECKLIST_DOCS.length} concluído(s)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-base">
            {ONBOARDING_CHECKLIST_DOCS.map((step) => {
              const checked = doneSteps.includes(step.id);
              const canOpen = access.allowedModules.includes(step.targetTab);
              return (
                <div
                  key={step.id}
                  className="surface-elevated rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <label className="flex items-center gap-2.5 cursor-pointer text-primary-theme">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStep(step.id)}
                      className="w-4 h-4 rounded"
                    />
                    <span className={checked ? 'line-through opacity-60' : ''}>{step.label}</span>
                  </label>
                  {canOpen && (
                    <button
                      type="button"
                      onClick={() => onNavigate(step.targetTab)}
                      className="text-cyan-400 font-semibold shrink-0 hover:underline"
                    >
                      Ir &rarr;
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Guias de Primeiros Passos, Rotinas & Módulos */}
      {sections.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {sections.map((sec) => {
            const canOpenTab = sec.targetTab && access.allowedModules.includes(sec.targetTab);
            return (
              <div
                key={sec.id}
                className="surface-card rounded-2xl p-5 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {sec.category === 'get_started' ? (
                        <Compass className="w-5 h-5 text-emerald-400 shrink-0" />
                      ) : sec.category === 'routines' ? (
                        <CalendarClock className="w-5 h-5 text-amber-400 shrink-0" />
                      ) : (
                        <HelpCircle className="w-5 h-5 text-cyan-400 shrink-0" />
                      )}
                      <h3 className="text-lg font-semibold text-primary-theme">{sec.title}</h3>
                    </div>
                    {canOpenTab && sec.targetTab && (
                      <button
                        type="button"
                        onClick={() => onNavigate(sec.targetTab!)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold text-base shrink-0 hover:bg-emerald-500/25"
                      >
                        Abrir <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-base text-secondary-theme">{sec.summary}</p>

                  <div className="space-y-2 pt-1">
                    {sec.steps.map((step, i) => (
                      <div key={i} className="flex items-start gap-2 text-base text-primary-theme">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>

                  {sec.tips && sec.tips.length > 0 && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-start gap-2 text-base text-amber-300">
                      <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                      <span>{sec.tips[0]}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Glossário de Indicadores & Siglas */}
      {glossary.length > 0 && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
            <BookMarked className="w-5 h-5 text-cyan-400" />
            Glossário de Indicadores &amp; Siglas ({glossary.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-base">
            {glossary.map((g) => (
              <div key={g.id} className="surface-elevated rounded-xl p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-primary-theme">{g.term}</strong>
                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 font-semibold">
                    {g.area}
                  </span>
                </div>
                <p className="text-secondary-theme">{g.meaning}</p>
                <p className="text-emerald-300">
                  <strong>Como melhorar:</strong> {g.howToImprove}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mapa de Fluxos & Permissões por Perfil */}
      {showOnboarding && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
            <GitBranch className="w-5 h-5 text-emerald-400" />
            Fluxos Integrados &amp; O que Cada Perfil Enxerga
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-base">
            <div className="surface-elevated rounded-xl p-4">
              <strong className="text-cyan-400">Fluxo Comercial &rarr; Entrega &rarr; Caixa:</strong>
              <p className="text-secondary-theme mt-1">
                Lead no CRM &rarr; Proposta PDF &rarr; Negócio Ganho &rarr; OS + Onboarding em Operações &rarr; Contas a Receber no Financeiro &rarr; Comissões na Folha.
              </p>
            </div>
            <div className="surface-elevated rounded-xl p-4">
              <strong className="text-amber-400">Fluxo Compras Interno &rarr; Externo:</strong>
              <p className="text-secondary-theme mt-1">
                Requisição Interna (REQ) &rarr; Aceitar &rarr; Pedido Externo (PO) + Cotações &rarr; Alçada Admin &rarr; Recebimento (Estoque + Contas a Pagar + Scorecard).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-base">
            {ROLE_SUMMARY_DOCS.map((r) => (
              <div key={r.role} className="surface-elevated rounded-xl p-4 space-y-1">
                <div className="font-bold text-primary-theme flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-cyan-400" />
                  {r.role}
                </div>
                <div className="text-secondary-theme">
                  <strong>Acessa:</strong> {r.sees}
                </div>
                <div className="text-emerald-300">
                  <strong>Faz:</strong> {r.mainActions}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Principais Problemas & Soluções */}
      {troubleshooting.length > 0 && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-lg font-semibold text-primary-theme">
            <AlertCircle className="w-5 h-5 text-amber-400" />
            Principais Problemas &amp; Soluções (Troubleshooting)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {troubleshooting.map((item) => (
              <div key={item.id} className="surface-elevated rounded-xl p-4 space-y-2 text-base">
                <div className="font-bold text-rose-400">{item.symptom}</div>
                <div className="text-secondary-theme">
                  <strong>Causa:</strong> {item.cause}
                </div>
                <div className="text-emerald-300">
                  <strong>Solução:</strong> {item.solution}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sections.length === 0 && glossary.length === 0 && troubleshooting.length === 0 && (
        <div className="surface-card rounded-2xl p-8 text-center text-base text-secondary-theme">
          Nenhum tópico encontrado para &ldquo;{query}&rdquo;.
        </div>
      )}
    </div>
  );
}
