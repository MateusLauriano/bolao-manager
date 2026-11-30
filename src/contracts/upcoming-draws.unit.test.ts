import { expect, it } from 'vitest';
import type { Game } from './bolao';
import { upcomingDraws } from './upcoming-draws';

const statuses = [
  'Em andamento',
  'Finalizado',
  'Baixado',
  'Cancelado',
] as const satisfies readonly Game['status'][];
const current = '2026-11-30';
const previous = '2026-11-29';
const next = '2026-12-01';
const games = [previous, current, next].flatMap((draw) =>
  statuses.map((status) => ({ draw, status, members: ['fictício'] })),
);

it.each([
  ['20h59', '2026-11-30T23:59:00Z', [current, next]],
  ['21h00', '2026-12-01T00:00:00Z', [next]],
  ['21h01', '2026-12-01T00:01:00Z', [next]],
  ['00h00 do dia seguinte', '2026-12-01T03:00:00Z', [next]],
])('seleciona jogos às %s de São Paulo', (_label, instant, draws) => {
  expect(upcomingDraws(games, new Date(instant))).toEqual(
    draws.flatMap((draw) =>
      statuses.slice(0, 3).map((status) => ({ draw, status, members: ['fictício'] })),
    ),
  );
});

it('respeita o horário de verão histórico de São Paulo', () => {
  const game = { draw: '2018-12-01', status: 'Em andamento' } as const;
  expect(upcomingDraws([game], new Date('2018-12-01T22:59:00Z'))).toEqual([game]);
  expect(upcomingDraws([game], new Date('2018-12-01T23:00:00Z'))).toEqual([]);
});
