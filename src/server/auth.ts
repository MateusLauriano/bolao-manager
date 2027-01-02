import type { FastifyInstance, FastifyRequest } from 'fastify';
import { loginSchema, sessionSchema } from '../contracts/auth.js';
import type { Database } from '../infrastructure/persistence/postgres.js';
import {
  login,
  readSession,
  revokeSession,
  sessionSeconds,
} from '../infrastructure/security/sessions.js';

interface AuthOptions {
  db?: Database;
  origin: string;
  secure: boolean;
}

export function readToken(request: FastifyRequest, name: string) {
  const values = request.headers.cookie
    ?.split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith(`${name}=`));
  if (values?.length !== 1) return;
  const token = values[0].slice(name.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

export function sessionCookie(name: string, token: string, age: number, secure: boolean) {
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
}

export function registerAuth(
  server: FastifyInstance,
  { db, origin, secure }: AuthOptions,
  clientIp: (request: FastifyRequest) => string,
) {
  const cookieName = secure ? '__Host-bolao_session' : 'bolao_session';
  const cookie = (token: string, age: number) => sessionCookie(cookieName, token, age, secure);

  const attempts = new Map<string, number>();
  let resetAt = Date.now() + 60_000;
  let pending = 0;

  server.addHook('onRequest', async (request, reply) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
    if (request.headers.origin !== origin) {
      return reply.code(403).send({ code: 'forbidden' });
    }
  });

  async function authenticate(request: FastifyRequest) {
    const token = readToken(request, cookieName);
    return db && token ? await readSession(db, token) : undefined;
  }

  server.get('/api/auth/session', async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    const scope = await authenticate(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    return sessionSchema.parse({ pool: { id: scope.poolId, name: scope.poolName } });
  });

  server.post('/api/auth/login', { bodyLimit: 4096 }, async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    if (Date.now() >= resetAt) {
      resetAt = Date.now() + 60_000;
      attempts.clear();
    }
    const ip = clientIp(request);
    const count = attempts.get(ip) ?? 0;
    if (count >= 5 || pending >= 4 || attempts.size >= 1000) {
      return reply.header('Retry-After', '60').code(429).send({ code: 'rate_limited' });
    }
    attempts.set(ip, count + 1);

    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: 'validation',
        fields: parsed.error.flatten().fieldErrors,
      });
    }
    pending++;
    try {
      const token = await login(
        db,
        parsed.data.login,
        parsed.data.password,
        readToken(request, cookieName),
      );
      if (!token) return reply.code(401).send({ code: 'unauthenticated' });
      return reply.header('Set-Cookie', cookie(token, sessionSeconds)).code(204).send();
    } finally {
      pending--;
    }
  });

  server.post('/api/auth/logout', async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    const token = readToken(request, cookieName);
    if (token) await revokeSession(db, token);
    return reply.header('Set-Cookie', cookie('', 0)).code(204).send();
  });
  return authenticate;
}
