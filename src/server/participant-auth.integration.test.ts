import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { password, provisionTestPool } from '../../test/fixtures.js';
import { simulatedMailer } from '../../test/participant-mail.js';
import { isolatedPostgres } from '../../test/postgres.js';
import type { Operation, Preview } from '../contracts/bolao.js';
import {
  participantCodes,
  participantRateLimits,
  participants,
  participantSessions,
} from '../infrastructure/persistence/schema.js';
import { defaultAccessLimits } from '../infrastructure/security/participant-access.js';
import { loadProxyPolicy } from '../infrastructure/config/proxy.js';
import { buildServer } from './app.js';

const origin = 'https://bolao.example.test';
const email = 'pessoa.ficticia+um@example.test';
const otherEmail = 'outra@example.test';
const stale = new Date(0);
const cookieFrom = (headers: { 'set-cookie'?: string | string[] }) =>
  String(headers['set-cookie']).split(';')[0];

describe('Autenticação de participantes no PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof isolatedPostgres>>;
  beforeAll(async () => {
    database = await isolatedPostgres();
  }, 20_000);
  afterAll(async () => {
    await database?.close();
  });

  async function fixture(options?: {
    proxies?: NodeJS.ProcessEnv;
    failMail?: boolean;
    limits?: typeof defaultAccessLimits;
  }) {
    const { db } = database;
    await db.delete(participantRateLimits);
    const login = randomUUID();
    const poolId = await provisionTestPool(db, login);
    const foreignLogin = randomUUID();
    const otherPool = await provisionTestPool(db, foreignLogin);
    const [person, other, inactive, noEmail] = await db
      .insert(participants)
      .values([
        { poolId, name: 'Pessoa fictícia', email },
        { poolId, name: 'Outra pessoa', email: otherEmail },
        { poolId, name: 'Pessoa inativa', email: 'inativa@example.test', status: 'inactive' },
        { poolId, name: 'Sem e-mail' },
        { poolId: otherPool, name: 'Outro bolão', email },
        { poolId: otherPool, name: 'Exclusivo de outro bolão', email: 'isolado@example.test' },
      ])
      .returning();
    const simulated = simulatedMailer();
    const send = options?.failMail
      ? vi.fn(async () => {
          throw new Error('dado sensível fictício');
        })
      : simulated.mailer.send;
    const server = buildServer({
      db,
      origin,
      secure: true,
      proxyPolicy: loadProxyPolicy(options?.proxies ?? {}),
      participantAuth: {
        poolId,
        secret: randomBytes(32),
        mailer: { send },
        limits: options?.limits,
      },
    });
    const post = (url: string, payload?: object, cookie?: string, key?: string, ip?: string) =>
      server.inject({
        method: 'POST',
        url,
        payload,
        remoteAddress: ip,
        headers: { origin, ...(cookie && { cookie }), ...(key && { 'idempotency-key': key }) },
      });
    const get = (url: string, cookie?: string) =>
      server.inject({ url, headers: cookie ? { cookie } : {} });
    const issue = (address = email, ip?: string) =>
      post('/api/participant/request-code', { email: address }, undefined, undefined, ip);
    const verify = (code: string, address = email) =>
      post('/api/participant/verify-code', { email: address, code });
    const session = (cookie: string) => get('/api/participant/session', cookie);
    const resetCooldown = () =>
      db
        .update(participantRateLimits)
        .set({ expiresAt: stale })
        .where(sql`${participantRateLimits.expiresAt} < now() + interval '2 minutes'`);
    async function authenticate(address = email) {
      await resetCooldown();
      expect((await issue(address)).statusCode).toBe(202);
      const result = await verify(simulated.code(address), address);
      expect(result.statusCode, result.body).toBe(204);
      return cookieFrom(result.headers);
    }
    const adminLogin = async (name = login) => {
      const response = await post('/api/auth/login', { login: name, password });
      expect(response.statusCode).toBe(204);
      return cookieFrom(response.headers);
    };
    const execute = async (operation: Operation, admin: string) => {
      const preview = await post('/api/bolao/preview', operation, admin);
      expect(preview.statusCode, preview.body).toBe(200);
      const { token, operation: validated } = preview.json<Preview>();
      expect(
        (await post('/api/bolao/confirm', { token, operation: validated }, admin, randomUUID()))
          .statusCode,
      ).toBe(200);
    };
    return {
      db,
      server,
      person,
      other,
      inactive,
      noEmail,
      simulated,
      send,
      post,
      get,
      issue,
      verify,
      session,
      authenticate,
      resetCooldown,
      adminLogin,
      foreignLogin,
      execute,
    };
  }

  it('usa respostas genéricas para e-mails desconhecidos, inativos, de outro bolão ou inválidos', async () => {
    const f = await fixture();
    try {
      const start = performance.now();
      const accepted = await f.issue('  PESSOA.FICTICIA+UM@Example.TEST ');
      expect(performance.now() - start).toBeGreaterThanOrEqual(130);
      expect(accepted.statusCode).toBe(202);
      expect(accepted.headers['cache-control']).toBe('no-store');
      expect(accepted.json()).toEqual({ code: 'accepted' });
      const code = f.simulated.code(email);
      expect(accepted.body).not.toContain(code);
      const [record] = await f.db
        .select()
        .from(participantCodes)
        .where(eq(participantCodes.participantId, f.person.id));
      expect(record.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(record.digest).not.toBe(code);
      for (const address of [
        'não é e-mail',
        'inativa@example.test',
        'isolado@example.test',
        'ausente@example.test',
      ]) {
        const start = performance.now();
        const response = await f.issue(address);
        expect(response.statusCode).toBe(accepted.statusCode);
        expect(response.body).toBe(accepted.body);
        expect(response.headers['set-cookie']).toBeUndefined();
        expect(performance.now() - start).toBeGreaterThanOrEqual(130);
        expect((await f.verify(code, address)).json()).toEqual({ code: 'invalid_code' });
      }
      expect(f.simulated.outbox.map(({ to }) => to)).toEqual([email]);
      const confirmed = await f.verify(code);
      expect(confirmed.statusCode).toBe(204);
      expect(confirmed.headers['set-cookie']).toEqual(
        expect.stringMatching(
          /^__Host-bolao_participant=.+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=2592000; Secure$/,
        ),
      );
      expect(confirmed.body).toBe('');
      expect((await f.verify(code)).statusCode).toBe(401);
      const cookie = cookieFrom(confirmed.headers);
      const rawToken = cookie.split('=')[1];
      const [storedSession] = await f.db
        .select()
        .from(participantSessions)
        .where(eq(participantSessions.participantId, f.person.id));
      expect(storedSession.tokenHash).toBe(createHash('sha256').update(rawToken).digest('hex'));
      expect(JSON.stringify(storedSession)).not.toContain(rawToken);

      expect((await f.session(cookie)).json()).toEqual({
        enabled: true,
        participant: { name: f.person.name, context: expect.stringMatching(/^[a-f0-9]{32}$/) },
      });
      expect((await f.get('/api/auth/session', cookie)).statusCode).toBe(401);
      const renamed = cookie.replace('__Host-bolao_participant=', '__Host-bolao_session=');
      expect((await f.get('/api/auth/session', renamed)).statusCode).toBe(401);
      expect((await f.get('/api/bolao', cookie)).statusCode).toBe(401);
      const admin = await f.adminLogin();
      expect((await f.session(admin)).json().participant).toBeNull();
      const foreign = await f.adminLogin(f.foreignLogin);
      expect(
        (await f.get('/api/bolao/participants/' + f.person.id + '/access', foreign)).statusCode,
      ).toBe(404);
      expect(
        (
          await f.server.inject({
            method: 'POST',
            url: '/api/participant/logout',
            headers: { cookie },
          })
        ).statusCode,
      ).toBe(403);
    } finally {
      await f.server.close();
    }
  });

  it('bloqueia reenvio precoce e impõe orçamento de tentativas mesmo após trocar o código', async () => {
    const f = await fixture();
    try {
      await f.issue();
      const first = f.simulated.code(email);
      await f.issue();
      expect(f.simulated.outbox).toHaveLength(1);
      await f.resetCooldown();
      await f.issue();
      const second = f.simulated.code(email);
      expect(second).not.toBe(first);
      const wrong = second === '000000' ? '000001' : '000000';
      expect((await f.verify(first)).statusCode).toBe(401);
      for (let attempt = 0; attempt < 4; attempt++)
        expect((await f.verify(wrong)).statusCode).toBe(401);
      expect((await f.verify(second)).statusCode).toBe(401);
      await f.resetCooldown();
      await f.issue();
      expect((await f.verify(f.simulated.code(email))).statusCode).toBe(401);
    } finally {
      await f.server.close();
    }
  });

  it('impõe cinco tentativas por código mesmo com limite horário maior', async () => {
    const f = await fixture({ limits: { ...defaultAccessLimits, verifyEmail: 10 } });
    try {
      await f.issue();
      const code = f.simulated.code(email);
      const wrong = code === '000000' ? '000001' : '000000';
      for (let attempt = 0; attempt < 5; attempt++)
        expect((await f.verify(wrong)).statusCode).toBe(401);
      const [record] = await f.db
        .select()
        .from(participantCodes)
        .where(eq(participantCodes.participantId, f.person.id));
      expect(record.attempts).toBe(5);
      expect((await f.verify(code)).statusCode).toBe(401);
    } finally {
      await f.server.close();
    }
  });

  it('expira códigos, consome uma única vez sob concorrência e mantém dispositivos independentes', async () => {
    const f = await fixture();
    try {
      await f.issue();
      const expired = f.simulated.code(email);
      await f.db
        .update(participantCodes)
        .set({ expiresAt: stale })
        .where(eq(participantCodes.participantId, f.person.id));
      expect((await f.verify(expired)).statusCode).toBe(401);
      await f.resetCooldown();
      await f.issue();
      const code = f.simulated.code(email);
      const concurrent = await Promise.all([f.verify(code), f.verify(code)]);
      expect(concurrent.map(({ statusCode }) => statusCode).sort()).toEqual([204, 401]);
      const first = cookieFrom(concurrent.find(({ statusCode }) => statusCode === 204)!.headers);
      const second = await f.authenticate();
      const isolated = await f.authenticate(otherEmail);
      const rows = await f.db
        .select()
        .from(participantSessions)
        .where(eq(participantSessions.participantId, f.person.id));
      expect(rows).toHaveLength(2);
      expect(
        rows.every((row) => row.expiresAt.getTime() - row.createdAt.getTime() === 30 * 86400_000),
      ).toBe(true);
      expect(
        rows.every((row) => !first.includes(row.tokenHash) && !second.includes(row.tokenHash)),
      ).toBe(true);
      const admin = await f.adminLogin();
      const access = () => f.get('/api/bolao/participants/' + f.person.id + '/access', admin);
      expect((await access()).json()).toEqual({
        enabled: true,
        sessions: 2,
        lastAccessAt: expect.any(String),
      });
      expect((await f.post('/api/participant/logout', undefined, first)).statusCode).toBe(204);
      expect((await f.session(first)).json().participant).toBeNull();
      expect((await f.session(second)).json().participant.name).toBe(f.person.name);
      expect((await f.session(isolated)).json().participant.name).toBe(f.other.name);
      await f.db
        .update(participantSessions)
        .set({ expiresAt: stale })
        .where(eq(participantSessions.participantId, f.person.id));
      expect((await f.session(second)).json().participant).toBeNull();
      expect((await access()).json().sessions).toBe(0);
    } finally {
      await f.server.close();
    }
  });

  it('revoga sessões e códigos no cadastro e por ação administrativa auditada', async () => {
    const f = await fixture();
    try {
      const admin = await f.adminLogin();
      const id = f.person.id;
      const name = f.person.name;
      const session1 = await f.authenticate();
      await f.resetCooldown();
      await f.issue();
      const pending = f.simulated.code(email);
      const revokeUrl = '/api/bolao/participants/' + id + '/access/revoke';
      expect((await f.post(revokeUrl, undefined, session1, randomUUID())).statusCode).toBe(401);
      const key = randomUUID();
      expect((await f.post(revokeUrl, undefined, admin, key)).statusCode).toBe(204);
      expect((await f.post(revokeUrl, undefined, admin, key)).statusCode).toBe(204);
      expect((await f.session(session1)).json().participant).toBeNull();
      expect((await f.verify(pending)).statusCode).toBe(401);
      const audit = (await f.get('/api/bolao/audit', admin)).json();
      expect(
        audit.events.filter((event: { kind: string }) => event.kind === 'revokeParticipantAccess'),
      ).toHaveLength(1);
      expect(JSON.stringify(audit)).not.toContain(pending);
      const session2 = await f.authenticate();
      await f.execute({ type: 'setActive', id, active: false }, admin);
      expect((await f.session(session2)).json().participant).toBeNull();
      await f.execute({ type: 'setActive', id, active: true }, admin);
      expect((await f.session(session2)).json().participant).toBeNull();
      const session3 = await f.authenticate();
      const newEmail = 'novo@example.test';
      await f.execute({ type: 'editPerson', id, name, email: newEmail }, admin);
      expect((await f.session(session3)).json().participant).toBeNull();
      const session4 = await f.authenticate(newEmail);
      await f.resetCooldown();
      await f.issue(newEmail);
      const pendingNew = f.simulated.code(newEmail);
      await f.execute({ type: 'editPerson', id, name, email: '' }, admin);
      expect((await f.session(session4)).json().participant).toBeNull();
      expect((await f.verify(pendingNew, newEmail)).statusCode).toBe(401);
      await f.execute({ type: 'editPerson', id, name, email: newEmail }, admin);
      expect((await f.verify(pendingNew, newEmail)).statusCode).toBe(401);
    } finally {
      await f.server.close();
    }
  });

  it('limita o volume em 24 horas inclusive quando o primeiro endereço é desconhecido', async () => {
    const f = await fixture({ limits: { ...defaultAccessLimits, sendDaily: 1 } });
    try {
      const promised = await f.issue('ausente@example.test');
      const limited = await f.issue(email);
      expect([limited.statusCode, limited.body]).toEqual([promised.statusCode, promised.body]);
      expect(f.simulated.outbox).toEqual([]);
      await f.db.update(participantRateLimits).set({ expiresAt: stale });
      await f.issue(email);
      expect(f.simulated.outbox).toHaveLength(1);
    } finally {
      await f.server.close();
    }
  });

  it('preserva a administração e responde genericamente sob contenção das solicitações públicas', async () => {
    const f = await fixture();
    try {
      const admin = await f.adminLogin();
      await f.db.transaction(async (tx) => {
        await tx.execute(sql`lock table participant_rate_limits in access exclusive mode`);
        const responses = await Promise.all([
          f.issue(email),
          f.issue(otherEmail),
          f.issue('ausente@example.test'),
          f.verify('000000'),
          f.get('/api/bolao', admin),
        ]);
        expect(responses.slice(0, 3).map((r) => r.statusCode)).toEqual([202, 202, 202]);
        expect(responses[3].statusCode).toBe(401);
        expect(responses[4].statusCode).toBe(200);
      });
      expect(f.simulated.outbox).toEqual([]);
      await f.issue(email);
      expect(f.simulated.outbox).toHaveLength(1);
    } finally {
      await f.server.close();
    }
  });

  it('inativação concorrente com verificação e reenvio encerra todo acesso', async () => {
    const f = await fixture();
    try {
      const admin = await f.adminLogin();
      const previous = await f.authenticate();
      await f.resetCooldown();
      await f.issue();
      const code = f.simulated.code(email);
      const requested = { type: 'setActive', id: f.person.id, active: false };
      const preview = (await f.post('/api/bolao/preview', requested, admin)).json<Preview>();
      await f.resetCooldown();
      const [verification, , change] = await Promise.all([
        f.verify(code),
        f.issue(),
        f.post(
          '/api/bolao/confirm',
          { operation: preview.operation, token: preview.token },
          admin,
          randomUUID(),
        ),
      ]);
      expect(change.statusCode).toBe(200);
      expect([204, 401]).toContain(verification.statusCode);
      if (verification.statusCode === 204)
        expect((await f.session(cookieFrom(verification.headers))).json().participant).toBeNull();
      expect((await f.session(previous)).json().participant).toBeNull();
      expect(
        await f.db
          .select()
          .from(participantCodes)
          .where(eq(participantCodes.participantId, f.person.id)),
      ).toEqual([]);
    } finally {
      await f.server.close();
    }
  });

  it('limita IP e total e mantém a administração disponível após falha de envio', async () => {
    const f = await fixture({
      failMail: true,
      limits: { ...defaultAccessLimits, sendIp: 1, sendGlobal: 3 },
    });
    try {
      const warning = vi.spyOn(f.server.log, 'warn');
      expect((await f.issue()).json()).toEqual({ code: 'accepted' });
      expect((await f.issue(otherEmail)).statusCode).toBe(202);
      expect((await f.issue('inativa@example.test', '192.0.2.2')).statusCode).toBe(202);
      expect((await f.issue(otherEmail, '192.0.2.3')).statusCode).toBe(202);
      expect(f.send).toHaveBeenCalledTimes(1);
      expect(warning).toHaveBeenCalledWith(
        { reason: 'unavailable' },
        'participant email delivery failed',
      );
      expect(JSON.stringify(warning.mock.calls)).not.toContain('dado sensível fictício');
      expect(JSON.stringify(warning.mock.calls)).not.toContain(email);
      expect((await f.get('/api/bolao', await f.adminLogin())).statusCode).toBe(200);
    } finally {
      await f.server.close();
    }
  });
  const peer = '192.0.2.3';
  const a = '198.51.100.1';
  const b = '198.51.100.2';
  const proxies = { TRUSTED_PROXIES: peer };
  function via(server: ReturnType<typeof buildServer>, ip: string, cf?: string | string[]) {
    const post = (url: string, payload: object) =>
      server.inject({
        method: 'POST',
        url,
        remoteAddress: peer,
        headers: {
          origin,
          'x-forwarded-for': ip,
          ...(cf !== undefined && { 'cf-connecting-ip': cf }),
        },
        payload,
      });
    return {
      login: () => post('/api/auth/login', {}),
      issue: (address = email) => post('/api/participant/request-code', { email: address }),
      verify: (code: string, address = email) =>
        post('/api/participant/verify-code', { email: address, code }),
    };
  }

  it('V04/V05/V08/V10/V15 separa clientes e administração, preserva NAT e respostas genéricas', async () => {
    const f = await fixture({ proxies, limits: { ...defaultAccessLimits, sendIp: 1 } });
    const first = via(f.server, a);
    const second = via(f.server, b);
    const info = vi.fn();
    f.server.addHook('onRequest', async (request) => {
      request.log.info = info;
    });
    try {
      for (let i = 0; i < 5; i++) expect((await first.login()).statusCode).toBe(400);
      const blocked = await via(f.server, b + ', ' + a).login();
      expect(blocked.statusCode).toBe(429);
      expect(blocked.headers['retry-after']).toBe('60');
      expect((await second.login()).statusCode).toBe(400);
      const sent = await first.issue();
      const limited = await via(f.server, '::ffff:' + a).issue(otherEmail);
      expect([sent.statusCode, limited.statusCode]).toEqual([202, 202]);
      expect(sent.json()).toEqual({ code: 'accepted' });
      expect(limited.body).toBe(sent.body);
      expect(f.simulated.outbox).toHaveLength(1);
      expect((await first.verify(f.simulated.code(email))).statusCode).toBe(204);
      await second.issue(otherEmail);
      expect(f.simulated.outbox).toHaveLength(2);
      expect(info).toHaveBeenCalled();
      for (const call of info.mock.calls) {
        expect(call).toEqual([
          { status: expect.any(Number), durationMs: expect.any(Number) },
          'request completed',
        ]);
      }
    } finally {
      await f.server.close();
    }
  });

  it('V09/V12 separa verificação por origem e recupera a cota após expiração', async () => {
    const f = await fixture({ proxies, limits: { ...defaultAccessLimits, verifyIp: 1 } });
    try {
      const first = via(f.server, a);
      const second = via(f.server, b);
      const denied = await first.verify('123456');
      await first.issue();
      const code = f.simulated.code(email);
      const limited = await first.verify(code);
      expect(limited.statusCode).toBe(401);
      expect(limited.body).toBe(denied.body);
      expect((await second.verify(code)).statusCode).toBe(204);
      await first.issue(otherEmail);
      await f.db.update(participantRateLimits).set({ expiresAt: stale });
      expect((await first.verify(f.simulated.code(otherEmail), otherEmail)).statusCode).toBe(204);
    } finally {
      await f.server.close();
    }
  });

  it('V11 mantém cotas globais entre origens distintas', async () => {
    const f = await fixture({
      proxies,
      limits: { ...defaultAccessLimits, sendGlobal: 1, verifyGlobal: 1 },
    });
    try {
      const first = via(f.server, a);
      const second = via(f.server, b);
      await first.issue();
      await second.issue(otherEmail);
      expect(f.simulated.outbox).toHaveLength(1);
      await second.verify('123456', otherEmail);
      expect((await first.verify(f.simulated.code(email))).statusCode).toBe(401);
    } finally {
      await f.server.close();
    }
  });

  it('V14 mantém resolução administrativa sem participantes e isola confiança legada', async () => {
    for (const shared of [true, false]) {
      const server = buildServer({
        db: database.db,
        origin,
        secure: true,
        proxyPolicy: loadProxyPolicy(shared ? proxies : { PARTICIPANT_AUTH_TRUSTED_PROXIES: peer }),
      });
      const now = Date.now();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
      try {
        for (let i = 0; i < 5; i++) expect((await via(server, a).login()).statusCode).toBe(400);
        expect((await via(server, a).login()).statusCode).toBe(429);
        expect((await via(server, b).login()).statusCode).toBe(shared ? 400 : 429);
        clock.mockReturnValue(now + 60001);
        expect((await via(server, a).login()).statusCode).toBe(400);
      } finally {
        clock.mockRestore();
        await server.close();
      }
    }
  });
  const render = { RENDER_TRUST_CF_CONNECTING_IP: '1' };
  it('Render isola clientes e cotas de login, solicitação e verificação, ignorando XFF', async () => {
    const f = await fixture({
      proxies: render,
      limits: { ...defaultAccessLimits, sendIp: 1, verifyIp: 1 },
    });
    try {
      const first = via(f.server, b, a);
      const same = via(f.server, a, '::ffff:' + a);
      const second = via(f.server, b, '2001:db8::2');
      for (let i = 0; i < 5; i++) expect((await first.login()).statusCode).toBe(400);
      expect((await same.login()).statusCode).toBe(429);
      expect((await second.login()).statusCode).toBe(400);
      expect((await first.issue()).statusCode).toBe(202);
      expect((await same.issue(otherEmail)).statusCode).toBe(202);
      expect(f.simulated.outbox).toHaveLength(1);
      await second.issue(otherEmail);
      expect(f.simulated.outbox).toHaveLength(2);
      expect((await first.verify(f.simulated.code(email))).statusCode).toBe(204);
      const code = f.simulated.code(otherEmail);
      expect((await same.verify(code, otherEmail)).statusCode).toBe(401);
      expect((await second.verify(code, otherEmail)).statusCode).toBe(204);
    } finally {
      await f.server.close();
    }
  });

  it('Render mantém saúde sem cabeçalho e usa a conexão para valores ausentes, duplicados ou inválidos', async () => {
    const f = await fixture({ proxies: render, limits: { ...defaultAccessLimits, sendIp: 1 } });
    try {
      for (let i = 0; i < 6; i++) {
        const result = await f.server.inject({ url: '/api/health', remoteAddress: peer });
        expect(result.statusCode).toBe(200);
        expect(result.json()).toEqual({ status: 'ok' });
      }
      expect(await f.db.select().from(participantRateLimits)).toHaveLength(0);
      for (const value of [undefined, 'invalid', [a, b], a + ', ' + b, 'fe80::1%en0'])
        expect((await via(f.server, a, value).login()).statusCode).toBe(400);
      expect((await via(f.server, b).login()).statusCode).toBe(429);
      expect((await via(f.server, b, [a, a]).login()).statusCode).toBe(429);
      await via(f.server, a).issue();
      await via(f.server, b, 'invalid').issue(otherEmail);
      expect(f.simulated.outbox).toHaveLength(1);
      expect((await f.server.inject({ url: '/api/health', remoteAddress: peer })).statusCode).toBe(
        200,
      );
    } finally {
      await f.server.close();
    }
  });

  it('ignora CF-Connecting-IP por padrão e preserva os limites de participantes', async () => {
    expect(defaultAccessLimits).toEqual({
      sendEmail: 4,
      sendIp: 20,
      sendGlobal: 120,
      sendDaily: 200,
      verifyEmail: 5,
      verifyIp: 60,
      verifyGlobal: 360,
    });
    const f = await fixture();
    try {
      for (let i = 0; i < 5; i++) expect((await via(f.server, a, a).login()).statusCode).toBe(400);
      expect((await via(f.server, b, b).login()).statusCode).toBe(429);
    } finally {
      await f.server.close();
    }
  });
});
