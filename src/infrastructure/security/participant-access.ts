import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../persistence/postgres.js';
import {
  participantAccessHistory,
  participantCodes,
  participantEmailKey,
  participantRateLimits,
  participants,
  participantSessions,
} from '../persistence/schema.js';
import type { Mailer } from '../mail/mailer.js';

const minute = 60_000;
export const participantSessionSeconds = 30 * 24 * 60 * 60;
const codeLifetime = 5 * minute;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export type ParticipantScope = { poolId: string; participantId: string };

export const defaultAccessLimits = {
  sendEmail: 4,
  sendIp: 20,
  sendGlobal: 120,
  sendDaily: 200,
  verifyEmail: 5,
  verifyIp: 60,
  verifyGlobal: 360,
};

export type ParticipantAuth = {
  poolId: string;
  secret: Buffer;
  mailer: Mailer;
  limits?: typeof defaultAccessLimits;
  clientIp?: (peer: string, forwarded: string | string[] | undefined) => string;
};

const matchesScope = (
  table: typeof participantSessions | typeof participantCodes | typeof participantAccessHistory,
  scope: ParticipantScope,
) => and(eq(table.poolId, scope.poolId), eq(table.participantId, scope.participantId));

const activeParticipant = and(
  eq(participants.status, 'active'),
  isNotNull(participantEmailKey(participants.email)),
);
const validSession = (now: Date) =>
  and(isNull(participantSessions.revokedAt), gt(participantSessions.expiresAt, now));

export async function revokeParticipantAccess(tx: Transaction, scope: ParticipantScope, now: Date) {
  await tx.delete(participantCodes).where(matchesScope(participantCodes, scope));
  await tx
    .update(participantSessions)
    .set({ revokedAt: now })
    .where(and(matchesScope(participantSessions, scope), validSession(now)));
}

export async function readParticipantAccess(db: Database, scope: ParticipantScope) {
  const [row] = await db
    .select({
      lastAccessAt: participantAccessHistory.lastAccessAt,
      sessions: sql<number>`count(${participantSessions.tokenHash})::int`,
    })
    .from(participants)
    .leftJoin(participantAccessHistory, matchesScope(participantAccessHistory, scope))
    .leftJoin(
      participantSessions,
      and(matchesScope(participantSessions, scope), activeParticipant, validSession(new Date())),
    )
    .where(and(eq(participants.poolId, scope.poolId), eq(participants.id, scope.participantId)))
    .groupBy(participantAccessHistory.lastAccessAt);
  return row
    ? { lastAccessAt: row.lastAccessAt?.toISOString() ?? null, sessions: row.sessions }
    : undefined;
}

export const participantContext = (token: string) =>
  hash('participant-context:' + token).slice(0, 32);

export async function readParticipantSession(
  db: Database | Transaction,
  poolId: string,
  token: string,
) {
  const [row] = await db
    .select({
      poolId: participants.poolId,
      participantId: participants.id,
      name: participants.name,
      email: participants.email,
    })
    .from(participantSessions)
    .innerJoin(
      participants,
      and(
        eq(participants.poolId, participantSessions.poolId),
        eq(participants.id, participantSessions.participantId),
      ),
    )
    .where(
      and(
        eq(participantSessions.poolId, poolId),
        eq(participantSessions.tokenHash, hash(token)),
        validSession(new Date()),
        activeParticipant,
      ),
    );
  return row;
}

export async function logoutParticipant(db: Database, poolId: string, token: string) {
  await db
    .update(participantSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(participantSessions.poolId, poolId),
        eq(participantSessions.tokenHash, hash(token)),
        isNull(participantSessions.revokedAt),
      ),
    );
}

export function participantAuthentication(db: Database, config: ParticipantAuth) {
  const limits = config.limits ?? defaultAccessLimits;
  const hmac = (...input: (number | string)[]) =>
    createHmac('sha256', config.secret).update(JSON.stringify(input)).digest('hex');
  const digest = (scope: ParticipantScope, expiry: Date, digits: string) =>
    hmac('code', scope.poolId, scope.participantId, expiry.getTime(), digits);
  const lockParticipant = async (tx: Transaction, email: string) => {
    const [row] = await tx
      .select({ id: participants.id })
      .from(participants)
      .where(
        and(
          eq(participants.poolId, config.poolId),
          eq(participantEmailKey(participants.email), email),
          activeParticipant,
        ),
      )
      .for('update');
    return row && { poolId: config.poolId, participantId: row.id };
  };

  async function spend(tx: Transaction, key: string, limit: number, window: number, now: Date) {
    const until = new Date(now.getTime() + window);
    const [row] = await tx
      .insert(participantRateLimits)
      .values({ key, count: 1, expiresAt: until })
      .onConflictDoUpdate({
        target: participantRateLimits.key,
        set: {
          count: sql`case when ${participantRateLimits.expiresAt} <= ${now} then 1 else ${participantRateLimits.count} + 1 end`,
          expiresAt: sql`case when ${participantRateLimits.expiresAt} <= ${now} then ${until} else ${participantRateLimits.expiresAt} end`,
        },
        setWhere: sql`${participantRateLimits.expiresAt} <= ${now} or ${participantRateLimits.count} < ${limit}`,
      })
      .returning({ key: participantRateLimits.key });
    return Boolean(row);
  }

  async function allowed(
    tx: Transaction,
    action: 'send' | 'verify',
    email: string,
    ip: string,
    now: Date,
  ) {
    if (
      !(await spend(
        tx,
        hmac('rate', action, 'global'),
        limits[`${action}Global`],
        60 * minute,
        now,
      ))
    )
      return false;
    if (!(await spend(tx, hmac('rate', action, 'ip', ip), limits[`${action}Ip`], 60 * minute, now)))
      return false;
    if (action === 'send' && !(await spend(tx, hmac('rate', 'cooldown', email), 1, minute, now)))
      return false;
    if (
      !(await spend(
        tx,
        hmac('rate', action, 'email', email),
        limits[`${action}Email`],
        60 * minute,
        now,
      ))
    )
      return false;
    return (
      action === 'verify' ||
      spend(tx, hmac('rate', 'send', 'daily'), limits.sendDaily, 24 * 60 * minute, now)
    );
  }

  return {
    issue(email: string, ip: string) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL lock_timeout = '100ms'`);
        const now = new Date();
        if (!(await allowed(tx, 'send', email, ip, now)) || !email) return;
        const scope = await lockParticipant(tx, email);
        if (!scope) return;
        const [previous] = await tx
          .select()
          .from(participantCodes)
          .where(matchesScope(participantCodes, scope));
        let code: string;
        do {
          code = randomInt(1_000_000).toString().padStart(6, '0');
        } while (previous && digest(scope, previous.expiresAt, code) === previous.digest);
        const expiresAt = new Date(Date.now() + codeLifetime);
        const values = { digest: digest(scope, expiresAt, code), expiresAt, attempts: 0 };
        await tx
          .insert(participantCodes)
          .values({ ...scope, ...values })
          .onConflictDoUpdate({
            target: [participantCodes.poolId, participantCodes.participantId],
            set: values,
          });
        return code;
      });
    },
    verify(email: string, digits: string, ip: string, previousToken?: string) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL lock_timeout = '100ms'`);
        const now = new Date();
        if (!(await allowed(tx, 'verify', email, ip, now)) || !email) return;
        const scope = await lockParticipant(tx, email);
        if (!scope) return;
        const [code] = await tx
          .select()
          .from(participantCodes)
          .where(matchesScope(participantCodes, scope));
        if (!code || code.expiresAt.getTime() <= Date.now() || code.attempts >= 5) return;
        const expected = digest(scope, code.expiresAt, digits);
        if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(code.digest, 'hex'))) {
          await tx
            .update(participantCodes)
            .set({ attempts: code.attempts + 1 })
            .where(matchesScope(participantCodes, scope));
          return;
        }
        const accessedAt = new Date();
        const token = randomBytes(32).toString('base64url');
        await tx.delete(participantCodes).where(matchesScope(participantCodes, scope));
        await tx.insert(participantSessions).values({
          ...scope,
          tokenHash: hash(token),
          createdAt: accessedAt,
          expiresAt: new Date(accessedAt.getTime() + participantSessionSeconds * 1000),
        });
        if (previousToken)
          await tx
            .update(participantSessions)
            .set({ revokedAt: accessedAt })
            .where(
              and(
                matchesScope(participantSessions, scope),
                eq(participantSessions.tokenHash, hash(previousToken)),
                isNull(participantSessions.revokedAt),
              ),
            );
        await tx
          .insert(participantAccessHistory)
          .values({ ...scope, lastAccessAt: accessedAt })
          .onConflictDoUpdate({
            target: [participantAccessHistory.poolId, participantAccessHistory.participantId],
            set: { lastAccessAt: accessedAt },
          });
        return token;
      });
    },
    async cleanup() {
      const now = new Date();
      await db.delete(participantRateLimits).where(lte(participantRateLimits.expiresAt, now));
      // Keep the latest code per participant until replacement so its value cannot be reissued immediately.
      const retention = new Date(now.getTime() - 7 * 24 * 60 * minute);
      await db.delete(participantCodes).where(lte(participantCodes.expiresAt, retention));
      await db.delete(participantSessions).where(lte(participantSessions.expiresAt, retention));
    },
  };
}
