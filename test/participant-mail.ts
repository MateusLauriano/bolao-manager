import type { Mail, Mailer } from '../src/infrastructure/mail/mailer.js';

export function simulatedMailer() {
  const outbox: Mail[] = [];
  const mailer: Mailer = {
    async send(message) {
      outbox.push(message);
    },
  };
  return {
    mailer,
    outbox,
    code(email: string) {
      const message = outbox.findLast((item) => item.to === email);
      const code = /Seu código de acesso: (\d{3}) (\d{3})/.exec(message?.text ?? '');
      if (!code) throw new Error('Nenhum código no provedor simulado.');
      return code[1] + code[2];
    },
  };
}
