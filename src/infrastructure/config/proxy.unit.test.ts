import { it, expect } from 'vitest';
import { loadProxyPolicy } from './proxy';

const peer = '192.0.2.1';
const client = '198.51.100.2';
const shared = { TRUSTED_PROXIES: peer };
const legacy = { PARTICIPANT_AUTH_TRUSTED_PROXIES: peer };
const { admin: resolve } = loadProxyPolicy(shared);

it('V01/V02 mantém a conexão direta sem confiança explícita e ignora origem não confiável', () => {
  for (const ip of Object.values(loadProxyPolicy({})).filter((x) => typeof x === 'function')) {
    expect(ip(peer, undefined)).toBe(peer);
    expect(ip(peer, client)).toBe(peer);
  }
  expect(resolve(client, peer)).toBe(client);
});
it('V03 percorre só o sufixo confiável mesmo com prefixo fornecido pelo cliente', () => {
  const policy = loadProxyPolicy({ TRUSTED_PROXIES: peer + ',2001:db8::/64' });
  expect(policy.admin(peer, '203.0.113.8, ' + client + ', 2001:db8::7')).toBe(client);
  expect(policy.participant).toBe(policy.admin);
});
it('V06 ignora campos ausentes, múltiplos, inválidos ou grandes', () => {
  for (const value of [
    undefined,
    [client, peer],
    '',
    client + ',',
    'inválido, ' + client,
    'fe80::1%lo0',
    ' '.repeat(1024) + client,
  ])
    expect(resolve(peer, value)).toBe(peer);
});
it('V07 normaliza IPv6 e IPv4 mapeado inclusive no retorno direto', () => {
  for (const ip of ['::ffff:198.51.100.2', '::FFFF:c633:6402', client]) {
    expect(resolve(ip, undefined)).toBe(client);
    expect(resolve('::ffff:' + peer, ip)).toBe(client);
  }
  expect(resolve('2001:0DB8:0::1', '')).toBe('2001:db8::1');
  expect(resolve(peer, '2001:0DB8:0::1')).toBe('2001:db8::1');
});
it('V13 mantém o legado isolado e aceita listas equivalentes', () => {
  const policy = loadProxyPolicy(legacy);
  expect(policy.admin(peer, client)).toBe(peer);
  expect(policy.participant(peer, client)).toBe(client);
  const same = loadProxyPolicy({ ...legacy, TRUSTED_PROXIES: ' ' + peer + ',' + peer });
  expect(same.invalid).toBe(false);
  expect(same.admin(peer, client)).toBe(client);
});
it('V13 desativa ambas as listas em caso de conflito ou erro', () => {
  for (const env of [
    { ...legacy, TRUSTED_PROXIES: '' },
    { ...legacy, TRUSTED_PROXIES: client },
    { PARTICIPANT_AUTH_TRUSTED_PROXIES: 'inválido' },
    ...['::/0', '0.0.0.0/0', peer + '/33', peer + ',', peer + '/24/1', '::1/129', '*'].map(
      (TRUSTED_PROXIES) => ({ TRUSTED_PROXIES }),
    ),
  ]) {
    const policy = loadProxyPolicy(env);
    expect(policy.invalid).toBe(true);
    expect(policy.admin(peer, client)).toBe(peer);
    expect(policy.participant(peer, client)).toBe(peer);
  }
});

const render = { RENDER_TRUST_CF_CONNECTING_IP: '1' };
it('Render exige ativação explícita e mantém compatibilidade com o modo anterior', () => {
  for (const env of [{}, { RENDER_TRUST_CF_CONNECTING_IP: '0' }]) {
    const policy = loadProxyPolicy(env);
    expect(policy.invalid).toBe(false);
    expect(policy.admin(peer, client)).toBe(peer);
    expect(policy.participant(peer, client)).toBe(peer);
  }
  const policy = loadProxyPolicy({ ...legacy, RENDER_TRUST_CF_CONNECTING_IP: '0' });
  expect(policy.header).toBe('x-forwarded-for');
  expect(policy.admin(peer, client)).toBe(peer);
  expect(policy.participant(peer, client)).toBe(client);
});

it('Render aceita somente um IP único e normaliza as duas famílias', () => {
  const policy = loadProxyPolicy(render);
  expect(policy.invalid).toBe(false);
  expect(policy.header).toBe('cf-connecting-ip');
  for (const resolveIp of [policy.admin, policy.participant]) {
    expect(resolveIp(peer, client)).toBe(client);
    expect(resolveIp(peer, '::ffff:' + client)).toBe(client);
    expect(resolveIp(peer, '2001:0DB8:0::3')).toBe('2001:db8::3');
    for (const value of [
      undefined,
      '',
      ' ',
      'invalid',
      [client],
      [client, client],
      client + ', ' + client,
      client + ', ' + peer,
      client + ':80',
      client + '/32',
      '[2001:db8::3]',
      'fe80::1%en0',
      ' ' + client,
      '198.51.100.001',
    ]) {
      expect(resolveIp('::ffff:' + peer, value)).toBe(peer);
    }
  }
});

it('Render rejeita opções inválidas e conflito com qualquer lista não vazia', () => {
  for (const env of [
    { ...shared, ...render },
    { ...legacy, ...render },
    { ...shared, ...legacy, ...render },
    { ...shared, RENDER_TRUST_CF_CONNECTING_IP: 'true' },
    { RENDER_TRUST_CF_CONNECTING_IP: '' },
  ]) {
    const policy = loadProxyPolicy(env);
    expect(policy.invalid).toBe(true);
    expect(policy.admin(peer, client)).toBe(peer);
    expect(policy.participant(peer, client)).toBe(peer);
  }
});
