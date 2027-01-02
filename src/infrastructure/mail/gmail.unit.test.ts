import { describe, expect, it, vi } from 'vitest';
import { accessCodeMail } from './access-code';
import { gmailMailer } from './gmail';
import { trustedClientIp } from '../config/proxy';
import { loadParticipantAuth } from '../config/participant-auth';

const config = {
  clientId: 'ficticio',
  clientSecret: 'ficticio',
  refreshToken: 'ficticio',
  from: 'app@example.test',
};
const scope = 'https://www.googleapis.com/auth/gmail.send';

describe('Gmail e configuração de acesso', () => {
  it('gera HTML e texto, renova o token expirado e serializa MIME', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'primeiro', expires_in: 1, scope }))
      .mockResolvedValueOnce(Response.json({ id: 'ficticio' }))
      .mockResolvedValueOnce(Response.json({ access_token: 'segundo', expires_in: 3600, scope }))
      .mockResolvedValueOnce(Response.json({ id: 'ficticio' }))
      .mockResolvedValueOnce(Response.json({ id: 'ficticio' }));
    const mailer = gmailMailer(config, request);
    const message = accessCodeMail('pessoa@example.test', '048273');
    expect(message.text).toContain('048 273');
    expect(message.html).toContain('5 minutos');
    await mailer.send(message);
    await mailer.send(message);
    await mailer.send(message);
    expect(request).toHaveBeenCalledTimes(5);
    expect(request.mock.calls[3][1]?.headers).toMatchObject({ authorization: 'Bearer segundo' });
    const mime = Buffer.from(
      JSON.parse(String(request.mock.calls[1][1]?.body)).raw,
      'base64url',
    ).toString();
    expect(mime).toContain('To: pessoa@example.test');
    expect(mime).toContain('text/plain; charset=UTF-8');
    expect(mime).toContain('text/html; charset=UTF-8');
  });

  it.each([
    [401, 'authorization'],
    [429, 'quota'],
    [500, 'unavailable'],
  ])('não repete envio após HTTP %s', async (status, reason) => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'ficticio', expires_in: 3600, scope }))
      .mockResolvedValueOnce(new Response('', { status }));
    await expect(
      gmailMailer(config, request).send(accessCodeMail('a@example.test', '123456')),
    ).rejects.toMatchObject({ reason });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('ignora cabeçalhos de origens não confiáveis e lê a cadeia a partir do proxy', () => {
    const ip = trustedClientIp('127.0.0.1,10.1.0.0/24');
    expect(ip('192.0.2.1', '198.51.100.2')).toBe('192.0.2.1');
    expect(ip('127.0.0.1', '198.51.100.2, 192.0.2.9, 10.1.0.1')).toBe('192.0.2.9');
    expect(ip('127.0.0.1', 'inválido')).toBe('127.0.0.1');
    expect(loadParticipantAuth({ PARTICIPANT_AUTH_ENABLED: '1' })).toBeUndefined();
  });
});
