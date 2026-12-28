import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { loadConfig } from './config.js';
import { registerAuthRoutes } from './auth.js';
import { buildSecurityHeaders } from './security.js';
import { createPgEntityStore } from './pgStore.js';
import { registerDataRoutes } from './dataRoutes.js';
import { registerMercadoLivreRoutes } from './mercadoLivreRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start() {
  const config = loadConfig();
  const app = Fastify({ logger: true, trustProxy: true });
  const secHeaders = buildSecurityHeaders(config.appUrl.startsWith('https://'));

  app.addHook('onSend', async (_req, reply, payload) => {
    for (const [k, v] of Object.entries(secHeaders)) {
      reply.header(k, v);
    }
    return payload;
  });

  await app.register(cookie);
  registerAuthRoutes(app, config);
  registerMercadoLivreRoutes(app, config);

  if (config.storageMode === 'postgres' && config.databaseUrl) {
    const pgStore = createPgEntityStore(config.databaseUrl);
    await pgStore.initSchema();
    registerDataRoutes(app, config, pgStore);
    app.addHook('onClose', async () => {
      await pgStore.close();
    });
    app.log.info('Hermes rodando em modo PostgreSQL (Single-Tenant)');
  } else {
    app.log.info('Hermes rodando em modo Demo (IndexedDB local)');
  }

  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir)) {
    await app.register(fastifyStatic, {
      root: distDir,
      prefix: '/'
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'Rota não encontrada' });
      }
      return reply.sendFile('index.html');
    });
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
