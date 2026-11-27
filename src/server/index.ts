import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { loadEnvironment } from '../infrastructure/config/environment.js';
import { openPostgres } from '../infrastructure/persistence/postgres.js';
import { buildServer } from './app.js';

const environment = loadEnvironment();
const secure = environment.nodeEnv === 'production';
const demo = !secure && process.env.VITE_DEMO === '1';
const databaseUrl = demo ? undefined : process.env.DATABASE_URL;
const appOrigin = process.env.APP_ORIGIN;
if (secure && (!databaseUrl || !appOrigin)) {
  throw new Error('Configure DATABASE_URL e APP_ORIGIN em produção.');
}
const origin = new URL(appOrigin ?? 'http://localhost:5173');
if (
  origin.origin !== (appOrigin ?? origin.origin) ||
  !['http:', 'https:'].includes(origin.protocol) ||
  (secure && origin.protocol !== 'https:')
) {
  throw new Error('APP_ORIGIN deve ser uma origem válida, sem caminho e com HTTPS em produção.');
}
const connection = databaseUrl ? openPostgres(databaseUrl) : undefined;
const server = buildServer({
  ...(connection && { db: connection.db }),
  origin: origin.origin,
  secure,
});
if (connection) {
  connection.pool.on('error', () => server.log.error('postgres idle connection failed'));
  server.addHook('onClose', () => connection.pool.end());
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void server.close());
}
if (secure) {
  const root = fileURLToPath(new URL('../../client/', import.meta.url));
  await server.register(fastifyStatic, { root });
  server.setNotFoundHandler((request, reply) => {
    if (request.raw.url?.startsWith('/api/')) return reply.code(404).send({ message: 'Not found' });
    return reply.sendFile('index.html');
  });
}

try {
  await server.listen({ host: environment.host, port: environment.port });
} catch {
  server.log.error('server startup failed');
  process.exitCode = 1;
  await server.close();
}
