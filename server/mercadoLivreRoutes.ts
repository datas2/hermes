import type { FastifyInstance, FastifyRequest } from 'fastify';
import { getSessionUser } from './auth.js';
import type { ServerConfig } from './config.js';

export interface MlNormalizedListing {
  id: string;
  title: string;
  priceCents: number;
  permalink: string;
  thumbnail?: string;
  sellerName: string;
  sellerReputation: 'green' | 'yellow' | 'red' | 'unknown';
  isFull: boolean;
  freeShipping: boolean;
  estimatedDeliveryDays: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createMlRateLimiter(maxRequests = 15, windowMs = 60_000) {
  const buckets = new Map<string, RateBucket>();

  return {
    check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
      const existing = buckets.get(key);
      if (!existing || now >= existing.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        if (buckets.size > 2000) {
          for (const [k, v] of buckets.entries()) {
            if (now >= v.resetAt) buckets.delete(k);
          }
        }
        return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, maxRequests - 1) };
      }

      if (existing.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        return { allowed: false, retryAfterSec, remaining: 0 };
      }

      existing.count += 1;
      return {
        allowed: true,
        retryAfterSec: 0,
        remaining: Math.max(0, maxRequests - existing.count)
      };
    }
  };
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function createTtlCache<T>(ttlMs = 10 * 60_000, maxSize = 500) {
  const store = new Map<string, CacheEntry<T>>();
  return {
    get(key: string, now = Date.now()): T | null {
      const entry = store.get(key);
      if (!entry) return null;
      if (now >= entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    set(key: string, value: T, now = Date.now()): void {
      if (store.size >= maxSize) {
        const firstKey = store.keys().next().value;
        if (firstKey) store.delete(firstKey);
      }
      store.set(key, { value, expiresAt: now + ttlMs });
    }
  };
}

function mapSellerReputation(levelId?: string): 'green' | 'yellow' | 'red' | 'unknown' {
  if (!levelId) return 'unknown';
  if (levelId.startsWith('5_') || levelId.startsWith('4_')) return 'green';
  if (levelId.startsWith('3_')) return 'yellow';
  if (levelId.startsWith('2_') || levelId.startsWith('1_')) return 'red';
  return 'unknown';
}

interface RawMlSearchItem {
  id?: string;
  title?: string;
  price?: number;
  permalink?: string;
  thumbnail?: string;
  seller?: {
    nickname?: string;
    seller_reputation?: { level_id?: string };
  };
  shipping?: {
    logistic_type?: string;
    free_shipping?: boolean;
  };
}

function normalizeMlItem(raw: RawMlSearchItem): MlNormalizedListing | null {
  if (!raw.id || !raw.title || typeof raw.price !== 'number' || raw.price <= 0) return null;
  const logistic = raw.shipping?.logistic_type || '';
  const isFull = logistic === 'fulfillment';
  const freeShipping = Boolean(raw.shipping?.free_shipping);
  const estimatedDeliveryDays = isFull ? 2 : logistic === 'xd_drop_off' ? 4 : 6;

  return {
    id: raw.id,
    title: raw.title,
    priceCents: Math.round(raw.price * 100),
    permalink: raw.permalink || `https://produto.mercadolivre.com.br/${raw.id}`,
    thumbnail: raw.thumbnail,
    sellerName: raw.seller?.nickname || 'Vendedor Mercado Livre',
    sellerReputation: mapSellerReputation(raw.seller?.seller_reputation?.level_id),
    isFull,
    freeShipping,
    estimatedDeliveryDays
  };
}

async function resolveMlAccessToken(): Promise<string | null> {
  const staticToken = process.env.ML_ACCESS_TOKEN?.trim();
  if (staticToken) return staticToken;

  const clientId = process.env.ML_CLIENT_ID?.trim();
  const clientSecret = process.env.ML_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  try {
    const res = await fetch('https://api.mercadolibre.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token || null;
  } catch {
    return null;
  }
}

export function registerMercadoLivreRoutes(app: FastifyInstance, config: ServerConfig): void {
  const maxPerMin = Math.min(
    60,
    Math.max(3, Number(process.env.ML_RATE_LIMIT_PER_MIN || 15))
  );
  const limiter = createMlRateLimiter(maxPerMin, 60_000);
  const searchCache = createTtlCache<MlNormalizedListing[]>(10 * 60_000);
  const itemCache = createTtlCache<MlNormalizedListing>(10 * 60_000);

  const getRateKey = (req: FastifyRequest): string => {
    const user = getSessionUser(req, config.sessionSecret);
    return user ? `user:${user.email}` : `ip:${req.ip}`;
  };

  app.get('/api/mercadolivre/search', async (req, reply) => {
    if (config.storageMode === 'postgres' && !getSessionUser(req, config.sessionSecret)) {
      return reply.code(401).send({ error: 'Não autenticado.' });
    }

    const queryObj = req.query as { q?: string };
    const q = (queryObj?.q || '').trim();
    if (q.length < 2) {
      return reply.code(400).send({ error: 'Informe ao menos 2 caracteres para buscar no Mercado Livre.' });
    }

    const cacheKey = `search:${q.toLowerCase()}`;
    const cached = searchCache.get(cacheKey);
    if (cached) {
      return { listings: cached, cached: true };
    }

    const limitCheck = limiter.check(getRateKey(req));
    if (!limitCheck.allowed) {
      reply.header('Retry-After', String(limitCheck.retryAfterSec));
      return reply.code(429).send({
        error: `Limite interno de consultas ao Mercado Livre atingido (${maxPerMin}/min). Aguarde ${limitCheck.retryAfterSec}s.`,
        retryAfterSec: limitCheck.retryAfterSec
      });
    }

    try {
      const token = await resolveMlAccessToken();
      const url = `https://api.mercadolibre.com/sites/MLB/search?q=${encodeURIComponent(q)}&limit=20`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        signal: AbortSignal.timeout(7000)
      });

      if (!res.ok) {
        return reply.code(502).send({
          error: `Mercado Livre retornou status ${res.status}. Verifique credenciais OAuth no servidor ou cole o link manualmente.`
        });
      }

      const payload = (await res.json()) as { results?: RawMlSearchItem[] };
      const listings = (payload.results || [])
        .map(normalizeMlItem)
        .filter((x): x is MlNormalizedListing => x !== null);

      searchCache.set(cacheKey, listings);
      return { listings, cached: false };
    } catch {
      return reply.code(502).send({
        error: 'Não foi possível conectar ao Mercado Livre agora. Use o cadastro manual ou cole o link do anúncio.'
      });
    }
  });

  app.get('/api/mercadolivre/item/:id', async (req, reply) => {
    if (config.storageMode === 'postgres' && !getSessionUser(req, config.sessionSecret)) {
      return reply.code(401).send({ error: 'Não autenticado.' });
    }

    const params = req.params as { id?: string };
    const itemId = (params?.id || '').trim().toUpperCase();
    if (!/^MLB\d{6,14}$/.test(itemId)) {
      return reply.code(400).send({ error: 'ID de anúncio Mercado Livre inválido (esperado MLB...).' });
    }

    const cached = itemCache.get(itemId);
    if (cached) {
      return { listing: cached, cached: true };
    }

    const limitCheck = limiter.check(getRateKey(req));
    if (!limitCheck.allowed) {
      reply.header('Retry-After', String(limitCheck.retryAfterSec));
      return reply.code(429).send({
        error: `Limite interno de consultas ao Mercado Livre atingido (${maxPerMin}/min). Aguarde ${limitCheck.retryAfterSec}s.`,
        retryAfterSec: limitCheck.retryAfterSec
      });
    }

    try {
      const token = await resolveMlAccessToken();
      const res = await fetch(`https://api.mercadolibre.com/items/${itemId}`, {
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        signal: AbortSignal.timeout(7000)
      });

      if (!res.ok) {
        return reply.code(502).send({
          error: `Mercado Livre retornou status ${res.status} para o anúncio ${itemId}.`
        });
      }

      const raw = (await res.json()) as RawMlSearchItem;
      const listing = normalizeMlItem(raw);
      if (!listing) {
        return reply.code(404).send({ error: 'Anúncio não encontrado ou sem preço válido.' });
      }

      itemCache.set(itemId, listing);
      return { listing, cached: false };
    } catch {
      return reply.code(502).send({
        error: 'Não foi possível consultar o anúncio no Mercado Livre agora.'
      });
    }
  });
}
