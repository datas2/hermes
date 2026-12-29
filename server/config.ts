export type UserRole =
  | 'admin'
  | 'financeiro'
  | 'comercial'
  | 'compras'
  | 'operacoes'
  | 'rh'
  | 'logistica';

export type StorageMode = 'demo' | 'postgres';

export interface ServerConfig {
  port: number;
  appUrl: string;
  nodeEnv: string;
  googleClientId: string;
  googleClientSecret: string;
  sessionSecret: string;
  allowedEmails: Map<string, UserRole>;
  allowDevLogin: boolean;
  allowDemoLogin: boolean;
  databaseUrl: string;
  storageMode: StorageMode;
}

const VALID_ROLES = new Set<UserRole>([
  'admin',
  'financeiro',
  'comercial',
  'compras',
  'operacoes',
  'rh',
  'logistica'
]);

export function parseAllowedEmails(raw: string | undefined): Map<string, UserRole> {
  const map = new Map<string, UserRole>();
  if (!raw) return map;

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const [emailPart, rolePart] = trimmed.split(':').map((s) => s.trim().toLowerCase());
    if (!emailPart || !emailPart.includes('@')) continue;
    const role: UserRole =
      rolePart && VALID_ROLES.has(rolePart as UserRole) ? (rolePart as UserRole) : 'admin';
    map.set(emailPart, role);
  }

  return map;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT || 3001);
  const nodeEnv = env.NODE_ENV || 'development';
  const appUrl = (env.APP_URL || `http://localhost:${nodeEnv === 'production' ? port : 5173}`).replace(
    /\/+$/,
    ''
  );

  const devDefaultSecret = 'hermes-dev-secret-change-in-production';
  const sessionSecret = env.SESSION_SECRET || devDefaultSecret;
  if (nodeEnv === 'production' && (sessionSecret === devDefaultSecret || sessionSecret.length < 32)) {
    throw new Error(
      'SESSION_SECRET inseguro ou ausente em produção. Defina uma chave aleatória com pelo menos 32 caracteres.'
    );
  }

  const databaseUrl = (env.DATABASE_URL || '').trim();
  const storageMode: StorageMode = databaseUrl ? 'postgres' : 'demo';

  return {
    port,
    appUrl,
    nodeEnv,
    googleClientId: env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET || '',
    sessionSecret,
    allowedEmails: parseAllowedEmails(env.ALLOWED_EMAILS),
    allowDevLogin: env.ALLOW_DEV_LOGIN === 'true' && nodeEnv !== 'production',
    allowDemoLogin: storageMode === 'demo' && env.ALLOW_DEMO_LOGIN !== 'false',
    databaseUrl,
    storageMode
  };
}
