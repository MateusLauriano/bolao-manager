import { randomBytes } from 'node:crypto';
import { z } from 'zod';

import { MailFailure, type Mail, type Mailer } from './mailer.js';

const scope = 'https://www.googleapis.com/auth/gmail.send';
const tokenResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  scope: z.string().optional(),
});

function mime(from: string, message: Mail) {
  const boundary = randomBytes(18).toString('hex');
  const base64 = (value: string) => Buffer.from(value).toString('base64');
  const part = (type: string, body: string) => [
    '--' + boundary,
    `Content-Type: text/${type}; charset=UTF-8`,
    'Content-Transfer-Encoding: base64',
    '',
    base64(body)
      .match(/.{1,76}/g)
      ?.join('\r\n') ?? '',
  ];
  return Buffer.from(
    [
      `From: =?UTF-8?B?${base64('Controle de Bolão')}?= <${z.email().parse(from)}>`,
      'Date: ' + new Date().toUTCString(),
      'To: ' + z.email().parse(message.to),
      `Subject: =?UTF-8?B?${base64(message.subject)}?=`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      ...part('plain', message.text),
      ...part('html', message.html),
      '--' + boundary + '--',
      '',
    ].join('\r\n'),
  ).toString('base64url');
}

export function gmailMailer(
  config: { clientId: string; clientSecret: string; refreshToken: string; from: string },
  request = fetch,
): Mailer {
  let cached: { token: string; expires: number } | undefined;
  let refreshing: Promise<string> | undefined;

  async function refresh() {
    const response = await request('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
      }),
    });
    if (!response.ok)
      throw new MailFailure(
        response.status === 400 || response.status === 401
          ? 'authorization'
          : response.status === 429
            ? 'quota'
            : 'unavailable',
      );
    const parsed = tokenResponse.safeParse(await response.json());
    if (!parsed.success || (parsed.data.scope !== undefined && parsed.data.scope !== scope))
      throw new MailFailure('authorization');
    cached = {
      token: parsed.data.access_token,
      expires: Date.now() + parsed.data.expires_in * 1000,
    };
    return cached.token;
  }

  return {
    async send(message) {
      try {
        const token =
          cached && cached.expires > Date.now() + 60_000
            ? cached.token
            : await (refreshing ??= refresh().finally(() => {
                refreshing = undefined;
              }));
        const response = await request(
          'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
          {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
            body: JSON.stringify({ raw: mime(config.from, message) }),
          },
        );
        await response.body?.cancel();
        if (response.status === 401) {
          if (cached?.token === token) cached = undefined;
          throw new MailFailure('authorization');
        }
        if (!response.ok)
          throw new MailFailure(
            response.status === 429 || response.status === 403 ? 'quota' : 'unavailable',
          );
      } catch (error) {
        throw error instanceof MailFailure ? error : new MailFailure('unavailable');
      }
    },
  };
}
