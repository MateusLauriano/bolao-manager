import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { type Database, type Transaction } from '../persistence/postgres.js';
import { administrators, memberships, pools, sessions } from '../persistence/schema.js';
import { verifyPassword } from './password.js';

export const sessionSeconds = 8 * 60 * 60;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export interface SessionScope {
  administratorId: string;
  poolId: string;
}

export async function login(
  db: Database,
  username: string,
  password: string,
  previousToken?: string,
) {
  const [admin] = await db.select().from(administrators).where(eq(administrators.login, username));
  if (!(await verifyPassword(password, admin?.passwordHash)) || !admin) return;
  return db.transaction(async (tx) => {
    // The MVP provisions one membership per administrator. Pool selection is server-side.
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(eq(memberships.administratorId, admin.id))
      .orderBy(memberships.poolId)
      .limit(1)
      .for('share');
    if (!membership) return;
    const token = randomBytes(32).toString('base64url');
    await tx.insert(sessions).values({
      tokenHash: hashToken(token),
      administratorId: admin.id,
      poolId: membership.poolId,
      expiresAt: new Date(Date.now() + sessionSeconds * 1000),
    });
    if (previousToken) await revokeSession(tx, previousToken);
    return token;
  });
}

export async function readSession(db: Database, token: string) {
  const [session] = await db
    .select({
      administratorId: sessions.administratorId,
      poolId: pools.id,
      poolName: pools.name,
    })
    .from(sessions)
    .innerJoin(
      memberships,
      and(
        eq(sessions.poolId, memberships.poolId),
        eq(sessions.administratorId, memberships.administratorId),
      ),
    )
    .innerJoin(pools, eq(memberships.poolId, pools.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    );
  return session;
}

export async function revokeSession(db: Database | Transaction, token: string) {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt)));
}
