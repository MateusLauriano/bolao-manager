import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvironment } from '../infrastructure/config/environment.js';
import { buildServer } from './app.js';

const environment = loadEnvironment();
const server = buildServer();
const currentDirectory = dirname(fileURLToPath(import.meta.url));
const clientDirectory = join(currentDirectory, '..', 'client');

if (environment.nodeEnv === 'production' && existsSync(clientDirectory)) {
  await server.register(fastifyStatic, { root: clientDirectory });
  server.setNotFoundHandler((request, reply) => {
    if (request.raw.url?.startsWith('/api/')) return reply.code(404).send({ message: 'Not found' });
    return reply.sendFile('index.html');
  });
}

try {
  await server.listen({ host: environment.host, port: environment.port });
} catch (error: unknown) {
  server.log.error(error);
  process.exitCode = 1;
  await server.close();
}
