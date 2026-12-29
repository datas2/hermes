import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ServerConfig, UserRole } from './config.js';
import { createRateLimiter } from './security.js';

export interface SessionUser {
  email: string;
  name: string;
  picture?: string;
  role: UserRole;
  exp: number;
}

const SESSION_COOKIE = 'hermes_session';
const OAUTH_STATE_COOKIE = 'hermes_oauth_state';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias

export function signToken(payload: object, secret: string): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken<T>(token: string | undefined, secret: string): T | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function getSessionUser(req: FastifyRequest, secret: string): SessionUser | null {
  const token = req.cookies[SESSION_COOKIE];
  const user = verifyToken<SessionUser>(token, secret);
  if (!user) return null;
  if (typeof user.exp !== 'number' || Date.now() > user.exp) return null;
  return user;
}

export function isAuthorizedEmail(
  email: string,
  allowedEmails: Map<string, UserRole>
): { allowed: boolean; role: UserRole | null } {
  const normalized = email.trim().toLowerCase();
  const role = allowedEmails.get(normalized) ?? null;
  return { allowed: role !== null, role };
}

function setSessionCookie(reply: FastifyReply, user: SessionUser, config: ServerConfig): void {
  const token = signToken(user, config.sessionSecret);
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.appUrl.startsWith('https://'),
    maxAge: Math.floor(SESSION_TTL_MS / 1000)
  });
}

export function registerAuthRoutes(app: FastifyInstance, config: ServerConfig): void {
  const redirectUri = `${config.appUrl}/api/auth/google/callback`;
  const oauthConfigured = Boolean(config.googleClientId && config.googleClientSecret);
  const authLimiter = createRateLimiter({ maxRequests: 25, windowMs: 60_000 });

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/auth/')) return;
    const result = authLimiter.check(req.ip || 'unknown');
    if (!result.allowed) {
      reply.header('Retry-After', String(result.retryAfterSeconds));
      return reply.code(429).send({ error: 'Muitas tentativas. Aguarde alguns segundos.' });
    }
  });

  app.get('/api/health', async () => ({
    ok: true,
    oauthConfigured,
    allowDevLogin: config.allowDevLogin,
    allowDemoLogin: config.allowDemoLogin,
    allowedCount: config.allowedEmails.size,
    storageMode: config.storageMode
  }));

  app.get('/api/auth/me', async (req, reply) => {
    const user = getSessionUser(req, config.sessionSecret);
    if (!user) {
      return reply.code(401).send({ error: 'Não autenticado' });
    }
    return {
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: user.role
    };
  });

  app.get('/api/auth/google', async (_req, reply) => {
    if (!oauthConfigured) {
      return reply.redirect('/?auth_error=oauth_not_configured');
    }

    const state = crypto.randomBytes(24).toString('base64url');
    reply.setCookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: config.appUrl.startsWith('https://'),
      maxAge: 600
    });

    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account'
    });

    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (req, reply) => {
    if (!oauthConfigured) {
      return reply.redirect('/?auth_error=oauth_not_configured');
    }

    const query = req.query as { code?: string; state?: string; error?: string };
    const savedState = req.cookies[OAUTH_STATE_COOKIE];
    reply.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

    if (query.error) {
      return reply.redirect('/?auth_error=oauth_denied');
    }

    if (!query.code || !query.state || !savedState || query.state !== savedState) {
      return reply.redirect('/?auth_error=invalid_state');
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: query.code,
          client_id: config.googleClientId,
          client_secret: config.googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code'
        })
      });

      if (!tokenRes.ok) {
        return reply.redirect('/?auth_error=token_exchange_failed');
      }

      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        return reply.redirect('/?auth_error=token_missing');
      }

      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });

      if (!userRes.ok) {
        return reply.redirect('/?auth_error=userinfo_failed');
      }

      const profile = (await userRes.json()) as {
        email?: string;
        verified_email?: boolean;
        name?: string;
        picture?: string;
      };

      if (!profile.email || profile.verified_email === false) {
        return reply.redirect('/?auth_error=email_unverified');
      }

      const authCheck = isAuthorizedEmail(profile.email, config.allowedEmails);
      if (!authCheck.allowed || !authCheck.role) {
        return reply.redirect(`/?auth_error=unauthorized&email=${encodeURIComponent(profile.email)}`);
      }

      setSessionCookie(
        reply,
        {
          email: profile.email.toLowerCase(),
          name: profile.name || profile.email,
          picture: profile.picture,
          role: authCheck.role,
          exp: Date.now() + SESSION_TTL_MS
        },
        config
      );

      return reply.redirect('/');
    } catch {
      return reply.redirect('/?auth_error=oauth_exception');
    }
  });

  app.post('/api/auth/dev-login', async (req, reply) => {
    if (!config.allowDevLogin && !config.allowDemoLogin) {
      return reply.code(403).send({ error: 'Dev/Demo login desabilitado' });
    }

    const body = (req.body || {}) as { email?: string; role?: UserRole };
    const email = (body.email || 'admin@hermes.local').trim().toLowerCase();
    const role: UserRole =
      body.role &&
      ['admin', 'financeiro', 'comercial', 'compras', 'operacoes', 'rh', 'logistica'].includes(
        body.role
      )
        ? body.role
        : 'admin';

    const user: SessionUser = {
      email,
      name: config.allowDemoLogin && !config.allowDevLogin ? `Demo (${role})` : `Dev (${role})`,
      role,
      exp: Date.now() + SESSION_TTL_MS
    };

    setSessionCookie(reply, user, config);
    return {
      email: user.email,
      name: user.name,
      role: user.role
    };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });
}
