import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildServer } from './app.js';

describe('GET /api/health', () => {
  let server: FastifyInstance | undefined;
  afterEach(async () => {
    await server?.close();
  });
  it('returns 200 and the public health contract', async () => {
    const activeServer = buildServer();
    server = activeServer;
    const response = await activeServer.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });
});
