import type { Game } from './bolao.js';

const drawClock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});
const cutoffHour = 21;

export function upcomingDraws<T extends Pick<Game, 'draw' | 'status'>>(
  games: readonly T[],
  now: Date,
): T[] {
  const { year, month, day, hour } = Object.fromEntries(
    drawClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const today = `${year}-${month}-${day}`;
  return games.filter(
    (game) =>
      game.status !== 'Cancelado' &&
      (game.draw > today || (game.draw === today && Number(hour) < cutoffHour)),
  );
}
