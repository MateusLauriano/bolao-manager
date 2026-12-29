import { financialEvidence } from '../contracts/financial-audit.js';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { operationSchema, type Preview, type ValidatedOperation } from '../contracts/bolao.js';
import {
  exactNumber,
  financialEffects,
  localDay,
  planOperation,
  RuleError,
} from '../domain/bolao.js';
import {
  loadPool,
  persistPlan,
  presentSnapshot,
  readAudit,
} from '../infrastructure/persistence/bolao.js';
import type { Database } from '../infrastructure/persistence/postgres.js';
import { runPoolMutation } from '../infrastructure/persistence/transaction.js';
import type { registerAuth } from './auth.js';

const gzipSnapshot = promisify(gzip);
const readOnly = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;
const confirmSchema = z.strictObject({
  operation: operationSchema,
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
const resultSchema = z.object({
  id: z.uuid(),
  message: z.string().optional(),
  revision: z.number().int().optional(),
});
const pixAudit = (key?: string) => ({ pixConfigurado: Boolean(key) });
const auditPage = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1) });
function verifyOperation(operation: ValidatedOperation) {
  if (
    operation.type === 'settleGames' &&
    !operation.ids.every((id) => z.uuid().safeParse(id).success)
  )
    throw new RuleError('Referência de jogo inválida.', 400);
  if ('id' in operation && !z.uuid().safeParse(operation.id).success) {
    throw new RuleError('Referência inválida.', 400);
  }
  return operation;
}

function fields(error: z.ZodError) {
  const result: Record<string, string> = Object.create(null);
  for (const issue of error.issues) {
    const field = String(issue.path.at(-1) ?? 'operation');
    result[field] = 'Verifique o valor informado.';
  }
  return { code: 'validation', fields: result };
}

export function registerBolao(
  server: FastifyInstance,
  db: Database | undefined,
  authenticate: ReturnType<typeof registerAuth>,
) {
  const secret = randomBytes(32);
  const token = (
    scope: { poolId: string; administratorId: string },
    revision: bigint,
    operation: ValidatedOperation,
    date: string,
  ) =>
    createHmac('sha256', secret)
      .update(
        JSON.stringify([scope.poolId, scope.administratorId, revision.toString(), operation, date]),
      )
      .digest('hex');

  server.get(
    '/api/bolao',
    {
      async onSend(request, reply, payload) {
        reply.header('Vary', 'Accept-Encoding');
        const acceptsGzip = request.headers['accept-encoding']?.split(',').some((coding) => {
          const [name, quality] = coding.trim().toLowerCase().split(';');
          return name.trim() === 'gzip' && (!quality || Number(quality.trim().split('=')[1]) > 0);
        });
        if (
          reply.statusCode !== 200 ||
          !acceptsGzip ||
          typeof payload !== 'string' ||
          Buffer.byteLength(payload) < 128 * 1024
        )
          return payload;
        const compressed = await gzipSnapshot(payload, { level: 1 });
        reply.header('Content-Encoding', 'gzip');
        return compressed;
      },
    },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ code: 'unavailable' });
      const scope = await authenticate(request);
      if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
      return db.transaction(
        async (tx) => presentSnapshot(await loadPool(tx, scope.poolId)),
        readOnly,
      );
    },
  );

  server.get('/api/bolao/audit', async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    const scope = await authenticate(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    const query = auditPage.safeParse(request.query);
    if (!query.success) return reply.code(400).send(fields(query.error));
    return readAudit(db, scope.poolId, query.data.page);
  });

  server.post('/api/bolao/preview', { bodyLimit: 256 * 1024 }, async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    const scope = await authenticate(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    const parsed = operationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(fields(parsed.error));
    const operation = verifyOperation(parsed.data);
    return db.transaction(async (tx): Promise<Preview> => {
      const state = await loadPool(tx, scope.poolId);
      const now = new Date();
      const date = localDay(now);
      const plan = planOperation(state, operation, now, randomUUID());
      return {
        ...financialEffects(state, plan),
        revision: exactNumber(state.revision),
        operation,
        token: token(scope, state.revision, operation, date),
        idempotencyKey: randomUUID(),
        lines: [plan.description, ...(plan.lines ?? [])],
        warning: plan.warning,
      };
    }, readOnly);
  });

  server.post('/api/bolao/confirm', { bodyLimit: 256 * 1024 }, async (request, reply) => {
    if (!db) return reply.code(503).send({ code: 'unavailable' });
    const scope = await authenticate(request);
    if (!scope) return reply.code(401).send({ code: 'unauthenticated' });
    const parsed = confirmSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(fields(parsed.error));
    const key = z.uuid().safeParse(request.headers['idempotency-key']);
    if (!key.success) return reply.code(400).send(fields(key.error));
    const operation = verifyOperation(parsed.data.operation);
    return runPoolMutation(
      db,
      scope,
      { operation: operation.type, key: key.data, payload: operation },
      resultSchema,
      async (tx, poolId) => {
        const state = await loadPool(tx, poolId);
        const now = new Date();
        const date = localDay(now);
        const expected = token(scope, state.revision, operation, date);
        if (!timingSafeEqual(Buffer.from(expected), Buffer.from(parsed.data.token))) {
          throw new RuleError('A prévia está desatualizada. Volte e gere uma nova prévia.');
        }
        const plan = planOperation(state, operation, now, randomUUID());
        const effect = financialEffects(state, plan);
        const { id, references, revision } = await persistPlan(
          tx,
          poolId,
          scope.administratorId,
          plan,
          now,
        );
        const financial = financialEvidence(operation.type, revision, effect.before, effect.after);
        return {
          result:
            plan.message === undefined
              ? { id }
              : {
                  id,
                  message: plan.message,
                  revision: exactNumber(state.revision + 1n),
                },
          audit: {
            type: operation.type,
            entity: plan.game
              ? 'game'
              : plan.movement
                ? 'movement'
                : plan.person
                  ? 'participant'
                  : 'pool',
            entityId: id,
            description: plan.description,
            details: {
              references,
              ...(financial && { financial }),
              before:
                (plan.pix === undefined ? null : pixAudit(state.pix)) ??
                plan.game?.before ??
                plan.person?.before ??
                (effect.person ? { balance: effect.person.before } : null),
              after:
                (plan.pix === undefined ? null : pixAudit(plan.pix)) ??
                plan.game?.after ??
                plan.person?.after ??
                (effect.person ? { balance: effect.person.after } : null),
              invoicesChange: exactNumber(
                BigInt(effect.after.invoices) - BigInt(effect.before.invoices),
              ),
              bankChange: exactNumber(BigInt(effect.after.bank) - BigInt(effect.before.bank)),
              contributionChange: exactNumber(
                BigInt(effect.after.contribution) - BigInt(effect.before.contribution),
              ),
            },
          },
        };
      },
    );
  });
}
