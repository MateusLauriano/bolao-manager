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

export function firstUpcomingDrawDate(now: Date): string {
  const { year, month, day, hour } = Object.fromEntries(
    drawClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const today = `${year}-${month}-${day}`;
  if (Number(hour) < cutoffHour) return today;
  const next = new Date(today + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function upcomingDraws<T extends Pick<Game, 'draw' | 'status'>>(
  games: readonly T[],
  now: Date,
): T[] {
  const firstDate = firstUpcomingDrawDate(now);
  return games.filter((game) => game.status !== 'Cancelado' && game.draw >= firstDate);
}
