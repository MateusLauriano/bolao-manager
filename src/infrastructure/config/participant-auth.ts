import { z } from 'zod';
import { gmailMailer } from '../mail/gmail.js';
import { defaultAccessLimits, type ParticipantAuth } from '../security/participant-access.js';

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
