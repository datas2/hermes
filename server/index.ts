import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { loadConfig } from './config.js';
import { registerAuthRoutes } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start() {
  const config = loadConfig();
  const app = Fastify({ logger: true });

  await app.register(cookie);
  registerAuthRoutes(app, config);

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
