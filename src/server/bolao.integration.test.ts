import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { password, provisionTestPool } from '../../test/fixtures.js';
import { isolatedPostgres } from '../../test/postgres.js';
import type { AuditPage, Operation, Preview, Snapshot } from '../contracts/bolao.js';
import { buildServer } from './app.js';

const origin = 'http://localhost:5173';
const date = '2026-01-01';
const payment = { date, description: 'Lançamento fictício' };
const asTotals = (state: Snapshot) => {
  const bank = state.entries
    .filter((entry) => !entry.personId)
    .reduce((total, e) => total + e.value, 0);
  const contribution = state.entries
    .filter((entry) => entry.personId)
    .reduce((total, e) => total + e.value, 0);
  return [bank, contribution, bank - contribution];
};

describe('M2 no PostgreSQL', () => {
  let db: Awaited<ReturnType<typeof isolatedPostgres>>;
  let app: ReturnType<typeof buildServer>;
  beforeAll(async () => {
    db = await isolatedPostgres();
    app = buildServer({ db: db.db, origin, secure: false });
  }, 20_000);
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  async function tenant(login: string) {
    const poolId = await provisionTestPool(db.db, login);
    const authenticated = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin },
      remoteAddress: `test-${login}`,
      payload: { login, password },
    });
    expect(authenticated.statusCode).toBe(204);
    const cookie = String(authenticated.headers['set-cookie']).split(';')[0];
    const post = (url: string, payload: object, key?: string) =>
      app.inject({
        method: 'POST',
        url: '/api/bolao/' + url,
        headers: { origin, cookie, ...(key && { 'idempotency-key': key }) },
        payload,
      });
    const preview = async (operation: Operation) => {
      const result = await post('preview', operation);
      expect(result.statusCode, result.body).toBe(200);
      return result.json<Preview>();
    };
    const confirm = (preview: Preview, key = randomUUID()) =>
      post('confirm', { operation: preview.operation, token: preview.token }, key);
    const execute = async (operation: Operation) => {
      const result = await confirm(await preview(operation));
      expect(result.statusCode, result.body).toBe(200);
      return result.json<{ id: string }>().id;
    };
    const get = (url: string) => app.inject({ method: 'GET', url, headers: { cookie } });
    const read = async () => (await get('/api/bolao')).json<Snapshot>();
    return { poolId, post, preview, confirm, execute, get, read };
  }

  it('aplica a matriz de saldos, datas, limites, estornos e autorização de participantes', async () => {
    const a = await tenant('matriz');
    const b = await tenant('isolado');
    const id = await a.execute({ type: 'createPerson', name: '  Pessoa   Fictícia  ' });
    expect(
      (await a.post('preview', { type: 'createPerson', name: 'PESSOA FICTÍCIA' })).statusCode,
    ).toBe(409);
    expect(
      (await b.post('preview', { type: 'editPerson', id, name: 'Outro nome' })).statusCode,
    ).toBe(404);
    expect((await a.read()).people[0].name).toBe('Pessoa Fictícia');
    await a.execute({ type: 'editPerson', id, name: 'Outro nome', email: 'ficticio@example.test' });
    expect((await b.read()).people).toEqual([]);
    expect((await app.inject('/api/bolao')).statusCode).toBe(401);
    const row = (kind: Extract<Operation, { type: 'individual' }>['kind'], amount: number) =>
      ({ type: 'individual', ...payment, id, kind, amount }) as const;
    await a.execute(row('Ajuste negativo', 1000));
    expect(asTotals(await a.read())).toEqual([0, -1000, 1000]);
    expect((await a.post('preview', { type: 'setActive', id, active: false })).statusCode).toBe(
      409,
    );
    await a.execute(row('Recebimento', 5000));
    expect(asTotals(await a.read())).toEqual([5000, 4000, 1000]);
    expect((await a.preview(row('Devolução', 5000))).warning).toContain('negativo');
    await a.execute(row('Devolução', 5000));
    expect(asTotals(await a.read())).toEqual([0, -1000, 1000]);
    await a.execute(row('Ajuste positivo', 1001));
    expect((await a.post('preview', { type: 'setActive', id, active: false })).statusCode).toBe(
      409,
    );
    await a.execute(row('Ajuste negativo', 1));
    await a.execute({ type: 'setActive', id, active: false });
    expect((await a.post('preview', row('Recebimento', 1))).statusCode).toBe(409);
    await a.execute({ type: 'setActive', id, active: true });
    await a.execute(row('Recebimento', 10000));
    const receipt = (await a.read()).entries.find(
      (entry) => entry.value === 10000 && entry.personId,
    )!;
    const reverse = { type: 'reverse', ...payment, id: receipt.id, amount: 2000 } as const;
    await a.execute(reverse);
    expect((await a.post('preview', { ...reverse, amount: 8100 })).statusCode).toBe(409);
    expect(asTotals(await a.read())).toEqual([8000, 8000, 0]);
    await a.execute({ type: 'bank', kind: 'Entrada bancária', amount: 10000, ...payment });
    await a.execute({ type: 'bank', kind: 'Saída bancária', amount: 3000, ...payment });
    const debit = (await a.read()).entries.find((entry) => entry.kind === 'Saída bancária')!;
    await a.execute({ ...reverse, id: debit.id, amount: 1000 });
    expect(asTotals(await a.read())).toEqual([16000, 8000, 8000]);
    for (const invalid of [
      { amount: 0 },
      { amount: -1 },
      { amount: 0.1 },
      { amount: 100_000_000_001 },
      { date: '2099-01-01' },
      { date: '2026-02-30' },
    ]) {
      expect((await a.post('preview', { ...row('Recebimento', 1), ...invalid })).statusCode).toBe(
        400,
      );
    }
    const audit = (await a.get('/api/bolao/audit?page=1')).json<AuditPage>();
    expect(audit.pages).toBeGreaterThan(1);
    expect(audit.events).toHaveLength(8);
    expect((await b.get('/api/bolao/audit')).json<AuditPage>().events).toEqual([]);
  }, 12_000);

  it('faz snapshot do crédito coletivo, rejeita prévia antiga e estorna integralmente uma vez', async () => {
    const a = await tenant('coletivo');
    const credit = { type: 'collective', amount: 1000, ...payment } as const;
    expect((await a.post('preview', credit)).statusCode).toBe(409);
    const excluded = await a.execute({ type: 'createPerson', name: 'Inativo fictício' });
    await a.execute({ type: 'setActive', id: excluded, active: false });
    for (let i = 1; i <= 37; i++)
      await a.execute({ type: 'createPerson', name: `Participante fictício ${i}` });
    const stale = await a.preview(credit);
    await a.execute({ type: 'createPerson', name: 'Participante fictício 38' });
    expect((await a.confirm(stale)).statusCode).toBe(409);
    const current = await a.preview(credit);
    const key = randomUUID();
    const first = await a.confirm(current, key);
    const repeated = await a.confirm(current, key);
    expect(first.statusCode).toBe(200);
    expect(repeated.body).toBe(first.body);
    const different = { ...current, operation: { ...credit, amount: 1001 } };
    expect((await a.confirm(different, key)).statusCode).toBe(409);
    expect(asTotals(await a.read())).toEqual([38000, 38000, 0]);
    const live = await a.read();
    const original = live.entries.find(
      (entry) => !entry.personId && entry.kind === 'Crédito coletivo',
    )!;
    const firstMember = live.entries.find((entry) => entry.personId)!.personId!;
    await a.execute({
      type: 'individual',
      kind: 'Ajuste negativo',
      id: firstMember,
      amount: 1000,
      ...payment,
    });
    await a.execute({ type: 'setActive', id: firstMember, active: false });
    const reverse = { type: 'reverseCollective', id: original.id, ...payment } as const;
    expect((await a.post('preview', reverse)).statusCode).toBe(409);
    await a.execute({ type: 'setActive', id: firstMember, active: true });
    const newer = await a.execute({ type: 'createPerson', name: 'Após o crédito' });
    await a.execute(reverse);
    const state = await a.read();
    expect(asTotals(state)).toEqual([0, -1000, 1000]);
    expect(
      state.entries.some((entry) => entry.personId === newer || entry.personId === excluded),
    ).toBe(false);
    expect(
      state.entries.filter((entry) => entry.personId && entry.kind === 'Estorno coletivo'),
    ).toHaveLength(38);
    expect((await a.post('preview', reverse)).statusCode).toBe(409);
  }, 20_000);

  it('serializa dois estornos e reverte lançamento, auditoria, revisão e idempotência em falha parcial', async () => {
    const a = await tenant('corrida');
    const id = await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const receipt = {
      type: 'individual',
      kind: 'Recebimento',
      amount: 10000,
      id,
      ...payment,
    } as const;
    const preview = await a.preview(receipt);
    const key = randomUUID();
    // A second posting failure exercises the complete service transaction.
    await db.db.execute(
      sql`ALTER TABLE bank_entries ADD CONSTRAINT reject_fixture_amount CHECK (amount_cents <> 10000) NOT VALID`,
    );
    try {
      expect((await a.confirm(preview, key)).statusCode).toBe(503);
      expect((await a.read()).entries).toEqual([]);
      expect((await a.read()).revision).toBe(preview.revision);
    } finally {
      await db.db.execute(sql`ALTER TABLE bank_entries DROP CONSTRAINT reject_fixture_amount`);
    }
    expect((await a.confirm(preview, key)).statusCode).toBe(200);
    const original = (await a.read()).entries.find((entry) => entry.personId)!;
    const reverse = { type: 'reverse', id: original.id, amount: 6000, ...payment } as const;
    const one = await a.preview(reverse);
    const two = await a.preview(reverse);
    const responses = await Promise.all([a.confirm(one), a.confirm(two)]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect((await a.post('preview', reverse)).statusCode).toBe(409);
    expect(asTotals(await a.read())).toEqual([4000, 4000, 0]);
  }, 10_000);
});
