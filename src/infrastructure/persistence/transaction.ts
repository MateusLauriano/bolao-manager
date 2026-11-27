import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type SessionScope } from '../security/sessions.js';
import { type Database, type Transaction } from './postgres.js';
import { auditEvents, idempotencyKeys, memberships, pools } from './schema.js';

export class Forbidden extends Error {}
export class IdempotencyConflict extends Error {}

type Json = z.infer<ReturnType<typeof z.json>>;

function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

const requestSchema = z.strictObject({
  operation: z.string().min(1).max(100),
  key: z.string().min(1).max(128),
  payload: z.json(),
});

type Audit = Pick<
  typeof auditEvents.$inferInsert,
  'type' | 'entity' | 'entityId' | 'description'
> & { details: Json };

export async function runPoolMutation<Result extends Json>(
  db: Database,
  scope: SessionScope,
  request: z.input<typeof requestSchema>,
  resultSchema: z.ZodType<Result>,
  execute: (tx: Transaction, poolId: string) => Promise<{ result: Result; audit: Audit }>,
): Promise<Result> {
  const { poolId, administratorId } = scope;
  const { operation, key, payload } = requestSchema.parse(request);
  const requestHash = createHash('sha256').update(canonicalJson(payload)).digest('hex');

  return db.transaction(async (tx) => {
    const [pool] = await tx
      .select({ id: pools.id })
      .from(pools)
      .where(eq(pools.id, poolId))
      .for('update');
    if (!pool) throw new Forbidden();
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.poolId, poolId), eq(memberships.administratorId, administratorId)))
      .for('share');
    if (!membership) throw new Forbidden();
    const [previous] = await tx
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.poolId, poolId),
          eq(idempotencyKeys.operation, operation),
          eq(idempotencyKeys.key, key),
        ),
      );
    if (previous) {
      if (previous.requestHash !== requestHash) throw new IdempotencyConflict();
      return resultSchema.parse(previous.result);
    }

    const { result, audit } = await execute(tx, poolId);
    const validated = resultSchema.parse(result);
    await tx.insert(auditEvents).values({
      ...audit,
      details: z.json().parse(audit.details),
      poolId,
      administratorId,
      createdAt: sql`clock_timestamp()`,
    });
    await tx
      .insert(idempotencyKeys)
      .values({ poolId, operation, key, requestHash, result: z.json().parse(validated) });
    return validated;
  });
}
