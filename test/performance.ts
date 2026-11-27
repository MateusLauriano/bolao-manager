import { sql } from 'drizzle-orm';
import { buildServer } from '../src/server/app.js';
import { localDay } from '../src/domain/bolao.js';
import type { Operation, Preview } from '../src/contracts/bolao.js';
import { password, provisionTestPool } from './fixtures.js';
import { isolatedPostgres } from './postgres.js';

const volumes = [1_000, 10_000, 50_000];
const date = localDay(new Date());
const report = [];

for (const volume of volumes) {
  const { db, close } = await isolatedPostgres();
  const server = buildServer({ db, origin: 'http://localhost:5173', secure: false });
  try {
    const poolId = await provisionTestPool(db, 'ficticio-medicao');
    const [admin] = (
      await db.execute<{ administrator_id: string }>(
        sql`select administrator_id from memberships where pool_id = ${poolId}`,
      )
    ).rows;
    await db.execute(sql`
      insert into participants (pool_id, name)
      select ${poolId}, 'Participante fictício ' || i from generate_series(1, 50) as i
    `);
    await db.execute(sql`
      with people as (
        select id, row_number() over (order by id) as position
        from participants where pool_id = ${poolId}
      ), entries as materialized (
        select gen_random_uuid() as id, i from generate_series(1, ${volume}::integer) as i
      ), movements as (
        insert into financial_operations (id, pool_id, administrator_id, type, description, effective_on)
        select id, ${poolId}, ${admin.administrator_id}, 'positive_adjustment', 'Ajuste fictício de desempenho', ${date}
        from entries returning id
      )
      insert into individual_entries (pool_id, operation_id, participant_id, amount_cents)
      select ${poolId}, entries.id, people.id, 1 from entries
      join movements using (id) join people on position = (entries.i - 1) % 50 + 1
    `);
    const person = (
      await db.execute<{ id: string }>(
        sql`select id from participants where pool_id = ${poolId} limit 1`,
      )
    ).rows[0];
    const address = await server.listen({ host: '127.0.0.1', port: 0 });
    const origin = 'http://localhost:5173';
    const auth = await fetch(address + '/api/auth/login', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'ficticio-medicao', password }),
    });
    if (!auth.ok) throw new Error('Falha na autenticação das medições.');
    const cookie = auth.headers.get('set-cookie')!.split(';')[0];
    const timings = new Map<string, number[]>();
    let snapshotBytes = 0;
    let wireBytes = 0;
    async function request<T>(
      label: string,
      suffix: string,
      sample: boolean,
      body?: object,
      key?: string,
    ) {
      const began = performance.now();
      const response = await fetch(address + '/api/bolao' + suffix, {
        method: body ? 'POST' : 'GET',
        headers: {
          cookie,
          'Accept-Encoding': process.env.BOLAO_BENCH_ENCODING ?? 'gzip',
          origin,
          ...(body && { 'Content-Type': 'application/json' }),
          ...(key && { 'Idempotency-Key': key }),
        },
        body: body && JSON.stringify(body),
      });
      const payload = await response.text();
      if (!response.ok) throw new Error(`Falha em ${label}: ${response.status}.`);
      const data = JSON.parse(payload) as T;
      if (sample) {
        if (!timings.has(label)) timings.set(label, []);
        timings.get(label)!.push(performance.now() - began);
      }
      if (suffix === '') {
        snapshotBytes = Buffer.byteLength(payload);
        wireBytes = Number(response.headers.get('content-length')) || snapshotBytes;
      }
      return data;
    }

    async function mutation(label: string, operation: Operation, sample: boolean) {
      const preview = await request<Preview>(label + ' prévia', '/preview', sample, operation);
      await request(
        label + ' confirmação',
        '/confirm',
        sample,
        { operation: preview.operation, token: preview.token },
        preview.idempotencyKey,
      );
    }

    const receipt = {
      type: 'individual',
      kind: 'Recebimento',
      id: person.id,
      amount: 100,
      date,
      description: 'Recebimento fictício',
    } as const;
    for (let i = 0; i < 23; i++) {
      await request('Consulta principal', '', i >= 3);
      await mutation('Recebimento', receipt, i >= 3);
      await mutation('WhatsApp', { type: 'message' }, i >= 3);
    }
    for (let i = 0; i < 5; i++) {
      await mutation(
        'Crédito coletivo',
        { type: 'collective', amount: 100, date, description: 'Crédito fictício' },
        true,
      );
      await mutation(
        'Cadastro de jogo',
        {
          type: 'createGame',
          amount: 100,
          prize: 10000,
          draw: date,
          description: 'Jogo fictício',
        },
        true,
      );
    }
    const percentile = (samples: number[], fraction: number) =>
      Math.round(samples.slice().sort((a, b) => a - b)[Math.ceil(samples.length * fraction) - 1]);
    report.push({
      volume,
      snapshotBytes,
      wireBytes,
      operations: Object.fromEntries(
        [...timings].map(([label, samples]) => [
          label,
          { n: samples.length, p50: percentile(samples, 0.5), p95: percentile(samples, 0.95) },
        ]),
      ),
    });
  } finally {
    await server.close();
    await close();
  }
}
console.log(JSON.stringify(report, null, 2));
