import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { auditBalancesV1 } from '../contracts/financial-audit.js';
import { auditEvents, participants } from '../infrastructure/persistence/schema.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

describe('MVP no PostgreSQL', () => {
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
    return { poolId, cookie, post, preview, confirm, execute, get, read };
  }

  it('DN-02 mantém a constituição original entre correções, baixa múltipla e estorno', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-16T02:58:00Z'));
      const a = await tenant('tec16-custos');
      await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
      const audit = async () => (await a.get('/api/bolao/audit')).json<AuditPage>();
      const reject = async (operation: Operation, status: number) => {
        const before = await a.read();
        const history = await audit();
        expect((await a.post('preview', operation)).statusCode).toBe(status);
        expect(await a.read()).toEqual(before);
        expect(await audit()).toEqual(history);
      };
      // Cada confirmação tem instante próprio, independente da data efetiva.
      let seconds = 0;
      const execute = async (operation: Operation) => {
        vi.setSystemTime(new Date(Date.UTC(2026, 11, 16, 2, 59, seconds++)));
        return a.execute(operation);
      };
      const finish = async (date: string) => {
        const id = await execute({
          type: 'createGame',
          description: 'Jogo ' + date,
          draw: '2026-12-20',
          prize: 10000,
          amount: 100,
        });
        await execute({ type: 'finishGame', id, amount: 2000, date });
        return id;
      };
      const id = await finish('2026-12-08');
      const other = await finish('2026-12-10');
      const correction = (date: string, amount: number): Operation => ({
        type: 'correctGameCost',
        id,
        amount,
        date,
        description: 'Motivo ' + date,
      });
      await reject(correction('2026-12-07', 2200), 409);
      await reject(correction('2026-12-16', 2200), 400);
      await reject(correction('2026-12-08', 2000), 409);
      await execute(correction('2026-12-15', 2200));
      await reject(correction('2026-12-07', 1800), 409);
      await execute(correction('2026-12-09', 1800));
      const game = async () => (await a.read()).games.find((g) => g.id === id)!;
      const corrected = await game();
      expect(corrected.obligation).toMatchObject({
        original: 2000,
        current: 1800,
        date: '2026-12-08',
        events: [
          { date: '2026-12-08', change: 2000 },
          { date: '2026-12-15', change: 200, description: 'Motivo 2026-12-15' },
          { date: '2026-12-09', change: -400, description: 'Motivo 2026-12-09' },
        ],
      });
      const settlement = {
        type: 'settleGames' as const,
        ids: [id, other],
        date: '2026-12-10',
        description: 'Fatura fictícia',
      };
      await reject({ ...settlement, date: '2026-12-09' }, 409);
      await reject({ ...settlement, date: '2026-12-16' }, 400);
      await execute(settlement);
      await reject(correction('2026-12-08', 2100), 409);
      const bill = (await a.read()).entries.find((e) => e.kind === 'Baixa financeira de jogos')!;
      await execute({
        type: 'reverseSettlement',
        id: bill.id,
        date: '2026-12-14',
        description: 'Estorno fictício',
      });
      await reject(correction('2026-12-07', 2100), 409);
      await execute(correction('2026-12-08', 2100));
      expect((await game()).obligation).toMatchObject({
        date: '2026-12-08',
        original: 2000,
        current: 2100,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('DN-05 separa dias administrativos, despesa, extrato e relógio da auditoria', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      // A sessão de teste deve continuar válida até a última confirmação.
      vi.setSystemTime(new Date('2026-12-14T15:00:00Z'));
      const a = await tenant('tec16-datas');
      vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
      await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
      const create = {
        type: 'createGame',
        description: 'Concurso DN-05',
        draw: '2026-12-12',
        amount: 100,
        prize: 10000,
      } as const;
      const cancelled = await a.execute({ ...create, description: 'Cancelado fictício' });
      vi.setSystemTime(new Date('2026-12-03T02:59:59Z'));
      const id = await a.execute(create);
      vi.setSystemTime(new Date('2026-12-03T03:00:00Z'));
      await a.execute({ type: 'cancelGame', id: cancelled });
      vi.setSystemTime(new Date('2026-12-11T02:59:59Z'));
      await a.execute({ type: 'finishGame', id, amount: 2000, date: '2026-12-08' });
      const checkGame = async (status: string) => {
        expect((await a.read()).games.find((g) => g.id === id)).toMatchObject({
          status,
          created: '2026-12-02',
          registered: '2026-12-03T02:59:59.000Z',
          draw: '2026-12-12',
          closed: '2026-12-10',
          obligation: { date: '2026-12-08' },
        });
      };
      await checkGame('Finalizado');
      // PostgreSQL usa clock_timestamp(), independente do relógio simulado do Node.
      const databaseTime = async () =>
        (await db.pool.query('select clock_timestamp() as instant')).rows[0].instant as Date;
      const before = await databaseTime();
      vi.setSystemTime(new Date('2026-12-14T15:00:00Z'));
      await a.execute({
        type: 'settleGames',
        ids: [id],
        date: '2026-12-11',
        description: 'Baixa fictícia',
      });
      await checkGame('Baixado');
      const paid = await a.read();
      expect(paid.games.find((g) => g.id === cancelled)).toMatchObject({
        closed: '2026-12-03',
        status: 'Cancelado',
      });
      expect(paid.entries.find((e) => e.gameId === id)).toMatchObject({
        date: '2026-12-02',
        value: -100,
      });
      expect(paid.entries.find((e) => e.gameId === cancelled && e.value > 0)).toMatchObject({
        date: '2026-12-03',
        value: 100,
      });
      const bill = paid.entries.find((e) => e.kind === 'Baixa financeira de jogos')!;
      expect(bill).toMatchObject({ date: '2026-12-11', recorded: '2026-12-14T15:00:00.000Z' });
      vi.setSystemTime(new Date('2026-12-14T16:00:00Z'));
      await a.execute({
        type: 'reverseSettlement',
        id: bill.id,
        description: 'Estorno fictício',
        date: '2026-12-13',
      });
      await checkGame('Finalizado');
      expect((await a.read()).entries.find((e) => e.originalId === bill.id)).toMatchObject({
        date: '2026-12-13',
        recorded: '2026-12-14T16:00:00.000Z',
      });
      vi.setSystemTime(new Date('2026-12-14T17:00:00Z'));
      await a.execute({
        type: 'bank',
        kind: 'Entrada bancária',
        amount: 100,
        date: '2026-12-01',
        description: 'Retroativo',
      });
      const after = await databaseTime();
      const events = (await a.get('/api/bolao/audit')).json<AuditPage>().events.slice(0, 3);
      expect(events.map((e) => e.kind)).toEqual(['bank', 'reverseSettlement', 'settleGames']);
      const instants = events.map((e) => Date.parse(e.recorded));
      expect(instants).toEqual([...instants].sort((a, b) => b - a));
      expect(instants[0]).toBeLessThanOrEqual(after.getTime());
      expect(instants[2]).toBeGreaterThanOrEqual(before.getTime());
    } finally {
      vi.useRealTimers();
    }
  });

  it('TEC15 preserva os 15 valores da matriz da EN, inclusive edições sucessivas e datas retroativas', async () => {
    const a = await tenant('matriz-tec15');
    const id = await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const audit = async () => (await a.get('/api/bolao/audit')).json<AuditPage>().events;
    let last = [0, 0, 0, 0, 0];
    const check = async (op: Operation, delta: number[]) => {
      const review = await a.preview(op);
      const key = randomUUID();
      const result = await a.confirm(review, key);
      expect(result.statusCode, result.body).toBe(200);
      expect((await a.confirm(review, key)).body).toBe(result.body);
      const events = (await audit()).filter((e) => e.financial?.revision === review.revision + 1);
      expect(events).toHaveLength(1);
      const [event] = events;
      expect([event.bankChange, event.invoicesChange, event.contributionChange]).toEqual(
        delta.slice(0, 3),
      );
      const evidence = event.financial!;
      expect(evidence.version).toBe(1);
      const values = (s: typeof evidence.before) => {
        const b = auditBalancesV1(s);
        return [b.bank, b.invoices, b.contribution, b.forecast, b.difference].map(Number);
      };
      expect(values(evidence.before)).toEqual(last);
      expect(values(evidence.after)).toEqual(last.map((v, i) => v + delta[i]));
      for (const side of ['before', 'after'] as const) {
        const { difference, ...inputs } = review[side];
        expect(evidence[side]).toEqual(inputs);
        expect(auditBalancesV1(inputs).difference).toBe(BigInt(difference));
      }
      last = values(evidence.after);
      return result.json<{ id: string }>().id;
    };
    for (const [kind, b, s] of [
      ['Recebimento', 1, 1],
      ['Devolução', -1, -1],
      ['Ajuste positivo', 0, 1],
      ['Ajuste negativo', 0, -1],
      ['Entrada bancária', 1, 0],
      ['Saída bancária', -1, 0],
    ] as const) {
      const fields = { ...payment, amount: 101 };
      await check(
        kind === 'Entrada bancária' || kind === 'Saída bancária'
          ? { type: 'bank', kind, ...fields }
          : { type: 'individual', kind, id, ...fields },
        [b * 101, 0, s * 101, 0, (b - s) * 101],
      );
      const original = (await a.read()).entries.find((e) => e.reversible && e.kind === kind)!;
      await check({ type: 'reverse', id: original.id, ...fields }, [
        0 - b * 101,
        0,
        0 - s * 101,
        0,
        (s - b) * 101,
      ]);
    }
    await check({ type: 'collective', amount: 123, ...payment }, [123, 0, 123, 0, 0]);
    const credit = (await a.read()).entries.find(
      (e) => !e.personId && e.kind === 'Crédito coletivo',
    )!;
    await check({ type: 'reverseCollective', id: credit.id, ...payment }, [-123, 0, -123, 0, 0]);
    const game = { description: 'Jogo fictício', draw: date, prize: 10000 };
    const create = { type: 'createGame', ...game, amount: 100 } as const;
    const first = await check({ ...create, forecast: 80 }, [0, 0, -100, 80, 20]);
    const edit = { type: 'editGame', id: first, ...game } as const;
    await check({ ...edit, forecast: 125 }, [0, 0, 0, 45, -45]);
    await check(edit, [0, 0, 0, 0, 0]);
    await check({ ...edit, forecast: 0 }, [0, 0, 0, -125, 125]);
    await check({ ...edit, forecast: 111 }, [0, 0, 0, 111, -111]);
    await check({ type: 'cancelGame', id: first }, [0, 0, 100, -111, 11]);
    const second = await check(create, [0, 0, -100, 0, 100]);
    const third = await check({ ...create, forecast: 200 }, [0, 0, -100, 200, -100]);
    await check({ type: 'finishGame', id: second, date, amount: 100 }, [0, 100, 0, 0, -100]);
    await check({ type: 'finishGame', id: third, date, amount: 199 }, [0, 199, 0, -200, 1]);
    await check({ type: 'correctGameCost', id: third, ...payment, amount: 201 }, [0, 2, 0, 0, -2]);
    await check({ type: 'correctGameCost', id: third, ...payment, amount: 198 }, [0, -3, 0, 0, 3]);
    await check({ type: 'settleGames', ids: [second, third], ...payment }, [-298, -298, 0, 0, 0]);
    const bill = (await a.read()).entries.find((e) => e.kind === 'Baixa financeira de jogos')!;
    await check({ type: 'reverseSettlement', id: bill.id, ...payment }, [298, 298, 0, 0, 0]);
    await check(
      {
        type: 'bank',
        kind: 'Entrada bancária',
        ...payment,
        date: '2025-12-01',
        amount: 100_000_000_000,
      },
      [100_000_000_000, 0, 0, 0, 100_000_000_000],
    );
  }, 20000);

  it('TEC15 distingue zero, campos ilegíveis e revisões de eventos com instante coincidente', async () => {
    const a = await tenant('legado-tec15');
    await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const [seed] = await db.db.select().from(auditEvents).where(eq(auditEvents.poolId, a.poolId));
    const balances = { bank: 0, contribution: 0, invoices: 0, forecast: 0 };
    const insert = async (details: Record<string, unknown>) =>
      db.db.insert(auditEvents).values({
        ...seed,
        id: randomUUID(),
        type: 'bank',
        details,
        createdAt: new Date('2026-01-01'),
      });
    await insert({
      references: ['ref', null],
      bankChange: 0,
      contributionChange: '?',
      after: { balance: 12 },
      financial: { version: 99 },
    });
    await insert({ invoicesChange: 33 });
    for (const revision of [3, 2])
      await insert({
        financial: {
          version: 1,
          revision,
          before: { ...balances, bank: revision - 2 },
          after: { ...balances, bank: revision - 1 },
        },
      });
    const events = (await a.get('/api/bolao/audit'))
      .json<AuditPage>()
      .events.filter((e) => e.kind === 'bank');
    const partial = events.find((e) => e.references.includes('ref'))!;
    expect(partial.references).toEqual(['ref']);
    expect(partial).toMatchObject({ bankChange: 0, after: { balance: 12 } });
    expect(partial.contributionChange).toBeUndefined();
    expect(partial.financial).toBeUndefined();
    const onlyInvoices = events.find((e) => e.invoicesChange === 33);
    expect(onlyInvoices).toBeDefined();
    expect(onlyInvoices?.bankChange).toBeUndefined();
    expect(new Set(events.map((e) => e.recorded)).size).toBe(1);
    expect(
      events
        .flatMap((e) => (e.financial ? [e.financial] : []))
        .map((f) => [f.revision, f.before.bank, f.after.bank]),
    ).toEqual([
      [3, 1, 2],
      [2, 0, 1],
    ]);
  });
  it('DN-01 rejeita datas inválidas sem efeitos e permite parcelas fora de ordem', async () => {
    const a = await tenant('tec13');
    const id = await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const original = { ...payment, amount: 10000 };
    await a.execute({ type: 'individual', kind: 'Recebimento', id, ...original });
    await a.execute({ type: 'bank', kind: 'Entrada bancária', ...original });
    await a.execute({ type: 'collective', ...original });
    const before = await a.read();
    const audit = async () => (await a.get('/api/bolao/audit')).json<AuditPage>().events;
    const events = await audit();
    const originals = before.entries.filter(
      (e) => e.reversible || (!e.personId && e.kind === 'Crédito coletivo'),
    );
    expect(originals).toHaveLength(3);
    const reversals = originals.map((entry) =>
      entry.kind === 'Crédito coletivo'
        ? ({ type: 'reverseCollective', id: entry.id, ...payment } as const)
        : ({ type: 'reverse', id: entry.id, amount: 3000, ...payment } as const),
    );
    for (const reversal of reversals) {
      const earlier = { ...reversal, date: '2025-12-31' };
      const rejected = await a.post('preview', earlier);
      expect(rejected.statusCode).toBe(409);
      expect(rejected.json().message).toContain('igual ou posterior');
      for (const invalid of [undefined, '2026-02-30', '2099-01-01'])
        expect((await a.post('preview', { ...reversal, date: invalid })).statusCode).toBe(400);
      const valid = await a.preview(reversal);
      expect((await a.confirm({ ...valid, operation: earlier })).statusCode).toBe(409);
      expect(await a.read()).toEqual(before);
      expect(await audit()).toEqual(events);
    }
    for (const reversal of reversals) {
      if (reversal.type === 'reverse') {
        await a.execute({ ...reversal, date: '2026-01-03' });
        expect((await a.post('preview', { ...reversal, date: '2025-12-31' })).statusCode).toBe(409);
      }
      await a.execute(reversal);
      const saved = (await a.read()).entries.filter(
        (e) => e.originalId === reversal.id && e.kind.startsWith('Estorno'),
      );
      expect((await a.post('preview', { ...reversal, id: saved[0].id })).statusCode).toBe(409);
      expect(saved.map((e) => e.date).sort()).toEqual(
        reversal.type === 'reverse' ? [date, '2026-01-03'] : [date],
      );
    }
    const after = await a.read();
    expect(asTotals(after)).toEqual([8000, 4000, 4000]);
    expect(after.entries).toEqual(expect.arrayContaining(before.entries));
  });

  it('DN-01 exige nova prévia do estorno ao virar o dia em Brasília', async () => {
    const a = await tenant('tec13-dia');
    await a.execute({ type: 'bank', kind: 'Saída bancária', amount: 1000, ...payment });
    const before = await a.read();
    const reversal = {
      type: 'reverse',
      id: before.entries[0].id,
      amount: 1000,
      ...payment,
    } as const;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-01-02T02:59:59Z'));
      const review = await a.preview(reversal);
      vi.setSystemTime(new Date('2026-01-02T03:00:00Z'));
      const expired = await a.confirm(review);
      expect(expired.statusCode).toBe(409);
      expect(expired.json().message).toContain('desatualizada');
      expect(await a.read()).toEqual(before);
      await a.execute(reversal);
    } finally {
      vi.useRealTimers();
    }
  });

  it('DN-03 preserva a previsão omitida e aplica zero ou substituição sem lançamentos', async () => {
    const a = await tenant('tec14');
    await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const fields = { description: 'Jogo A', draw: date, prize: 50000 };
    const create = { type: 'createGame', ...fields, amount: 100 } as const;
    const id = await a.execute({ ...create, forecast: 3500 });
    const other = await a.execute({ ...create, description: 'Jogo B', forecast: 2000 });
    const initial = await a.read();
    const edit = { type: 'editGame', ...fields, id, description: 'Jogo A editado' } as const;
    for (const [operation, expected] of [
      [edit, 3500],
      [{ ...edit, forecast: 4200 }, 4200],
      [{ ...edit, forecast: 0 }, 0],
      [{ ...edit, description: 'Jogo A sem previsão' }, 0],
    ] as const) {
      const review = await a.preview(operation);
      if (!('forecast' in operation)) expect(review.operation).not.toHaveProperty('forecast');
      const forecast = 2000 + expected;
      expect(review.after).toEqual({
        ...review.before,
        forecast,
        difference: review.before.difference + review.before.forecast - forecast,
      });
      expect((await a.confirm(review)).statusCode).toBe(200);
      const saved = await a.read();
      expect(saved.entries).toEqual(initial.entries);
      expect(saved.games.find((g) => g.id === id)).toMatchObject({
        description: operation.description,
        forecast: expected,
      });
      expect(saved.games.find((g) => g.id === other)?.forecast).toBe(2000);
    }
    const audit = (await a.get('/api/bolao/audit')).json<AuditPage>();
    expect(audit.events).toContainEqual(
      expect.objectContaining({
        kind: 'editGame',
        before: expect.objectContaining({ forecast: 3500 }),
        after: expect.objectContaining({ forecast: 3500, description: edit.description }),
      }),
    );
  });

  it('FUN16 projeta apenas jogos abertos sem lançar custos previstos', async () => {
    const a = await tenant('fun16');
    const person = await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    await a.execute({ type: 'bank', kind: 'Entrada bancária', amount: 350000, ...payment });
    await a.execute({
      type: 'individual',
      id: person,
      kind: 'Ajuste positivo',
      amount: 120200,
      ...payment,
    });
    const fields = { description: 'Sorteio passado', draw: '2020-01-01', prize: 50000 };
    const create = { type: 'createGame', ...fields, amount: 100 } as const;
    const old = await a.execute(create);
    await a.execute({ type: 'finishGame', id: old, date, amount: 180000 });
    const id = await a.execute(create);
    const edit = { type: 'editGame', id, ...fields } as const;
    const initial = await a.read();
    for (const forecast of [null, -1, 1.5, 100000000001])
      expect((await a.post('preview', { ...edit, forecast })).statusCode).toBe(400);
    const first = await a.preview({ ...edit, forecast: 17150 });
    expect(first.before).toEqual({
      bank: 350000,
      invoices: 180000,
      contribution: 120000,
      forecast: 0,
      difference: 50000,
    });
    expect(first.after.difference).toBe(32850);
    expect((await a.confirm(first)).statusCode).toBe(200);
    await a.execute({ ...edit, forecast: 20000 });
    expect((await a.read()).entries).toEqual(initial.entries);
    const audit = (await a.get('/api/bolao/audit')).json<AuditPage>();
    expect(audit.events).toContainEqual(
      expect.objectContaining({
        kind: 'editGame',
        before: expect.objectContaining({ forecast: 17150 }),
        after: expect.objectContaining({ forecast: 20000 }),
        invoicesChange: 0,
        bankChange: 0,
        contributionChange: 0,
      }),
    );
    const finish = await a.preview({ type: 'finishGame', id, date, amount: 17500 });
    expect(finish.before.difference).toBe(30000);
    expect(finish.after).toMatchObject({ forecast: 0, invoices: 197500, difference: 32500 });
    expect((await a.confirm(finish)).statusCode).toBe(200);
    expect((await a.post('preview', edit)).statusCode).toBe(409);
    const settle = await a.preview({ type: 'settleGames', ids: [id], ...payment });
    expect(settle.after).toMatchObject({
      bank: 332500,
      invoices: 180000,
      forecast: 0,
      difference: 32500,
    });
    expect((await a.confirm(settle)).statusCode).toBe(200);
    expect((await a.post('preview', edit)).statusCode).toBe(409);
    expect((await a.read()).games.find((g) => g.id === id)?.forecast).toBe(20000);
    const cancelId = await a.execute({ ...create, forecast: 17150 });
    for (const amount of [20000, 21000]) {
      const other = await a.execute({ ...create, forecast: 20000 });
      const review = await a.preview({ type: 'finishGame', id: other, date, amount });
      expect(review.before.forecast).toBe(37150);
      expect(review.after.forecast).toBe(17150);
      expect(review.after.difference - review.before.difference).toBe(20000 - amount);
      expect((await a.confirm(review)).statusCode).toBe(200);
      await a.execute({ type: 'correctGameCost', id: other, amount: 19500, ...payment });
      expect((await a.read()).games.find((g) => g.id === other)?.forecast).toBe(20000);
    }
    const cancel = await a.preview({ type: 'cancelGame', id: cancelId });
    expect(cancel.after.forecast).toBe(0);
    expect(cancel.after.contribution - cancel.before.contribution).toBe(100);
    expect((await a.confirm(cancel)).statusCode).toBe(200);
    expect((await a.post('preview', { ...edit, id: cancelId })).statusCode).toBe(409);
    expect((await a.read()).games.find((g) => g.id === cancelId)?.forecast).toBe(17150);
  }, 20000);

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

  it('gerencia e-mails por administrador e por bolão sob concorrência', async () => {
    const a = await tenant('acesso-a');
    const b = await tenant('acesso-b');
    const email = 'acesso.teste+um@example.test';
    const create = { type: 'createPerson', name: 'Cadastro fictício', email } as const;
    expect((await a.post('preview', { ...create, email: 'inválido' })).statusCode).toBe(400);
    const [first, second] = await Promise.all([
      a.preview({ ...create, email: '  ACESSO.TESTE+UM@Example.TEST ' }),
      a.preview({ ...create, name: 'Outro cadastro fictício' }),
    ]);
    expect(first.operation).toMatchObject({ email });
    const results = await Promise.all([a.confirm(first), a.confirm(second)]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([200, 409]);
    const [person] = (await a.read()).people;
    expect((await a.read()).people).toHaveLength(1);
    expect(person.email).toBe(email);
    const id = person.id;
    await a.execute({ type: 'setActive', id, active: false });
    const duplicate = await a.post('preview', { ...create, name: 'Terceiro cadastro' });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().message).toContain('com esse e-mail');
    const otherId = await b.execute(create);
    expect((await b.read()).people).toEqual([expect.objectContaining({ id: otherId, email })]);
    const edit = { type: 'editPerson', id, name: person.name } as const;
    expect((await b.post('preview', { ...edit, email })).statusCode).toBe(404);
    const unauthenticated = await app.inject({
      method: 'POST',
      url: '/api/bolao/preview',
      headers: { origin },
      payload: { ...edit, email },
    });
    expect(unauthenticated.statusCode).toBe(401);
    expect(unauthenticated.body).not.toContain(email);
    const publicRead = await app.inject('/api/bolao');
    expect(publicRead.statusCode).toBe(401);
    expect(publicRead.body).not.toContain(email);
    await a.execute({ ...edit, email: ' NOVO@EXAMPLE.TEST ' });
    await a.execute({ ...edit, email: ' ' });
    expect((await a.read()).people[0]).toMatchObject({ email: '', active: false });
    expect((await a.get('/api/bolao/audit')).json<AuditPage>().events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'editPerson',
          before: expect.objectContaining({ email: 'novo@example.test' }),
          after: expect.objectContaining({ email: '' }),
        }),
      ]),
    );
    await a.execute({ ...create, name: 'Reuso fictício' });
    expect((await a.read()).entries).toEqual([]);
  });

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
    await db.db.execute(
      sql`ALTER TABLE bank_entries ADD CONSTRAINT reject_fixture_collective CHECK (amount_cents <> 38000) NOT VALID`,
    );
    try {
      expect((await a.confirm(current, key)).statusCode).toBe(503);
      expect((await a.read()).entries).toEqual([]);
      expect((await a.read()).revision).toBe(current.revision);
    } finally {
      await db.db.execute(sql`ALTER TABLE bank_entries DROP CONSTRAINT reject_fixture_collective`);
    }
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
    const forged = await a.post(
      'confirm',
      { operation: preview.operation, token: preview.token, financial: { revision: 99 } },
      key,
    );
    expect(forged.statusCode).toBe(400);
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
    const events = (await a.get('/api/bolao/audit')).json<AuditPage>().events;
    expect(events.flatMap((e) => (e.financial ? [e.financial.revision] : [])).sort()).toEqual([
      preview.revision + 1,
      preview.revision + 2,
    ]);
  }, 10_000);
  it('reproduz a matriz SFS dos jogos, preserva snapshots e limita estornos de custo', async () => {
    const a = await tenant('jogos');
    const foreign = await tenant('jogos-isolado');
    const game = {
      type: 'createGame',
      description: 'Jogo fictício da matriz',
      draw: '2099-01-01',
      prize: 3_400_000_000,
      amount: 1000,
    } as const;
    expect((await a.post('preview', game)).statusCode).toBe(409);
    for (let i = 1; i <= 20; i++)
      await a.execute({ type: 'createPerson', name: `Pessoa fictícia ${i}` });
    await a.execute({ type: 'collective', amount: 4000, ...payment });
    await a.execute({ type: 'bank', kind: 'Entrada bancária', amount: 20000, ...payment });
    expect(asTotals(await a.read())).toEqual([100000, 80000, 20000]);
    const estimate = await a.preview(game);
    expect(estimate.lines.join(' ')).toContain('1.619.047,62');
    const key = randomUUID();
    const first = await a.confirm(estimate, key);
    expect(first.statusCode, first.body).toBe(200);
    const { id } = first.json<{ id: string }>();
    expect((await a.confirm(estimate, key)).body).toBe(first.body);
    expect(asTotals(await a.read())).toEqual([100000, 60000, 40000]);
    const preparedBeforeNewMember = await a.preview(game);
    const outsider = await a.execute({ type: 'createPerson', name: 'Depois do jogo' });
    expect((await a.confirm(preparedBeforeNewMember)).statusCode).toBe(409);
    const original = (await a.read()).games.find((item) => item.id === id)!;
    expect(original.members).toHaveLength(20);
    expect(original.members).not.toContain(outsider);
    expect((await foreign.read()).games).toEqual([]);
    expect((await foreign.post('preview', { type: 'cancelGame', id })).statusCode).toBe(404);
    const edit = {
      type: 'editGame',
      id,
      description: 'Jogo fictício editado',
      draw: '2099-01-02',
      prize: 42000,
    } as const;
    expect((await a.post('preview', { ...edit, amount: 2000 })).statusCode).toBe(400);
    expect((await a.preview(edit)).lines.join(' ')).toContain('20,00');
    await a.execute(edit);
    const edited = (await a.read()).games.find((item) => item.id === id)!;
    expect(edited.members).toEqual(original.members);
    expect(edited.contribution).toBe(1000);
    const charge = (await a.read()).entries.find(
      (entry) => entry.gameId === id && entry.kind === 'Cobrança de jogo',
    )!;
    expect(
      (await a.post('preview', { type: 'reverse', id: charge.id, amount: 1000, ...payment }))
        .statusCode,
    ).toBe(409);
    const cancellation = await a.preview({ type: 'cancelGame', id });
    const cancelKey = randomUUID();
    await db.db.execute(
      sql`ALTER TABLE individual_entries ADD CONSTRAINT reject_fixture_cancellation CHECK (amount_cents <> 1000) NOT VALID`,
    );
    try {
      expect((await a.confirm(cancellation, cancelKey)).statusCode).toBe(503);
      expect((await a.read()).games.find((item) => item.id === id)?.status).toBe('Em andamento');
      expect(asTotals(await a.read())).toEqual([100000, 60000, 40000]);
    } finally {
      await db.db.execute(
        sql`ALTER TABLE individual_entries DROP CONSTRAINT reject_fixture_cancellation`,
      );
    }
    expect((await a.confirm(cancellation, cancelKey)).statusCode).toBe(200);
    expect(asTotals(await a.read())).toEqual([100000, 80000, 20000]);
    const cancelled = await a.read();
    expect(cancelled.games.find((item) => item.id === id)?.status).toBe('Cancelado');
    expect(
      cancelled.entries.filter(
        (entry) => entry.gameId === id && entry.kind === 'Cancelamento de jogo',
      ),
    ).toHaveLength(20);
    expect((await a.post('preview', { type: 'cancelGame', id })).statusCode).toBe(409);

    await a.execute({ type: 'setActive', id: outsider, active: false });
    const closing = await a.execute({ ...game, description: 'Jogo fictício para finalizar' });
    const finish = { type: 'finishGame', id: closing, date, amount: 21000 } as const;
    await a.execute(finish);
    const finalized = await a.read();
    expect(asTotals(finalized)).toEqual([100000, 60000, 40000]);
    expect(
      finalized.entries.filter((entry) => !entry.personId && entry.gameId === closing),
    ).toEqual([]);
    expect(finalized.games.find((item) => item.id === closing)?.obligation).toMatchObject({
      original: 21000,
      current: 21000,
    });
    expect((await a.post('preview', finish)).statusCode).toBe(409);
    expect((await a.post('preview', { ...edit, id: closing })).statusCode).toBe(409);
    expect((await a.post('preview', { type: 'cancelGame', id: closing })).statusCode).toBe(409);
    const audit = (await a.get('/api/bolao/audit')).json<AuditPage>();
    const event = audit.events.find((item) => item.kind === 'finishGame');
    expect(event?.before).toMatchObject({ status: 'Em andamento' });
    expect(event?.after).toMatchObject({ status: 'Finalizado' });
    expect(event?.bankChange).toBe(0);
    expect(event?.invoicesChange).toBe(21000);
  }, 20_000);

  it('corrige, liquida e restabelece obrigações de forma atômica e isolada', async () => {
    const a = await tenant('obrigacoes');
    const b = await tenant('obrigacoes-isoladas');
    await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const finish = async (amount: number) => {
      const id = await a.execute({
        type: 'createGame',
        description: 'Jogo fictício',
        draw: date,
        prize: 10000,
        amount: 100,
      });
      const operation = { type: 'finishGame', id, date, amount } as const;
      const review = await a.preview(operation);
      expect(review.after).toEqual({
        ...review.before,
        invoices: review.before.invoices + amount,
        forecast: 0,
        difference: review.before.difference - amount,
      });
      expect((await a.confirm(review)).statusCode).toBe(200);
      return id;
    };
    const first = await finish(2000);
    const second = await finish(3000);
    const third = await finish(4000);
    const correction = { type: 'correctGameCost', id: first, amount: 2200, ...payment } as const;
    const settlement = { type: 'settleGames' as const, ids: [first, second], ...payment };
    expect((await b.post('preview', settlement)).statusCode).toBe(404);
    expect((await a.post('preview', { ...settlement, ids: [first, first] })).statusCode).toBe(409);
    expect((await a.post('preview', { ...settlement, date: '2025-12-31' })).statusCode).toBe(409);
    const stale = await a.preview(settlement);
    const positive = await a.preview(correction);
    expect(positive.after).toEqual({
      bank: 0,
      invoices: 9200,
      contribution: -300,
      forecast: 0,
      difference: -8900,
    });
    expect((await a.confirm(positive)).statusCode).toBe(200);
    expect((await a.confirm(stale)).statusCode).toBe(409);
    const reduction = await a.preview({ ...correction, amount: 1800 });
    expect(reduction.after).toEqual({
      bank: 0,
      invoices: 8800,
      contribution: -300,
      forecast: 0,
      difference: -8500,
    });
    expect((await a.confirm(reduction)).statusCode).toBe(200);
    const preview = await a.preview(settlement);
    expect(preview.warning).toContain('negativo');
    expect(preview.after).toEqual({
      bank: -4800,
      invoices: 4000,
      contribution: -300,
      forecast: 0,
      difference: -8500,
    });

    const before = await a.read();
    const key = randomUUID();
    await db.db.execute(
      sql`ALTER TABLE obligation_entries ADD CONSTRAINT reject_fixture_settlement CHECK (amount_cents <> -3000) NOT VALID`,
    );
    try {
      expect((await a.confirm(preview, key)).statusCode).toBe(503);
      expect(await a.read()).toEqual(before);
    } finally {
      await db.db.execute(
        sql`ALTER TABLE obligation_entries DROP CONSTRAINT reject_fixture_settlement`,
      );
    }
    const committed = await a.confirm(preview, key);
    expect(committed.statusCode).toBe(200);
    expect((await a.confirm(preview, key)).json()).toEqual(committed.json());
    const paid = await a.read();
    const bank = paid.entries.filter((entry) => !entry.personId);
    expect(bank).toHaveLength(1);
    expect(bank[0]).toMatchObject({
      value: -4800,
      gameIds: expect.arrayContaining([first, second]),
    });
    expect(paid.games.find(({ id }) => id === third)?.status).toBe('Finalizado');
    expect((await a.post('preview', settlement)).statusCode).toBe(409);
    expect((await a.post('preview', correction)).statusCode).toBe(409);
    const reverse = { type: 'reverseSettlement', id: bank[0].id, ...payment } as const;
    expect((await a.post('preview', { ...reverse, type: 'reverse', amount: 100 })).statusCode).toBe(
      409,
    );
    expect((await a.post('preview', { ...reverse, amount: 100 })).statusCode).toBe(400);
    expect((await a.post('preview', { ...reverse, date: '2025-12-31' })).statusCode).toBe(409);
    const restore = await a.preview(reverse);
    expect(restore.after).toEqual(preview.before);
    const reverseKey = randomUUID();
    const restored = await a.confirm(restore, reverseKey);
    expect(restored.statusCode).toBe(200);
    expect((await a.confirm(restore, reverseKey)).json()).toEqual(restored.json());
    expect((await a.post('preview', reverse)).statusCode).toBe(409);
    const inverted = (await a.read()).entries.find((entry) => entry.originalId === bank[0].id)!;
    expect(inverted.value).toBe(4800);
    expect((await a.post('preview', { ...reverse, id: inverted.id })).statusCode).toBe(404);

    await a.execute(correction);
    const single = { ...settlement, ids: [first] };
    const close = await a.preview(single);
    const revise = await a.preview({ ...correction, amount: 2300 });
    const race = await Promise.all([a.confirm(close), a.confirm(revise)]);
    expect(race.map(({ statusCode }) => statusCode).sort()).toEqual([200, 409]);
    if (race[0].statusCode !== 200) await a.execute(single);
    const snapshot = await a.read();
    const game = snapshot.games.find(({ id }) => id === first)!;
    expect(game.status).toBe('Baixado');
    expect(game.obligation?.original).toBe(2000);
    expect(game.obligation?.events.map(({ change }) => change)).toEqual([
      2000,
      200,
      -400,
      -1800,
      1800,
      400,
      ...(race[0].statusCode === 200 ? [-2200] : [100, -2300]),
    ]);
    const audit = (await a.get('/api/bolao/audit')).json<AuditPage>();
    expect(audit.events.find(({ kind }) => kind === 'reverseSettlement')).toMatchObject({
      bankChange: 4800,
      invoicesChange: 4800,
      contributionChange: 0,
    });
    const restarted = buildServer({ db: db.db, origin, secure: false });
    try {
      const result = await restarted.inject({ url: '/api/bolao', headers: { cookie: a.cookie } });
      expect(result.json()).toEqual(snapshot);
    } finally {
      await restarted.close();
    }
  }, 20_000);

  it('reverte jogo, snapshot e cobrança em falha e serializa cadastro contra inativação', async () => {
    const a = await tenant('jogo-corrida');
    const member = await a.execute({ type: 'createPerson', name: 'Pessoa original' });
    const game = {
      type: 'createGame',
      description: 'Jogo concorrente',
      draw: date,
      prize: 10000,
      amount: 1000,
    } as const;
    const preview = await a.preview(game);
    const key = randomUUID();
    await db.db.execute(
      sql`ALTER TABLE individual_entries ADD CONSTRAINT reject_fixture_charge CHECK (amount_cents <> -1000) NOT VALID`,
    );
    try {
      expect((await a.confirm(preview, key)).statusCode).toBe(503);
      expect(await a.read()).toMatchObject({ games: [], entries: [], revision: preview.revision });
    } finally {
      await db.db.execute(
        sql`ALTER TABLE individual_entries DROP CONSTRAINT reject_fixture_charge`,
      );
    }
    const deactivate = { type: 'setActive', id: member, active: false } as const;
    const ready = await a.preview(deactivate);
    const results = await Promise.all([a.confirm(preview, key), a.confirm(ready)]);
    expect(results.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    if (results[0].statusCode === 409) {
      expect((await a.post('preview', game)).statusCode).toBe(409);
      await a.execute({ ...deactivate, active: true });
      await a.execute(game);
    }
    const live = await a.read();
    expect(live.games).toHaveLength(1);
    expect(live.entries.filter((entry) => entry.kind === 'Cobrança de jogo')).toHaveLength(1);
    const id = live.games[0].id;
    await a.execute({
      type: 'individual',
      kind: 'Ajuste positivo',
      id: member,
      amount: 1000,
      ...payment,
    });
    const blocked = await a.post('preview', deactivate);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().message).toContain('Jogo concorrente');

    // A legacy inactive snapshot must block cancellation but still allow finalization.
    await db.db
      .update(participants)
      .set({ status: 'inactive' })
      .where(and(eq(participants.poolId, a.poolId), eq(participants.id, member)));
    const cancel = await a.post('preview', { type: 'cancelGame', id });
    expect(cancel.statusCode).toBe(409);
    expect(cancel.json().message).toContain('Pessoa original');
    await a.execute({ type: 'finishGame', id, date, amount: 100 });
    expect((await a.read()).games[0].status).toBe('Finalizado');
  }, 12_000);
  it('persiste PIX isolado, gera a mensagem uma vez e conserva dados e sessão ao reiniciar', async () => {
    const a = await tenant('mensagem');
    const b = await tenant('mensagem-isolada');
    const key = 'whatsapp-ficticio@example.test';
    await a.execute({ type: 'pix', pix: key });
    await b.execute({ type: 'pix', pix: 'outro-bolao@example.test' });
    expect(asTotals(await a.read())).toEqual([0, 0, 0]);
    const initial = await a.confirm(await a.preview({ type: 'message' }));
    expect(initial.json().message).toMatch(
      /PIX: whatsapp-ficticio@example.test.*\n\n.*\nSem pendências\./,
    );
    await a.execute({ type: 'createPerson', name: 'Pessoa fictícia' });
    const game = {
      type: 'createGame',
      amount: 450,
      prize: 3_400_000_000,
      draw: '2099-01-02',
    } as const;
    const finalized = await a.execute({ ...game, description: 'Sorteio finalizado' });
    await a.execute({ type: 'finishGame', id: finalized, date, amount: 450 });
    const settled = await a.execute({
      ...game,
      draw: '2099-01-01',
      description: 'Sorteio baixado',
    });
    await a.execute({ type: 'finishGame', id: settled, date, amount: 450 });
    await a.execute({ type: 'settleGames', ids: [settled], ...payment });
    await a.execute({ ...game, draw: '2099-01-03', description: 'Sorteio futuro em andamento' });
    await a.execute({ ...game, draw: '2000-01-01', description: 'Sorteio passado em andamento' });
    const closed = await a.execute({ ...game, description: 'Sorteio cancelado' });
    await a.execute({ type: 'cancelGame', id: closed });
    const beforeMessage = await a.read();
    const review = await a.preview({ type: 'message' });
    const idempotencyKey = randomUUID();
    const first = await a.confirm(review, idempotencyKey);
    expect(first.statusCode).toBe(200);
    expect((await a.confirm(review, idempotencyKey)).body).toBe(first.body);
    const message: string = first.json().message;
    expect(message.match(/🍀 .+/g)).toEqual([
      '🍀 Sorteio baixado',
      '🍀 Sorteio finalizado',
      '🍀 Sorteio futuro em andamento',
    ]);
    const afterMessage = await a.read();
    expect(afterMessage.games).toEqual(beforeMessage.games);
    expect(afterMessage.entries).toEqual(beforeMessage.entries);
    expect(message.match(/PIX:/g)).toHaveLength(1);
    expect(message).toMatch(/Pessoa fictícia: R\$\s*-18,00/);
    expect(message).not.toMatch(/Sorteio cancelado|outro-bolao|Saldo bancário|Diferença/);
    const audits = await Promise.all(
      [1, 2].map(async (page) => (await a.get(`/api/bolao/audit?page=${page}`)).json<AuditPage>()),
    );
    expect(
      audits.flatMap((audit) => audit.events).filter((event) => event.kind === 'message'),
    ).toHaveLength(2);
    expect(JSON.stringify(audits)).not.toContain(key);
    expect((await b.confirm(await b.preview({ type: 'message' }))).json().message).not.toContain(
      key,
    );
    const restarted = buildServer({ db: db.db, origin, secure: false });
    try {
      const response = await restarted.inject({
        method: 'GET',
        url: '/api/bolao',
        headers: { cookie: a.cookie },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<Snapshot>()).toEqual(await a.read());
    } finally {
      await restarted.close();
    }
    await a.execute({ type: 'pix', pix: '' });
    expect((await a.read()).pix).toBe('');
  }, 12_000);
});
