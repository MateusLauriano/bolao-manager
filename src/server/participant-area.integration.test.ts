import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { password, provisionTestPool } from '../../test/fixtures.js';
import { fictitiousPix, seedParticipantArea } from '../../test/participant-area.js';
import { simulatedMailer } from '../../test/participant-mail.js';
import { isolatedPostgres } from '../../test/postgres.js';
import { displayShare } from '../contracts/prize.js';
import { readParticipantGames } from '../infrastructure/persistence/participant-area.js';
import { participantSessions } from '../infrastructure/persistence/schema.js';
import { buildServer } from './app.js';

describe('Área do participante no PostgreSQL', () => {
  const origin = 'https://bolao.example.test';
  let database: Awaited<ReturnType<typeof isolatedPostgres>>;
  let app: ReturnType<typeof buildServer>;
  let poolId: string;
  let fixture: Awaited<ReturnType<typeof seedParticipantArea>>;
  let sessions: Awaited<ReturnType<typeof login>>[];
  let foreignCookie: string;
  const hash = (token: string) => createHash('sha256').update(token).digest('hex');
  const mail = simulatedMailer();

  async function login(email: string) {
    const request = await app.inject({
      method: 'POST',
      url: '/api/participant/request-code',
      headers: { origin },
      payload: { email },
    });
    expect(request.statusCode).toBe(202);
    const response = await app.inject({
      method: 'POST',
      url: '/api/participant/verify-code',
      headers: { origin },
      payload: { email, code: mail.code(email) },
    });
    expect(response.statusCode).toBe(204);
    const cookie = String(response.headers['set-cookie']).split(';')[0];
    const metadata = await app.inject({ url: '/api/participant/session', headers: { cookie } });
    return {
      cookie,
      hash: hash(cookie.split('=')[1]),
      context: metadata.json().participant.context as string,
    };
  }

  beforeAll(async () => {
    database = await isolatedPostgres();
    poolId = await provisionTestPool(database.db, 'area-ficticia');
    fixture = await seedParticipantArea(database.db, poolId);
    const otherPool = await provisionTestPool(database.db, 'area-ficticia-isolada');
    const foreign = await seedParticipantArea(database.db, otherPool);
    await database.db.insert(participantSessions).values({
      poolId: otherPool,
      participantId: foreign.person.id,
      tokenHash: hash('X'.repeat(43)),
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    foreignCookie = '__Host-bolao_participant=' + 'X'.repeat(43);
    app = buildServer({
      db: database.db,
      origin,
      secure: true,
      participantAuth: {
        poolId,
        secret: randomBytes(32),
        mailer: mail.mailer,
      },
    });
    sessions = [];
    for (const person of [fixture.person, fixture.other, fixture.empty])
      sessions.push(await login(person.email!));
  }, 20_000);
  afterAll(async () => {
    await app?.close();
    await database?.close();
  });

  const read = (path: string, index = 0, context?: string) =>
    app.inject({
      url: '/api/participant/' + path,
      headers: {
        cookie: sessions[index].cookie,
        'x-participant-context': context ?? sessions[index].context,
      },
    });

  it('entrega somente saldo, PIX e jogos da titularidade, com a estimativa pelo snapshot', async () => {
    const [positive, negative, zero] = await Promise.all([
      read('home'),
      read('home', 1),
      read('home', 2),
    ]);
    expect(positive.headers['cache-control']).toBe('no-store');
    expect(positive.json()).toEqual({
      balance: 2350,
      pix: fictitiousPix,
      games: [
        {
          description: 'Mega-Sena fictícia futura',
          draw: '2099-01-02',
          prize: 8_500_000_000,
          estimate: displayShare(8_500_000_000, 2),
          contribution: 450,
          cancelled: false,
        },
      ],
    });
    expect(negative.json().balance).toBe(-677);
    expect(zero.json()).toEqual({ balance: 0, pix: fictitiousPix, games: [] });
    expect((await read('home')).json()).toEqual(positive.json());
    expect((await read('profile')).json()).toEqual({
      name: fixture.person.name,
      email: fixture.person.email,
    });
  });

  it('pagina o extrato com desempate estável, preserva o estorno e filtra datas inclusivas', async () => {
    const first = (await read('statement')).json();
    const second = (await read('statement?page=2')).json();
    expect(first.more).toBe(true);
    expect(second.more).toBe(false);
    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(2);
    expect(first.items[0]).toEqual({
      date: '2026-01-12',
      description: 'Estorno fictício parcial',
      kind: 'Estorno',
      amount: -50,
    });
    expect(new Set([...first.items, ...second.items].map((item) => item.description)).size).toBe(
      22,
    );
    expect((await read('statement')).json()).toEqual(first);
    expect((await read('statement?from=2026-01-12&to=2026-01-12')).json().items).toEqual([
      first.items[0],
    ]);
    expect((await read('statement?from=2026-01-12&to=2026-01-11')).statusCode).toBe(400);
    expect((await read('statement', 2)).json()).toEqual({ items: [], more: false });
  });

  it('particiona jogos vinculados no corte de São Paulo e identifica cancelamentos sem status interno', async () => {
    const history = (await read('games?view=history')).json();
    expect(JSON.stringify(history)).not.toMatch(/forecast|17151/i);
    expect(history).toEqual({
      items: [
        expect.objectContaining({
          description: 'Sorteio fictício cancelado',
          cancelled: true,
          estimate: null,
        }),
        expect.objectContaining({
          description: 'Sorteio fictício anterior',
          cancelled: false,
          estimate: null,
        }),
      ],
      more: false,
    });
    expect(JSON.stringify(history)).not.toMatch(/settled|participantId|gameId|status/);
    const scope = { poolId, participantId: fixture.person.id };
    await database.db.transaction(async (tx) => {
      const before = new Date('2099-01-02T23:59:00Z');
      const after = new Date('2099-01-03T00:00:00Z');
      expect(
        (await readParticipantGames(tx, scope, { view: 'upcoming', page: 1 }, before)).items,
      ).toHaveLength(1);
      expect(
        (await readParticipantGames(tx, scope, { view: 'upcoming', page: 1 }, after)).items,
      ).toEqual([]);
      expect(
        (await readParticipantGames(tx, scope, { view: 'history', page: 1 }, after)).items,
      ).toHaveLength(3);
    });
  });

  it('nega acesso sem cookie, com contexto antigo, outro bolão, sessão administrativa, revogada ou expirada', async () => {
    expect((await app.inject('/api/participant/home')).statusCode).toBe(401);
    expect(
      (await app.inject({ url: '/api/participant/home', headers: { cookie: foreignCookie } }))
        .statusCode,
    ).toBe(401);
    expect((await read('home', 1, sessions[0].context)).statusCode).toBe(401);
    expect((await read('home?participantId=' + fixture.other.id)).statusCode).toBe(400);
    expect((await read('statement?poolId=' + poolId)).statusCode).toBe(400);
    const status = await app.inject({ url: '/api/bolao', headers: { cookie: sessions[0].cookie } });
    expect(status.statusCode).toBe(401);
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin },
      payload: { login: 'area-ficticia', password },
    });
    expect(admin.statusCode).toBe(204);
    expect(
      (
        await app.inject({
          url: '/api/participant/home',
          headers: { cookie: String(admin.headers['set-cookie']).split(';')[0] },
        })
      ).statusCode,
    ).toBe(401);
    await database.db
      .update(participantSessions)
      .set({ revokedAt: new Date() })
      .where(eq(participantSessions.tokenHash, sessions[1].hash));
    await database.db
      .update(participantSessions)
      .set({ expiresAt: new Date(0) })
      .where(eq(participantSessions.tokenHash, sessions[2].hash));
    for (const path of ['home', 'statement', 'games', 'profile']) {
      expect((await read(path, 1)).statusCode).toBe(401);
      expect((await read(path, 2)).statusCode).toBe(401);
    }
  });

  it('fecha acesso já autenticado com a flag desabilitada e mantém a administração operacional', async () => {
    const disabled = buildServer({ db: database.db, origin, secure: true });
    const headers = { cookie: sessions[0].cookie };
    try {
      expect((await app.inject({ url: '/api/participant/home', headers })).statusCode).toBe(200);
      const session = await disabled.inject({ url: '/api/participant/session', headers });
      expect(session.json()).toEqual({ enabled: false, participant: null });
      expect(session.headers['cache-control']).toBe('no-store');
      expect((await disabled.inject({ url: '/api/participant/home', headers })).statusCode).toBe(
        404,
      );
      const admin = await disabled.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: { origin },
        payload: { login: 'area-ficticia', password },
      });
      expect(admin.statusCode).toBe(204);
      const cookie = String(admin.headers['set-cookie']).split(';')[0];
      expect((await disabled.inject({ url: '/api/bolao', headers: { cookie } })).statusCode).toBe(
        200,
      );
    } finally {
      await disabled.close();
    }
  });
});
