import { setTimeout as delay } from 'node:timers/promises';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requestCodeSchema, verifyCodeSchema } from '../contracts/participant-auth.js';
import { RuleError } from '../domain/bolao.js';
import { accessCodeMail } from '../infrastructure/mail/access-code.js';
import { MailFailure } from '../infrastructure/mail/mailer.js';
import type { Database } from '../infrastructure/persistence/postgres.js';
import { participants } from '../infrastructure/persistence/schema.js';
import { runPoolMutation } from '../infrastructure/persistence/transaction.js';
import {
  logoutParticipant,
  participantAuthentication,
  participantContext,
  participantSessionSeconds,
  readParticipantAccess,
  readParticipantSession,
  revokeParticipantAccess,
  type ParticipantAuth,
} from '../infrastructure/security/participant-access.js';
import { registerParticipantArea } from './participant-area.js';
import { readToken, sessionCookie, type registerAuth } from './auth.js';

const bodyLimit = { bodyLimit: 4096 };
const denied = { code: 'invalid_code' };
const idParam = z.object({ id: z.uuid() });

export function registerParticipantAuth(
  server: FastifyInstance,
  db: Database | undefined,
  config: ParticipantAuth | undefined,
  secure: boolean,
  administrator: ReturnType<typeof registerAuth>,
) {
  const enabled = Boolean(db && config);
  const name = secure ? '__Host-bolao_participant' : 'bolao_participant';
  server.get('/api/participant/session', async (request) => {
    const token = readToken(request, name);
    const participant =
      db && config && token ? await readParticipantSession(db, config.poolId, token) : undefined;
    return {
      enabled,
      participant:
        participant && token
          ? { name: participant.name, context: participantContext(token) }
          : null,
    };
  });

  if (!db) return;
  server.get('/api/bolao/participants/:id/access', async (request, reply) => {
    const scope = await administrator(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ code: 'validation' });
    const access = await readParticipantAccess(db, {
      poolId: scope.poolId,
      participantId: params.data.id,
    });
    if (!access) return reply.code(404).send({ code: 'not_found' });
    return { ...access, enabled: config?.poolId === scope.poolId };
  });
  server.post('/api/bolao/participants/:id/access/revoke', bodyLimit, async (request, reply) => {
    const scope = await administrator(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ code: 'validation' });
    const participantId = params.data.id;
    const key = z.uuid().safeParse(request.headers['idempotency-key']);
    if (!key.success) return reply.code(400).send({ code: 'validation' });
    await runPoolMutation(
      db,
      scope,
      { operation: 'revokeParticipantAccess', key: key.data, payload: { participantId } },
      z.literal(true),
      async (tx, poolId) => {
        const [participant] = await tx
          .select({ id: participants.id })
          .from(participants)
          .where(and(eq(participants.poolId, poolId), eq(participants.id, participantId)))
          .for('update');
        if (!participant) throw new RuleError('Participante não encontrado.', 404);
        await revokeParticipantAccess(tx, { poolId, participantId }, new Date());
        return {
          result: true,
          audit: {
            type: 'revokeParticipantAccess',
            entity: 'participant',
            entityId: participantId,
            description: 'Revogação de acesso do participante',
            details: { references: [participantId] },
          },
        };
      },
    );
    return reply.code(204).send();
  });

  if (!config) return;

  registerParticipantArea(server, db, config.poolId, name);
  const auth = participantAuthentication(db, config);
  const ip = (request: FastifyRequest) =>
    config.clientIp?.(request.ip, request.headers['x-forwarded-for']) ?? request.ip;
  const pending = new Set<Promise<void>>();
  let running = 0;

  async function authenticate(run: () => Promise<string | undefined>) {
    const start = performance.now();
    let result: string | undefined;
    if (running < 2) {
      running++;
      try {
        result = await run();
      } catch {
        server.log.warn('participant authentication temporarily unavailable');
      } finally {
        running--;
      }
    }
    await delay(Math.max(0, 150 - (performance.now() - start)));
    return result;
  }

  let cleanup: Promise<void> | undefined;
  const timer = setInterval(() => {
    cleanup ??= auth
      .cleanup()
      .catch(() => server.log.warn('participant access cleanup failed'))
      .finally(() => {
        cleanup = undefined;
      });
  }, 15 * 60_000).unref();
  server.addHook('onClose', async () => {
    clearInterval(timer);
    await Promise.all([cleanup, ...pending]);
  });

  server.post('/api/participant/request-code', bodyLimit, async (request, reply) => {
    const parsed = requestCodeSchema.safeParse(request.body);
    const email = parsed.success ? parsed.data.email : '';
    const code = await authenticate(() => auth.issue(email, ip(request)));
    if (code && pending.size < 8) {
      const delivery = Promise.resolve()
        .then(() => config.mailer.send(accessCodeMail(email, code)))
        .catch((error: unknown) =>
          server.log.warn(
            {
              reason: error instanceof MailFailure ? error.reason : 'unavailable',
            },
            'participant email delivery failed',
          ),
        )
        .finally(() => pending.delete(delivery));
      pending.add(delivery);
    } else if (code) {
      server.log.warn('participant email delivery capacity reached');
    }
    return reply.code(202).send({ code: 'accepted' });
  });
  server.post('/api/participant/verify-code', bodyLimit, async (request, reply) => {
    const parsed = verifyCodeSchema.safeParse(request.body);
    const token = await authenticate(() =>
      auth.verify(
        parsed.success ? parsed.data.email : '',
        parsed.success ? parsed.data.code : '',
        ip(request),
        readToken(request, name),
      ),
    );
    if (!token) return reply.code(401).send(denied);
    return reply
      .header('Set-Cookie', sessionCookie(name, token, participantSessionSeconds, secure))
      .code(204)
      .send();
  });
  server.post('/api/participant/logout', async (request, reply) => {
    const token = readToken(request, name);
    const context = request.headers['x-participant-context'];
    if (token && context !== undefined && context !== participantContext(token))
      return reply.code(401).send({ code: 'unauthenticated' });
    if (token) await logoutParticipant(db, config.poolId, token);
    return reply
      .header('Set-Cookie', sessionCookie(name, '', 0, secure))
      .code(204)
      .send();
  });
}
