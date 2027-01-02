import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { loadProxyPolicy } from '../infrastructure/config/proxy.js';
import { loadParticipantAuth } from '../infrastructure/config/participant-auth.js';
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
const participantAuth = demo ? undefined : loadParticipantAuth(process.env);
const server = buildServer({
  ...(connection && { db: connection.db }),
  origin: origin.origin,
  participantAuth,
  proxyPolicy: loadProxyPolicy(process.env),
  secure,
});
if (!demo && process.env.PARTICIPANT_AUTH_ENABLED === '1' && (!participantAuth || !connection))
  server.log.warn('participant authentication configuration incomplete');
if (connection) {
  connection.pool.on('error', () => server.log.error('postgres idle connection failed'));
  server.addHook('onClose', () => connection.pool.end());
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void server.close());
}
if (secure) {
  const root = fileURLToPath(new URL('../../client/', import.meta.url));
  await server.register(fastifyStatic, {
    root,
    setHeaders(reply, filePath) {
      const relativePath = filePath.slice(root.length);
      const versioned = /^assets\/[^/]+-[\w-]{8,}\.(js|css)$/.test(relativePath);
      reply.header('Cache-Control', versioned ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  server.setNotFoundHandler((request, reply) => {
    const pathname = request.url.split('?')[0];
    if (
      request.method !== 'GET' ||
      pathname === '/api' ||
      pathname.startsWith('/api/') ||
      pathname.startsWith('/assets/') ||
      pathname.startsWith('/icons/') ||
      /\.[^/]+$/.test(pathname)
    ) {
      return reply.code(404).send({ message: 'Not found' });
    }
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
