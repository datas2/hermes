import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserSession } from '../types/finance';

interface HealthStatus {
  oauthConfigured: boolean;
  allowDevLogin: boolean;
  allowedCount: number;
  storageMode?: 'demo' | 'postgres';
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  health: HealthStatus | null;
  authError: string | null;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  devLogin: (
    email?: string,
    role?: 'admin' | 'financeiro' | 'comercial' | 'compras' | 'operacoes' | 'rh'
  ) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured: 'Google OAuth2 ainda não foi configurado no servidor (.env).',
  oauth_denied: 'Login cancelado ou negado no Google.',
  invalid_state: 'Sessão de login expirada. Tente novamente.',
  token_exchange_failed: 'Falha ao validar token com o Google.',
  email_unverified: 'Seu email Google precisa estar verificado.',
  unauthorized: 'Seu email não está na lista de emails autorizados (ALLOWED_EMAILS).',
  oauth_exception: 'Erro inesperado durante autenticação Google.'
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('auth_error');
    if (!code) return null;
    const email = params.get('email');
    const base = AUTH_ERROR_MESSAGES[code] || 'Falha na autenticação.';
    return email ? `${base} (${email})` : base;
  });

  const refreshUser = useCallback(async () => {
    try {
      const [meRes, healthRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/health')]);
      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthStatus);
      }
      if (meRes.ok) {
        setUser((await meRes.json()) as UserSession);
        if (window.location.search.includes('auth_error=')) {
          window.history.replaceState({}, '', window.location.pathname);
          setAuthError(null);
        }
      } else {
        setUser(null);
      }
    } catch {
      // Offline / PWA mode: manter sessão anterior se houver cache em memória
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const devLogin = async (
    email = 'admin@hermes.local',
    role: 'admin' | 'financeiro' | 'comercial' | 'compras' | 'operacoes' | 'rh' = 'admin'
  ) => {
    const res = await fetch('/api/auth/dev-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role })
    });
    if (res.ok) {
      setUser((await res.json()) as UserSession);
      setAuthError(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, health, authError, refreshUser, logout, devLogin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
