import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Entry, Game } from '../../contracts/bolao';
import { fixtures } from './fixtures';
import { Games, Finance, PersonDetail } from './screens';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T02:59:59Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function period(from: string, to: string) {
  fireEvent.change(screen.getByLabelText('De'), { target: { value: from } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: to } });
}

it('DN-05 ordena Jogos pelo cadastro e distingue cancelados, finalizados e abertos no encerramento', () => {
  const state = fixtures();
  const game = (id: string, status: Game['status'], created: string, draw: string): Game => ({
    id,
    description: id,
    status,
    created,
    draw,
    registered: created + 'T12:00:00Z',
    members: ['P1'],
    prize: 10000,
    contribution: 100,
    closed: status === 'Em andamento' ? undefined : '2026-12-10',
  });
  state.games = [
    game('Primeiro', 'Finalizado', '2026-12-01', '2026-12-14'),
    game('Último', 'Em andamento', '2026-12-10', '2026-12-11'),
    game('Segundo', 'Cancelado', '2026-12-02', '2026-12-13'),
  ];
  render(createElement(Games, { state, act: vi.fn() }));
  const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
  expect(names()).toEqual(['Último', 'Segundo', 'Primeiro']);
  fireEvent.change(screen.getByLabelText('Período por'), { target: { value: 'closed' } });
  period('2026-12-10', '2026-12-10');
  expect(names()).toEqual(['Segundo', 'Primeiro']);
  period('2026-12-11', '2026-12-14');
  expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
});

it.each(['individual', 'bancário'])(
  'DN-05 filtra o extrato %s pela data efetiva e desempata por registro e ID',
  (ledger) => {
    const state = fixtures();
    const id = state.people[0].id;
    const entry = (key: string, day: string, hour: string): Entry => ({
      id: key,
      description: 'Movimento ' + key,
      kind: 'Recebimento',
      value: 100,
      personId: ledger === 'individual' ? id : undefined,
      date: '2026-12-' + day,
      recorded: '2026-12-14T' + hour + ':00:00.000Z',
    });
    state.entries = [
      entry('Z', '10', '18'),
      entry('A', '11', '17'),
      entry('B', '11', '17'),
      entry('C', '12', '15'),
      entry('D', '11', '16'),
      entry('E', '13', '14'),
    ];
    const props = { state, act: vi.fn() };
    render(
      ledger === 'individual'
        ? createElement(PersonDetail, { ...props, id })
        : createElement(Finance, props),
    );
    const descriptions = () => screen.queryAllByText(/^Movimento /).map((node) => node.textContent);
    period('2026-12-11', '2026-12-12');
    expect(descriptions()).toEqual(['Movimento C', 'Movimento B', 'Movimento A', 'Movimento D']);
    period('2026-12-14', '2026-12-14');
    expect(descriptions()).toEqual([]);
  },
);
