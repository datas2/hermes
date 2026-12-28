import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMlRateLimiter, registerMercadoLivreRoutes } from './mercadoLivreRoutes.js';
import type { ServerConfig } from './config.js';

const baseConfig: ServerConfig = {
  port: 3001,
  appUrl: 'http://localhost:5173',
  googleClientId: '',
  googleClientSecret: '',
  sessionSecret: 'test-secret-1234567890',
  allowedUsers: new Map(),
  allowDevLogin: true,
  storageMode: 'demo',
  databaseUrl: ''
};

describe('mercadoLivreRoutes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows up to maxRequests within window and blocks excess with retryAfterSec', () => {
    const limiter = createMlRateLimiter(3, 60_000);
    const t0 = 1_000_000;

    expect(limiter.check('user:a@b.com', t0).allowed).toBe(true);
    expect(limiter.check('user:a@b.com', t0 + 1000).allowed).toBe(true);
    expect(limiter.check('user:a@b.com', t0 + 2000).allowed).toBe(true);

    const blocked = limiter.check('user:a@b.com', t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(57);

    expect(limiter.check('user:other@b.com', t0 + 3000).allowed).toBe(true);
    expect(limiter.check('user:a@b.com', t0 + 61_000).allowed).toBe(true);
  });

  it('validates query/item params and requires auth in postgres mode', async () => {
    const appDemo = Fastify();
    await appDemo.register(cookie);
    registerMercadoLivreRoutes(appDemo, baseConfig);

    const badSearch = await appDemo.inject({ method: 'GET', url: '/api/mercadolivre/search?q=a' });
    expect(badSearch.statusCode).toBe(400);

    const badItem = await appDemo.inject({ method: 'GET', url: '/api/mercadolivre/item/INVALID' });
    expect(badItem.statusCode).toBe(400);

    const appPg = Fastify();
    await appPg.register(cookie);
    registerMercadoLivreRoutes(appPg, { ...baseConfig, storageMode: 'postgres' });
    const unauth = await appPg.inject({
      method: 'GET',
      url: '/api/mercadolivre/search?q=notebook'
    });
    expect(unauth.statusCode).toBe(401);
  });

  it('caches search results and preserves upstream ML quota', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 'MLB999999',
              title: 'Notebook Teste',
              price: 2500,
              permalink: 'https://produto.mercadolivre.com.br/MLB999999',
              seller: { nickname: 'Loja Teste', seller_reputation: { level_id: '5_green' } },
              shipping: { logistic_type: 'fulfillment', free_shipping: true }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const app = Fastify();
    await app.register(cookie);
    registerMercadoLivreRoutes(app, baseConfig);

    const first = await app.inject({ method: 'GET', url: '/api/mercadolivre/search?q=notebook' });
    expect(first.statusCode).toBe(200);
    expect(first.json().cached).toBe(false);
    expect(first.json().listings[0].priceCents).toBe(250000);

    const second = await app.inject({ method: 'GET', url: '/api/mercadolivre/search?q=notebook' });
    expect(second.statusCode).toBe(200);
    expect(second.json().cached).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
