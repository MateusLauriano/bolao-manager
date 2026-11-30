import type { Mail } from './mailer.js';

export function accessCodeMail(to: string, digits: string): Mail {
  const subject = 'Seu código de acesso ao Controle de Bolão';
  const code = digits.slice(0, 3) + ' ' + digits.slice(3);
  const intro = 'Utilize o código abaixo para acessar sua conta no Controle de Bolão.';
  const validity = 'Válido por 5 minutos.';
  const warning = 'Não compartilhe este código com outras pessoas.';
  const ignore = 'Se você não solicitou este acesso, ignore esta mensagem.';
  return {
    to,
    subject,
    text: [
      'Olá!',
      intro,
      'Seu código de acesso: ' + code,
      validity,
      warning,
      ignore,
      'Controle de Bolão',
    ].join('\n\n'),
    html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#15392f"><h1 style="font-size:22px">${subject}</h1><p>Olá!</p><p>${intro}</p><div style="background:#eef5ef;padding:20px;text-align:center"><p>Seu código de acesso</p><strong style="font-size:28px">${code}</strong><p>${validity}</p></div><p>${warning}</p><p>${ignore}</p><p><strong>Controle de Bolão</strong></p></body></html>`,
  };
}
