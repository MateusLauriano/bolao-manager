import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { count, sql } from 'drizzle-orm';
import { participantAuthentication } from '../src/infrastructure/security/participant-access.js';
import {
  participantCodes,
  participantRateLimits,
  participantSessions,
} from '../src/infrastructure/persistence/schema.js';
import { buildServer } from '../src/server/app.js';
import { password, provisionTestPool } from './fixtures.js';
import { previewEmail, seedParticipantArea } from './participant-area.js';
import { simulatedMailer } from './participant-mail.js';
import { isolatedPostgres } from './postgres.js';

const database = await isolatedPostgres();
const { db, pool } = database;
const origin = 'http://localhost:5173';
const mail = simulatedMailer();
const poolId = await provisionTestPool(db, 'benchmark-ficticio');
const fixture = await seedParticipantArea(db, poolId);
const config = { poolId, secret: randomBytes(32), mailer: mail.mailer };
const server = buildServer({ db, origin, secure: false, participantAuth: config });

async function post(url: string, payload: object) {
  return server.inject({ method: 'POST', url, headers: { origin }, payload });
}
const cookie = (response: Awaited<ReturnType<typeof post>>) =>
  String(response.headers['set-cookie']).split(';')[0];
async function measure(url: string, auth: string) {
  const began = performance.now();
  const response = await server.inject({ url, headers: { cookie: auth } });
  assert.equal(response.statusCode, 200);
  return performance.now() - began;
}

try {
  await db.execute(sql`
    insert into participants (pool_id, name, email)
    select ${poolId}, 'Participante fictício ' || i, 'benchmark-' || i || '@example.test'
    from generate_series(1, 37) i
  `);
  await db.execute(sql`
    with fixture as materialized (
      select p.id as participant_id, m.administrator_id, gen_random_uuid() as operation_id
      from participants p join memberships m using (pool_id)
      cross join generate_series(1, 24)
      where p.pool_id = ${poolId}
    ), written as (
      insert into financial_operations (id, pool_id, administrator_id, type, effective_on, description)
      select operation_id, ${poolId}, administrator_id, 'positive_adjustment', '2025-01-10', 'Lançamento fictício'
      from fixture returning id
    )
    insert into individual_entries (pool_id, operation_id, participant_id, amount_cents)
    select ${poolId}, written.id, participant_id, 1 from written join fixture on operation_id = written.id
  `);
  await db.execute(sql`
    with created as (
      insert into games (pool_id, description, draw_on, prize_cents, contribution_cents)
      select ${poolId}, 'Sorteio fictício ' || i, '2025-01-01'::date + i, 800000, 450
      from generate_series(1, 24) i returning id
    )
    insert into game_participants (pool_id, game_id, participant_id)
    select ${poolId}, created.id, participants.id from created cross join participants where pool_id = ${poolId}
  `);
  const admin = await post('/api/auth/login', { login: 'benchmark-ficticio', password });
  assert.equal(admin.statusCode, 204);
  await post('/api/participant/request-code', { email: previewEmail });
  const participant = await post('/api/participant/verify-code', {
    email: previewEmail,
    code: mail.code(previewEmail),
  });
  assert.equal(participant.statusCode, 204);
  const rssBefore = process.memoryUsage().rss;
  const output: Record<string, number> = {};
  for (const url of ['/home', '/statement?page=2', '/games?view=history&page=2']) {
    const samples = [];
    for (let i = 0; i < 20; i++)
      samples.push(await measure('/api/participant' + url, cookie(participant)));
    samples.sort((a, b) => a - b);
    output[url] = Math.round(samples[18] * 10) / 10;
  }
  const beforeBurst = mail.outbox.length;
  const burst = Array.from({ length: 8 }, (_, i) =>
    post('/api/participant/request-code', { email: `benchmark-${i + 1}@example.test` }),
  );
  const [adminDuringBurst, ...responses] = await Promise.all([
    measure('/api/bolao', cookie(admin)),
    ...burst,
  ]);
  assert(responses.every((response) => response.statusCode === 202));
  const expired = new Date(0);
  await db.insert(participantCodes).values({
    poolId,
    participantId: fixture.other.id,
    digest: '0'.repeat(64),
    expiresAt: expired,
  });
  await db.insert(participantSessions).values({
    poolId,
    participantId: fixture.other.id,
    tokenHash: '0'.repeat(64),
    expiresAt: expired,
  });
  await db
    .insert(participantRateLimits)
    .values({ key: '0'.repeat(64), expiresAt: expired, count: 1 });
  await participantAuthentication(db, config).cleanup();
  for (const [table, date] of [
    [participantCodes, participantCodes.expiresAt],
    [participantSessions, participantSessions.expiresAt],
    [participantRateLimits, participantRateLimits.expiresAt],
  ] as const) {
    const [{ total }] = await db
      .select({ total: count() })
      .from(table)
      .where(sql`${date} < now()`);
    assert.equal(total, 0);
  }
  await measure('/api/participant/home', cookie(participant));
  console.log(
    JSON.stringify({
      participants: 40,
      privateP95ms: output,
      adminDuringBurstMs: Math.round(adminDuringBurst),
      simulatedEmailsInBurst: mail.outbox.length - beforeBurst,
      openConnections: pool.totalCount,
      rssDeltaMiB: Math.round((process.memoryUsage().rss - rssBefore) / 1024 ** 2),
      cleanupPassed: true,
    }),
  );
} finally {
  await server.close();
  await database.close();
}
