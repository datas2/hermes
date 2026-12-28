import { useState } from 'react';
import { AlertCircle, ClipboardCheck, ShieldCheck, Sun, Moon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

interface LoginPageProps {
  onOpenDriverPortal?: () => void;
}

export function LoginPage({ onOpenDriverPortal }: LoginPageProps) {
  const { health, authError, devLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [devRole, setDevRole] = useState<
    'admin' | 'financeiro' | 'comercial' | 'compras' | 'operacoes' | 'rh' | 'logistica'
  >('admin');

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

      <div className="surface-card w-full max-w-md rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <img src="/icons/hermes-icon.svg" alt="Hermes" className="w-11 h-11 rounded-xl" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-primary-theme">Hermes</h1>
            <p className="text-base text-secondary-theme">
              Gestão Financeira, Fluxo de Caixa &amp; Métricas
            </p>
          </div>
        </div>

        <p className="text-base text-secondary-theme mb-6 leading-relaxed">
          Acesso restrito a emails autorizados. Faça login com sua conta Google corporativa ou
          pessoal cadastrada na allowlist.
        </p>

        {authError && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-base text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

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
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-base text-amber-400">
            Configure <code className="font-mono">GOOGLE_CLIENT_ID</code>,{' '}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code> e{' '}
            <code className="font-mono">ALLOWED_EMAILS</code> no arquivo{' '}
            <code className="font-mono">.env</code> para habilitar o OAuth2.
          </div>
        )}

        {health?.allowDevLogin && (
          <div className="mt-6 pt-5 border-t border-theme">
            <div className="flex items-center justify-between mb-2">
              <span className="text-base font-medium text-secondary-theme flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                Modo Desenvolvimento Local
              </span>
              <select
                value={devRole}
                onChange={(e) =>
                  setDevRole(
                    e.target.value as
                      | 'admin'
                      | 'financeiro'
                      | 'comercial'
                      | 'compras'
                      | 'operacoes'
                      | 'rh'
                      | 'logistica'
                  )
                }
                className="text-base rounded-lg surface-elevated px-2 py-1 text-primary-theme"
              >
                <option value="admin">Admin</option>
                <option value="financeiro">Financeiro</option>
                <option value="comercial">Comercial</option>
                <option value="compras">Compras</option>
                <option value="operacoes">Operações &amp; CS</option>
                <option value="logistica">Logística &amp; Frota</option>
                <option value="rh">RH &amp; Pessoas</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void devLogin(`dev-${devRole}@hermes.local`, devRole)}
              className="w-full rounded-xl surface-elevated hover:border-cyan-500/50 py-2.5 px-4 text-base font-medium text-cyan-400 transition-colors"
            >
              Entrar como Dev ({devRole})
            </button>
          </div>
        )}

        {onOpenDriverPortal && (
          <div className="mt-5 pt-4 border-t border-theme">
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

        <p className="mt-6 text-base text-center text-muted-theme">
          PWA Local-First • Dados armazenados no navegador (IndexedDB)
        </p>
      </div>
    </div>
  );
}
