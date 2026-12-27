import { expect, it } from 'vitest';
import type { Game } from './bolao';
import { whatsappMessage } from './whatsapp';

it('formata o exemplo do MVP e ordena sorteios e cobranças com desempate estável', () => {
  const game: Game = {
    id: 'a',
    status: 'Em andamento',
    description: 'Mega Sena - 3088',
    draw: '2026-11-17',
    created: '2026-11-10',
    prize: 3_400_000_000,
    contribution: 450,
    members: Array.from({ length: 38 }, (_, i) => String(i)),
  };
  const people = [
    { id: '2', name: 'Emanuel Fictício', balance: -1502n },
    { id: '1', name: 'Davi Fictício', balance: -450n },
    { id: '3', name: 'Saldo positivo', balance: 1n },
  ];
  const now = new Date('2026-11-16T23:59:00Z');
  const key = 'exemplo@example.test';
  expect(whatsappMessage([game], key, people, now).replaceAll('\u00a0', ' ')).toBe(
    [
      '🍀 Mega Sena - 3088',
      '📅 Sorteio: 17/11/2026',
      '💰 Estimativa: R$ 34.000.000,00',
      '👤 Por pessoa: R$ 871.794,87',
      '💵 Contribuição: R$ 4,50',
      '',
      '⚠️ PIX: exemplo@example.test ⚠️',
      '',
      '📋 Situação dos pagamentos:',
      '❌ Davi Fictício: R$ -4,50',
      '❌ Emanuel Fictício: R$ -15,02',
      '',
      'Consulte seu saldo e extrato no aplicativo: https://bolao-manager.onrender.com',
    ].join('\n'),
  );
  const message = whatsappMessage(
    [
      { ...game, id: 'b', description: 'Empate', status: 'Finalizado' },
      { ...game, id: 'c', description: 'Antecipado', draw: '2026-11-16', status: 'Baixado' },
      { ...game, id: 'e', description: 'Passado', draw: '2026-11-15' },
      { ...game, id: 'd', description: 'Encerrado', status: 'Cancelado' },
      game,
    ],
    key,
    [],
    now,
  );
  expect(message.match(/🍀 .+/g)).toEqual(['🍀 Antecipado', '🍀 Mega Sena - 3088', '🍀 Empate']);
  expect(
    message.endsWith(
      'Sem pendências.\n\nConsulte seu saldo e extrato no aplicativo: https://bolao-manager.onrender.com',
    ),
  ).toBe(true);
  expect(whatsappMessage([], '', people, now)).toMatch(
    /^⚠️ PIX: Não configurado.*\n\n📋 Situação dos pagamentos:/,
  );
});
