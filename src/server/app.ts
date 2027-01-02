import { loadProxyPolicy } from '../infrastructure/config/proxy.js';
import Fastify, { type FastifyRequest, type FastifyInstance } from 'fastify';
import { healthResponseSchema, type HealthResponse } from '../contracts/health.js';
import { Forbidden, IdempotencyConflict } from '../infrastructure/persistence/transaction.js';
import { registerBolao } from './bolao.js';
import { RuleError } from '../domain/bolao.js';
import type { ParticipantAuth } from '../infrastructure/security/participant-access.js';
import { registerParticipantAuth } from './participant-auth.js';
import { registerAuth } from './auth.js';

export function buildServer(
  options?: Parameters<typeof registerAuth>[1] & {
    participantAuth?: ParticipantAuth;
    proxyPolicy?: ReturnType<typeof loadProxyPolicy>;
  },
): FastifyInstance {
  const server = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    logController: new Fastify.LogController({ disableRequestLogging: true }),
  });
  server.addHook('onRequest', async (request, reply) => {
    reply.headers({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    if (options?.secure) reply.header('Strict-Transport-Security', 'max-age=31536000');
  });
  server.addHook('onResponse', async (request, reply) => {
    request.log.info(
      { status: reply.statusCode, durationMs: reply.elapsedTime },
      'request completed',
    );
  });
  server.setErrorHandler((error, request, reply) => {
    if (error instanceof RuleError)
      return reply.code(error.status).send({
        code: error.status === 409 ? 'conflict' : error.status === 404 ? 'not_found' : 'validation',
        message: error.message,
      });
    if (error instanceof Forbidden) return reply.code(403).send({ code: 'forbidden' });
    if (error instanceof IdempotencyConflict) return reply.code(409).send({ code: 'conflict' });
    if (
      typeof error === 'object' &&
      error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      return reply.code(error.statusCode).send({ code: 'invalid_request' });
    }
    request.log.error('request failed');
    return reply.code(503).send({ code: 'unavailable' });
  });
  server.get('/api/health', async (): Promise<HealthResponse> =>
    healthResponseSchema.parse({ status: 'ok' }),
  );
  const policy = options?.proxyPolicy ?? loadProxyPolicy({});
  if (policy.invalid)
    server.log.warn('Invalid or conflicting proxy configuration. Forwarded addresses ignored.');
  const clientIp = (resolve: typeof policy.admin) => (request: FastifyRequest) =>
    resolve(request.ip, request.headers[policy.header]);
  const authenticate = registerAuth(
    server,
    options ?? { origin: 'http://localhost:5173', secure: false },
    clientIp(policy.admin),
  );
  registerBolao(server, options?.db, authenticate);
  registerParticipantAuth(
    server,
    options?.db,
    options?.participantAuth,
    options?.secure ?? false,
    authenticate,
    clientIp(policy.participant),
  );
  return server;
}
