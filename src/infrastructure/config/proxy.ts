import { BlockList, isIP } from 'node:net';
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
    peer = direct(peer);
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
    return normalize(ip);
  };
}

function direct(peer: string) {
  return normalize(peer.split('%')[0]);
}

function normalize(ip: string) {
  if (isIP(ip) !== 6) return ip;
  const canonical = new URL('http://[' + ip + ']').hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

// Only for public onrender.com ingress on Free. Reassess before changing
// plan, domain or topology: private callers bypass Cloudflare's validation.
function renderClientIp(peer: string, value: string | string[] | undefined) {
  // Node joins duplicate custom headers with commas, which isIP rejects.
  if (typeof value !== 'string' || value.includes('%') || !isIP(value)) return direct(peer);
  return normalize(value);
}

export function loadProxyPolicy(env: NodeJS.ProcessEnv) {
  const header = 'x-forwarded-for';
  try {
    const parse = (value: string | undefined) => {
      if (!value?.trim()) return '';
      const entries = value.split(',').map((entry) => entry.trim());
      if (entries.includes('')) throw new Error('Invalid proxy list');
      return [...new Set(entries)].sort().join(',');
    };
    const shared = parse(env.TRUSTED_PROXIES);
    const legacy = parse(env.PARTICIPANT_AUTH_TRUSTED_PROXIES);
    const render = env.RENDER_TRUST_CF_CONNECTING_IP ?? '0';
    if (render === '1' && !shared && !legacy)
      return {
        header: 'cf-connecting-ip',
        admin: renderClientIp,
        participant: renderClientIp,
        invalid: false,
      };
    if (render !== '0') throw new Error('Invalid or conflicting Render proxy configuration');
    // An explicitly empty shared list must never reactivate a legacy network.
    if (env.TRUSTED_PROXIES !== undefined && legacy && shared !== legacy)
      throw new Error('Conflicting proxy lists');
    const admin = shared ? trustedClientIp(shared) : direct;
    const participant = !shared && legacy ? trustedClientIp(legacy) : admin;
    return { header, admin, participant, invalid: false };
  } catch {
    return { header, admin: direct, participant: direct, invalid: true };
  }
}
