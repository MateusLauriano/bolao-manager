import type { Game } from './bolao.js';
import { moneyCents } from './money.js';
import { displayShare } from './prize.js';
import { upcomingDraws } from './upcoming-draws.js';

const byName = new Intl.Collator('pt-BR', { sensitivity: 'base' }).compare;

export function whatsappMessage(
  games: readonly Game[],
  pix: string,
  people: readonly { id: string; name: string; balance: bigint }[],
  now: Date,
) {
  const draws = upcomingDraws(games, now)
    .sort((a, b) => a.draw.localeCompare(b.draw) || a.id.localeCompare(b.id))
    .map((game) =>
      [
        `🍀 ${game.description}`,
        `📅 Sorteio: ${game.draw.split('-').reverse().join('/')}`,
        `💰 Estimativa: ${moneyCents(BigInt(game.prize))}`,
        `👤 Por pessoa: ${moneyCents(BigInt(displayShare(game.prize, game.members.length)))}`,
        `💵 Contribuição: ${moneyCents(BigInt(game.contribution))}`,
      ].join('\n'),
    );
  const debts = people
    .filter((person) => person.balance < 0n)
    .sort((a, b) => byName(a.name, b.name) || a.id.localeCompare(b.id))
    .map(
      (person) => `❌ ${person.name}: ${moneyCents(person.balance).replace(/^-(R\$\s+)/, '$1-')}`,
    );
  return [
    ...draws,
    `⚠️ PIX: ${pix || 'Não configurado'} ⚠️`,
    ['📋 Situação dos pagamentos:', ...(debts.length ? debts : ['Sem pendências.'])].join('\n'),
    'Consulte seu saldo e extrato no aplicativo: https://bolao-manager.onrender.com',
  ].join('\n\n');
}
