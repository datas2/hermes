import { useState } from 'react';
import { AlertCircle, ClipboardCheck, ShieldCheck, Sparkles, Sun, Moon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import type { UserRole } from '../types/finance';

interface LoginPageProps {
  onOpenDriverPortal?: () => void;
  driverPortalEnabled?: boolean;
}

const DEMO_PROFILES: Array<{ role: UserRole; label: string; desc: string }> = [
  { role: 'admin', label: 'Admin', desc: 'Acesso total, aprovações, RBAC e Auditoria' },
  { role: 'financeiro', label: 'Financeiro', desc: 'Fluxo de Caixa, DRE, OFX, Boletos e Fiscal' },
  { role: 'comercial', label: 'Comercial', desc: 'CRM 7 etapas, Propostas PDF e Contratos' },
  { role: 'compras', label: 'Compras', desc: 'Requisições, Cotações, Mercado Livre e Estoque' },
  { role: 'operacoes', label: 'Operações & CS', desc: 'Ordens de Serviço, SLA, NPS e Visitas' },
  { role: 'logistica', label: 'Logística & Frota', desc: 'Veículos, Preventivas, Checklists e Escolar' },
  { role: 'rh', label: 'RH & Pessoas', desc: 'Equipe, Folha, Férias, 1:1 e Organograma' }
];

export function LoginPage({ onOpenDriverPortal, driverPortalEnabled = true }: LoginPageProps) {
  const { health, authError, devLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');

  const isPublicDemo = Boolean(
    health?.allowDemoLogin || health?.storageMode === 'demo' || health?.allowDevLogin
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute top-6 right-6 p-2.5 rounded-xl surface-card text-secondary-theme hover:text-primary-theme transition-colors"
        title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
      >
        {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>

      <div className="surface-card w-full max-w-lg rounded-2xl p-8 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <img src="/icons/hermes-icon.svg" alt="Hermes" className="w-11 h-11 rounded-xl" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-primary-theme">Hermes</h1>
            <p className="text-base text-secondary-theme">
              Gestão Financeira, Comercial, Compras, Pessoas &amp; Logística
            </p>
          </div>
        </div>

        {isPublicDemo ? (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-1 text-base">
            <div className="font-bold text-amber-400 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Demonstração Pública
            </div>
            <p className="text-secondary-theme leading-relaxed">
              Este ambiente é uma <strong>demo pública</strong> com dados armazenados localmente no
              seu navegador. Escolha um perfil abaixo para explorar o sistema.
            </p>
          </div>
        ) : (
          <p className="text-base text-secondary-theme leading-relaxed">
            Acesso restrito a emails autorizados. Faça login com sua conta Google corporativa ou
            pessoal cadastrada na allowlist.
          </p>
        )}

        {authError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-base text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {!isPublicDemo && (
          <>
            <a
              href="/api/auth/google"
              className="w-full flex items-center justify-center gap-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold py-3 px-4 transition-colors shadow-lg shadow-emerald-500/20"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              Entrar com Google
            </a>

            {health && !health.oauthConfigured && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-base text-amber-400">
                Configure <code className="font-mono">GOOGLE_CLIENT_ID</code>,{' '}
                <code className="font-mono">GOOGLE_CLIENT_SECRET</code> e{' '}
                <code className="font-mono">ALLOWED_EMAILS</code> no arquivo{' '}
                <code className="font-mono">.env</code> para habilitar o OAuth2.
              </div>
            )}
          </>
        )}

        {isPublicDemo && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-base font-semibold text-primary-theme">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Selecione um Perfil para Entrar
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_PROFILES.map((p) => {
                const active = selectedRole === p.role;
                return (
                  <button
                    key={p.role}
                    type="button"
                    onClick={() => setSelectedRole(p.role)}
                    className={`text-left rounded-xl p-2.5 border transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'surface-elevated border-transparent hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold text-primary-theme">{p.label}</div>
                    <div className="text-base text-muted-theme leading-tight">{p.desc}</div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void devLogin(`demo-${selectedRole}@hermes.local`, selectedRole)}
              className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold py-3 px-4 text-base transition-colors shadow-lg shadow-emerald-500/20"
            >
              Entrar como {DEMO_PROFILES.find((p) => p.role === selectedRole)?.label}
            </button>
          </div>
        )}

        {onOpenDriverPortal && driverPortalEnabled && (
          <div className="pt-4 border-t border-theme">
            <button
              type="button"
              onClick={onOpenDriverPortal}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl surface-elevated hover:border-cyan-500/50 py-2.5 px-4 text-base font-semibold text-cyan-400 transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              Checklist do Motorista (Sem Login)
            </button>
          </div>
        )}

        <p className="text-base text-center text-muted-theme">
          PWA Local-First • Dados armazenados no navegador (IndexedDB)
        </p>
      </div>
    </div>
  );
}
