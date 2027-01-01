import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { and, eq, sql, TransactionRollbackError } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildServer } from '../../server/app.js';
import { hashPassword } from '../security/password.js';
import { openPostgres } from './postgres.js';
import {
  administrators,
  auditEvents,
  bankEntries,
  gameParticipants,
  games,
  idempotencyKeys,
  individualEntries,
  memberships,
  operations,
  participantEmailIndex,
  participants,
  pools,
  sessions,
} from './schema.js';
import { Forbidden, IdempotencyConflict, runPoolMutation } from './transaction.js';

const origin = 'https://bolao.example.test';
const password = 'senha exclusivamente fictícia';
const resultSchema = z.object({ balance: z.string() });

describe('M1 with PostgreSQL', () => {
  const databaseName = `bolao_test_${randomUUID().replaceAll('-', '')}`;
  let maintenance: ReturnType<typeof openPostgres> | undefined;
  let connection: ReturnType<typeof openPostgres> | undefined;
  let created = false;
  let db: ReturnType<typeof openPostgres>['db'];
  let poolA: string;
  let poolB: string;
  let adminA: string;
  let adminB: string;
  let participantA: string;
  let participantB: string;

  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://localhost:5432/postgres');
    if (
      !process.env.TEST_DATABASE_URL ||
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/postgres' ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'Configure TEST_DATABASE_URL para a base postgres de uma instância local descartável.',
      );
    }
    maintenance = openPostgres(url.toString());
    await maintenance.pool.query(`CREATE DATABASE "${databaseName}"`);
    created = true;
    url.pathname = `/${databaseName}`;
    connection = openPostgres(url.toString());
    db = connection.db;
    await migrate(db, { migrationsFolder: './drizzle' });
    await migrate(db, { migrationsFolder: './drizzle' });
    const passwordHash = await hashPassword(password);
    const [a, b] = await db
      .insert(administrators)
      .values([
        { login: 'ficticio-a', passwordHash },
        { login: 'ficticio-b', passwordHash },
      ])
      .returning();
    adminA = a.id;
    adminB = b.id;
    const [first, second] = await db
      .insert(pools)
      .values([{ name: 'Fictício A' }, { name: 'Fictício B' }])
      .returning();
    poolA = first.id;
    poolB = second.id;
    await db.insert(memberships).values([
      { poolId: poolA, administratorId: adminA },
      { poolId: poolB, administratorId: adminB },
    ]);
    const [one, two] = await db
      .insert(participants)
      .values([
        { poolId: poolA, name: 'Pessoa Fictícia' },
        { poolId: poolB, name: 'Pessoa Fictícia' },
      ])
      .returning();
    participantA = one.id;
    participantB = two.id;
  }, 20_000);

  afterAll(async () => {
    try {
      await connection?.pool.end();
      if (created) await maintenance?.pool.query(`DROP DATABASE "${databaseName}"`);
    } finally {
      await maintenance?.pool.end();
    }
  });

  it('impede e-mails equivalentes no mesmo bolão em inserções concorrentes diretas', async () => {
    const addresses = [' \tINATIVO@Example.TEST\u00a0', 'inativo@example.test'];
    const results = await Promise.allSettled(
      addresses.map((email, index) =>
        db.insert(participants).values({
          poolId: poolA,
          name: `Concorrente fictício ${index}`,
          email,
          status: 'inactive',
        }),
      ),
    );
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(results).toContainEqual(
      expect.objectContaining({
        status: 'rejected',
        reason: expect.objectContaining({
          cause: expect.objectContaining({ code: '23505', constraint: participantEmailIndex }),
        }),
      }),
    );
    await db.insert(participants).values({
      poolId: poolB,
      name: 'Outro bolão fictício',
      email: addresses[1],
    });
  });

  it('interrompe a migração diante de conflito legado e mantém os e-mails originais', async () => {
    const migration = await readFile('drizzle/0005_participant_email_unique.sql', 'utf8');
    const emails = ['  DUPLICADO@Example.TEST  ', 'duplicado@example.test'];
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql.raw(`DROP INDEX "${participantEmailIndex}"`));
        const rows = await tx
          .insert(participants)
          .values(
            emails.map((email, index) => ({
              poolId: poolA,
              name: `Legado fictício ${index}`,
              email,
            })),
          )
          .returning();
        await expect(
          tx.transaction(async (savepoint) => savepoint.execute(sql.raw(migration))),
        ).rejects.toMatchObject({ cause: { code: '23505' } });
        for (const row of rows) {
          const [original] = await tx
            .select()
            .from(participants)
            .where(eq(participants.id, row.id));
          expect(original.email).toBe(row.email);
        }
        await tx.update(participants).set({ email: null }).where(eq(participants.id, rows[1].id));
        await tx.execute(sql.raw(migration));
        const [preserved] = await tx
          .select()
          .from(participants)
          .where(eq(participants.id, rows[0].id));
        expect(preserved.email).toBe(emails[0]);
        tx.rollback();
      }),
    ).rejects.toBeInstanceOf(TransactionRollbackError);
  });

  it('authenticates, hashes session tokens, fixes tenant scope and revokes or expires access', async () => {
    const server = buildServer({ db, origin, secure: true });
    try {
      const signIn = (login: string, secret: string, source = origin) =>
        server.inject({
          method: 'POST',
          url: '/api/auth/login',
          headers: { origin: source },
          payload: { login, password: secret },
        });
      const session = (cookie?: string) =>
        server.inject({
          method: 'GET',
          url: `/api/auth/session?poolId=${poolB}`,
          headers: cookie ? { cookie } : {},
        });
      expect((await session()).statusCode).toBe(401);
      expect(
        (await signIn('ficticio-a', password, 'https://invalid.example.test')).statusCode,
      ).toBe(403);
      const wrong = await signIn('ficticio-a', 'errada');
      const unknown = await signIn('inexistente', password);
      expect(wrong.statusCode).toBe(401);
      expect(unknown.json()).toEqual(wrong.json());
      const success = await signIn(' FICTICIO-A ', password);
      expect(success.statusCode).toBe(204);
      const setCookie = String(success.headers['set-cookie']);
      expect(setCookie).toMatch(/^__Host-bolao_session=/);
      expect(setCookie).toContain('HttpOnly; SameSite=Strict; Max-Age=28800; Secure');
      const cookie = setCookie.split(';')[0];
      const hash = createHash('sha256').update(cookie.split('=')[1]).digest('hex');
      expect(
        (await db.select().from(sessions).where(eq(sessions.tokenHash, hash)))[0].administratorId,
      ).toBe(adminA);
      expect((await session(cookie)).json()).toEqual({ pool: { id: poolA, name: 'Fictício A' } });

      const logout = () =>
        server.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie, origin } });
      expect(
        (await server.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } }))
          .statusCode,
      ).toBe(403);
      expect((await logout()).headers['set-cookie']).toContain('Max-Age=0');
      expect((await session(cookie)).statusCode).toBe(401);

      const other = await signIn('ficticio-b', password);
      const otherCookie = String(other.headers['set-cookie']).split(';')[0];
      expect((await session(otherCookie)).json()).toEqual({
        pool: { id: poolB, name: 'Fictício B' },
      });
      await db
        .update(sessions)
        .set({ expiresAt: new Date(0) })
        .where(eq(sessions.administratorId, adminB));
      expect((await session(otherCookie)).statusCode).toBe(401);
      const fresh = await signIn('ficticio-b', password);
      const freshCookie = String(fresh.headers['set-cookie']).split(';')[0];
      await db
        .delete(memberships)
        .where(and(eq(memberships.poolId, poolB), eq(memberships.administratorId, adminB)));
      try {
        expect((await session(freshCookie)).statusCode).toBe(401);
      } finally {
        await db.insert(memberships).values({ poolId: poolB, administratorId: adminB });
      }
      expect((await signIn('ficticio-a', password)).statusCode).toBe(429);
    } finally {
      await server.close();
    }
  }, 10_000);

  it('FUN16 mantém jogos anteriores com previsão zero', async () => {
    const migration = await readFile('drizzle/0007_game_forecast.sql', 'utf8');
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql`ALTER TABLE games DROP COLUMN forecast_cents`);
        const id = randomUUID();
        await tx.execute(
          sql`INSERT INTO games (id,pool_id,description,draw_on,contribution_cents,prize_cents) VALUES (${id},${poolA},'Anterior','2026-01-01',100,1000)`,
        );
        await tx.execute(sql.raw(migration));
        const [row] = await tx.select().from(games).where(eq(games.id, id));
        expect(row).toMatchObject({
          forecastCents: 0n,
          contributionCents: 100n,
          prizeCents: 1000n,
          description: 'Anterior',
        });
        tx.rollback();
      }),
    ).rejects.toBeInstanceOf(TransactionRollbackError);
  });

  it('enforces normalized names and prevents cross-pool references', async () => {
    await expect(
      db.insert(participants).values({ poolId: poolA, name: '  PESSOA   FICTÍCIA ' }),
    ).rejects.toMatchObject({
      cause: { code: '23505' },
    });
    const [game] = await db
      .insert(games)
      .values({
        poolId: poolA,
        description: 'Jogo fictício',
        drawOn: '2099-01-01',
        contributionCents: 100n,
        prizeCents: 1000n,
      })
      .returning();
    await expect(
      db.insert(gameParticipants).values({
        poolId: poolA,
        gameId: game.id,
        participantId: participantB,
      }),
    ).rejects.toMatchObject({ cause: { code: '23503' } });
    await db
      .insert(gameParticipants)
      .values({ poolId: poolA, gameId: game.id, participantId: participantA });
    await expect(
      runPoolMutation(
        db,
        { poolId: poolB, administratorId: adminA },
        { operation: 'test', key: 'unauthorized', payload: null },
        resultSchema,
        async () => {
          throw new Error('unexpected execution');
        },
      ),
    ).rejects.toBeInstanceOf(Forbidden);
  });

  function record(
    key: string,
    amount: string,
    options: { fail?: boolean; poolId?: string; reverseKeys?: boolean } = {},
  ) {
    const poolId = options.poolId ?? poolA;
    const participantId = poolId === poolA ? participantA : participantB;
    const administratorId = poolId === poolA ? adminA : adminB;
    const payload = options.reverseKeys ? { amount, participantId } : { participantId, amount };
    return runPoolMutation(
      db,
      { poolId, administratorId },
      { operation: 'test_entry', key, payload },
      resultSchema,
      async (tx, tenant) => {
        const [{ balance }] = await tx
          .select({
            balance: sql<string>`coalesce(sum(${individualEntries.amountCents}), 0)::text`,
          })
          .from(individualEntries)
          .where(eq(individualEntries.poolId, tenant));
        const [operation] = await tx
          .insert(operations)
          .values({
            poolId: tenant,
            administratorId,
            type: 'receipt',
            description: key,
            effectiveOn: '2000-01-01',
          })
          .returning();
        await tx.insert(individualEntries).values({
          poolId: tenant,
          operationId: operation.id,
          participantId,
          amountCents: BigInt(amount),
        });
        await tx.insert(bankEntries).values({
          poolId: tenant,
          operationId: operation.id,
          amountCents: options.fail ? 0n : BigInt(amount),
        });
        return {
          result: { balance: (BigInt(balance) + BigInt(amount)).toString() },
          audit: {
            type: 'fixture',
            entity: 'operation',
            entityId: operation.id,
            description: key,
            details: payload,
          },
        };
      },
    );
  }

  it('rolls back on the second entry failure and supports safe retries', async () => {
    await expect(record('rollback', '1', { fail: true })).rejects.toMatchObject({
      cause: { code: '23514' },
    });
    expect(
      await db.select().from(operations).where(eq(operations.description, 'rollback')),
    ).toEqual([]);
    expect(
      await db.select().from(auditEvents).where(eq(auditEvents.description, 'rollback')),
    ).toEqual([]);
    expect(
      await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, 'rollback')),
    ).toEqual([]);
    expect(await record('rollback', '1')).toEqual({ balance: '1' });
  });

  it('serializes concurrent writes, replays identical requests and isolates keys by pool', async () => {
    const same = await Promise.all([
      record('same', '9007199254740993'),
      record('same', '9007199254740993', { reverseKeys: true }),
    ]);
    expect(same).toEqual([{ balance: '9007199254740994' }, { balance: '9007199254740994' }]);
    expect(
      await db.select().from(operations).where(eq(operations.description, 'same')),
    ).toHaveLength(1);
    expect(
      await db.select().from(auditEvents).where(eq(auditEvents.description, 'same')),
    ).toHaveLength(1);
    await expect(record('same', '2')).rejects.toBeInstanceOf(IdempotencyConflict);
    expect(await record('same', '2', { poolId: poolB })).toEqual({ balance: '2' });

    const distinct = await Promise.all([record('parallel-a', '1'), record('parallel-b', '1')]);
    expect(distinct.map(({ balance }) => balance).sort()).toEqual([
      '9007199254740995',
      '9007199254740996',
    ]);
  });

  it('DN-05 limita a data efetiva pelo dia de Brasília do instante gravado', async () => {
    const recordAt = (instant: string, effectiveOn: string) =>
      db
        .insert(operations)
        .values({
          poolId: poolA,
          administratorId: adminA,
          type: 'receipt',
          description: 'Fronteira fictícia',
          effectiveOn,
          createdAt: new Date(instant),
        })
        .returning({ day: operations.effectiveOn });
    const before = '2026-12-16T02:59:59.999Z';
    expect(await recordAt(before, '2026-12-15')).toEqual([{ day: '2026-12-15' }]);
    await expect(recordAt(before, '2026-12-16')).rejects.toMatchObject({
      cause: { code: '23514' },
    });
    expect(await recordAt('2026-12-16T03:00:00Z', '2026-12-16')).toEqual([{ day: '2026-12-16' }]);
  });

  it('rejects changes to committed history, invalid money and invalid dates', async () => {
    await expect(db.update(auditEvents).set({ description: 'changed' })).rejects.toMatchObject({
      cause: { code: '23514' },
    });
    await expect(db.delete(individualEntries)).rejects.toMatchObject({ cause: { code: '23514' } });
    await expect(record('overflow', '9223372036854775808')).rejects.toMatchObject({
      cause: { code: '22003' },
    });
    for (const effectiveOn of ['2099-01-01', '2000-02-30']) {
      await expect(
        db.insert(operations).values({
          poolId: poolA,
          administratorId: adminA,
          type: 'receipt',
          description: 'Inválida',
          effectiveOn,
        }),
      ).rejects.toMatchObject({
        cause: { code: effectiveOn.startsWith('2099') ? '23514' : '22008' },
      });
    }
  });
});
