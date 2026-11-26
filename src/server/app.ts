import Fastify, { type FastifyInstance } from 'fastify';
import { healthResponseSchema, type HealthResponse } from '../contracts/health.js';

export function buildServer(): FastifyInstance {
  const server = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });
  server.get('/api/health', async (): Promise<HealthResponse> =>
    healthResponseSchema.parse({ status: 'ok' }),
  );
  return server;
}
