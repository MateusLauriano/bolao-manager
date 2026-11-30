import { BlockList, isIP } from 'node:net';
import { z } from 'zod';
import { gmailMailer } from '../mail/gmail.js';
import { defaultAccessLimits, type ParticipantAuth } from '../security/participant-access.js';

export function trustedClientIp(cidrs: string) {
  const trusted = new BlockList();
  for (const cidr of cidrs
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)) {
    const [ip, prefix, extra] = cidr.split('/');
    const version = isIP(ip);
    if (
      !version ||
      ip.includes('%') ||
      extra !== undefined ||
      (prefix !== undefined && !/^\d+$/.test(prefix))
    )
      throw new Error('Invalid proxy network');
    const family = version === 4 ? 'ipv4' : 'ipv6';
    if (prefix === undefined) trusted.addAddress(ip, family);
    else {
      if (Number(prefix) === 0) throw new Error('Proxy network too broad');
      trusted.addSubnet(ip, Number(prefix), family);
    }
  }
  return (peer: string, forwarded: string | string[] | undefined) => {
    peer = peer.split('%')[0];
    if (typeof forwarded !== 'string' || forwarded.length > 1024) return peer;
    const chain = forwarded.split(',').map((item) => item.trim());
    if (chain.some((hop) => !isIP(hop) || hop.includes('%'))) return peer;
    chain.push(peer);
    while (chain.length > 1) {
      const hop = chain.at(-1)!;
      const version = isIP(hop);
      if (!version || !trusted.check(hop, version === 4 ? 'ipv4' : 'ipv6')) break;
      chain.pop();
    }
    const ip = chain.at(-1)!;
    if (isIP(ip) !== 6) return ip;
    const canonical = new URL('http://[' + ip + ']').hostname.slice(1, -1);
    const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
    if (!mapped) return canonical;
    const high = Number.parseInt(mapped[1], 16);
    const low = Number.parseInt(mapped[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
  };
}

export function loadParticipantAuth(env: NodeJS.ProcessEnv): ParticipantAuth | undefined {
  if (env.PARTICIPANT_AUTH_ENABLED !== '1') return;
  const values = z
    .object({
      PARTICIPANT_AUTH_POOL_ID: z.uuid(),
      PARTICIPANT_AUTH_SECRET: z.string().regex(/^[0-9a-fA-F]{64}$/),
      GMAIL_CLIENT_ID: z.string().min(1),
      GMAIL_CLIENT_SECRET: z.string().min(1),
      GMAIL_REFRESH_TOKEN: z.string().min(1),
      GMAIL_FROM: z.email(),
    })
    .safeParse(env);
  if (!values.success) return;
  const limits = { ...defaultAccessLimits };
  for (const [key, name] of [
    ['sendEmail', 'SEND_EMAIL'],
    ['sendIp', 'SEND_IP'],
    ['sendGlobal', 'SEND_GLOBAL'],
    ['sendDaily', 'SEND_DAILY'],
    ['verifyEmail', 'VERIFY_EMAIL'],
    ['verifyIp', 'VERIFY_IP'],
    ['verifyGlobal', 'VERIFY_GLOBAL'],
  ] as const) {
    const value = env['PARTICIPANT_AUTH_LIMIT_' + name];
    if (value === undefined) continue;
    const limit = Number(value);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10_000) return;
    limits[key] = limit;
  }
  const configuration = values.data;
  try {
    return {
      secret: Buffer.from(configuration.PARTICIPANT_AUTH_SECRET, 'hex'),
      poolId: configuration.PARTICIPANT_AUTH_POOL_ID.toLowerCase(),
      limits,
      clientIp: trustedClientIp(env.PARTICIPANT_AUTH_TRUSTED_PROXIES ?? ''),
      mailer: gmailMailer({
        clientId: configuration.GMAIL_CLIENT_ID,
        clientSecret: configuration.GMAIL_CLIENT_SECRET,
        refreshToken: configuration.GMAIL_REFRESH_TOKEN,
        from: configuration.GMAIL_FROM,
      }),
    };
  } catch {
    return;
  }
}
