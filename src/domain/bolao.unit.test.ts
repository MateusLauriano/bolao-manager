import { operationSchema } from '../contracts/bolao';
import { moneyCents } from '../contracts/money';
import { displayShare } from '../contracts/prize';
import { describe, expect, it } from 'vitest';
import { balances, exactNumber, participantAccess, planOperation, type PoolState } from './bolao';

const date = '2026-04-01';
const afterDraw = new Date('2026-04-02T00:01:00Z');
const state: PoolState = {
  revision: 0n,
  movements: [],
  games: [],
  people: [{ id: 'p', name: 'Pessoa fictícia', active: true, created: date, phone: '', email: '' }],
};

describe('regras financeiras', () => {
  it.each([
    ['Recebimento', 100n, 100n],
    ['Devolução', -100n, -100n],
    ['Ajuste positivo', 100n, 0n],
    ['Ajuste negativo', -100n, 0n],
  ] as const)('%s gera os efeitos individuais e bancários previstos', (kind, individual, bank) => {
    const plan = planOperation(
      state,
      { type: 'individual', id: 'p', kind, amount: 100, date, description: 'Teste' },
      afterDraw,
      'test',
    );
    expect(plan.movement?.postings.find((entry) => entry.personId)?.value).toBe(individual);
    expect(plan.movement?.postings.find((entry) => !entry.personId)?.value ?? 0n).toBe(bank);
    expect(Boolean(plan.warning)).toBe(kind === 'Devolução');
  });

  it.each([
    ['receipt', 10000],
    ['receipt', 3000],
    ['refund', 10000],
    ['positive_adjustment', 10000],
    ['negative_adjustment', 10000],
    ['bank_deposit', 10000],
    ['bank_withdrawal', 10000],
    ['bank_withdrawal', 3000],
    ['collective_credit', 10000],
    ['game_settlement', 10000],
  ] as const)('DN-01: %s (%i centavos) usa a data efetiva e o dia de Brasília', (type, amount) => {
    const collective = type === 'collective_credit';
    const settlement = type === 'game_settlement';
    const debit = ['refund', 'negative_adjustment', 'bank_withdrawal', 'game_settlement'].includes(
      type,
    );
    const value = debit ? -10000n : 10000n;
    const bank = { id: 'bank', value };
    const person = { id: 'person', personId: 'p', value };
    const postings =
      type.startsWith('bank_') || settlement
        ? [bank]
        : type.endsWith('_adjustment')
          ? [person]
          : [person, bank];
    const original = {
      id: 'original',
      type,
      postings,
      date: '2026-12-10',
      recorded: '2026-12-13T12:00:00Z',
      description: 'Original fictício',
      beneficiaries: collective ? ['p'] : undefined,
      obligations: settlement ? [{ gameId: 'j', value }] : undefined,
    };
    const pool: PoolState = {
      ...state,
      movements: [original],
      games: settlement
        ? [
            {
              id: 'j',
              status: 'Baixado',
              description: 'Jogo fictício',
              created: date,
              draw: date,
              prize: 50000,
              contribution: 100,
              members: ['p'],
            },
          ]
        : [],
    };
    const operation = collective
      ? ({ type: 'reverseCollective', id: bank.id } as const)
      : settlement
        ? ({ type: 'reverseSettlement', id: bank.id } as const)
        : ({ type: 'reverse', id: postings[0].id, amount } as const);
    const reverse = (day: string, instant = '2026-12-16T02:59:59Z') =>
      planOperation(
        pool,
        { ...operation, date: day, description: 'Estorno fictício' },
        new Date(instant),
        'new',
      );
    expect(() => reverse('2026-12-09')).toThrow('igual ou posterior');
    for (const day of ['2026-12-10', '2026-12-12', '2026-12-15']) {
      expect(reverse(day).movement).toMatchObject({
        originalId: original.id,
        date: day,
        postings: postings.map(() => ({ value: BigInt(debit ? amount : -amount) })),
      });
    }
    expect(() => reverse('2026-12-16')).toThrow('não pode ser futura');
    expect(reverse('2026-12-16', '2026-12-16T03:00:00Z').movement?.date).toBe('2026-12-16');
  });

  it('DN-03 usa zero no cadastro e mantém a previsão omitida na edição', () => {
    const fields = { description: 'Jogo A', draw: date, prize: 50000 };
    const created = planOperation(
      state,
      { type: 'createGame', ...fields, amount: 100 },
      afterDraw,
      'j',
    ).game!.after;
    expect(created.forecast).toBe(0);
    const edit = { type: 'editGame', ...fields, id: created.id, description: 'Jogo B' } as const;
    const open = { ...state, games: [{ ...created, forecast: 3500 }] };
    for (const [operation, expected] of [
      [edit, 3500],
      [{ ...edit, forecast: 0 }, 0],
      [{ ...edit, forecast: 4200 }, 4200],
    ] as const) {
      const plan = planOperation(open, operation, afterDraw, 'test');
      expect(plan.game?.after.forecast).toBe(expected);
      expect(plan.movement).toBeUndefined();
    }
  });

  it('desconta faturas e contribuições do saldo bancário', () => {
    expect(balances([{ value: 1000n }, { personId: 'p', value: 600n }], 210n)).toEqual({
      bank: 1000n,
      invoices: 210n,
      contribution: 600n,
      forecast: 0n,
      difference: 190n,
    });
  });

  it('mantém precisão até o limite do contrato e rejeita valores acima dele', () => {
    const value = BigInt(Number.MAX_SAFE_INTEGER);
    expect(BigInt(exactNumber(value))).toBe(value);
    expect(moneyCents(value)).toContain('90.071.992.547.409,91');
    expect(() => exactNumber(value + 1n)).toThrow('limite');
  });

  it('bloqueia inativação com jogo aberto após o sorteio mesmo com saldo zero', () => {
    expect(() =>
      planOperation(
        {
          ...state,
          games: [
            {
              id: 'j',
              status: 'Em andamento',
              description: 'Jogo fictício',
              draw: date,
              created: date,
              contribution: 100,
              prize: 200,
              members: ['p'],
            },
          ],
        },
        { type: 'setActive', id: 'p', active: false },
        afterDraw,
        'test',
      ),
    ).toThrow('Jogo fictício');
  });
});

it('inclui o administrador no divisor e arredonda apenas os centavos exibidos', () => {
  expect(displayShare(3_400_000_000, 38)).toBe(87_179_487);
  expect(displayShare(1, 1)).toBe(1);
  expect(displayShare(1, 2)).toBe(0);
});

describe('acesso dos participantes', () => {
  it.each([
    [true, '', 'Não habilitado'],
    [true, '  ', 'Não habilitado'],
    [true, 'pessoa@example.test', 'Habilitado'],
    [false, '', 'Bloqueado'],
    [false, 'pessoa@example.test', 'Bloqueado'],
  ] as const)('deriva a situação com ativo=%s e e-mail=%j', (active, email, status) => {
    expect(participantAccess({ active, email })).toBe(status);
  });

  it('normaliza somente caixa e espaços externos e permite omitir ou limpar o e-mail', () => {
    const operation = { type: 'createPerson', name: 'Pessoa fictícia' };
    expect(
      operationSchema.parse({ ...operation, email: ' \tA.B+Teste@Example.TEST ' }),
    ).toMatchObject({
      email: 'a.b+teste@example.test',
    });
    expect(operationSchema.parse(operation)).toMatchObject({ email: '' });
    expect(operationSchema.parse({ ...operation, email: ' \t ' })).toMatchObject({ email: '' });
    expect(operationSchema.safeParse({ ...operation, email: 'a b@example.test' }).success).toBe(
      false,
    );
  });

  it('considera cadastros inativos e mantém pontos e sufixos distintos', () => {
    const legacy = {
      ...state,
      people: [{ ...state.people[0], active: false, email: ' A.B+Teste@Example.TEST ' }],
    };
    const operation = { type: 'createPerson', name: 'Outra pessoa', phone: '' } as const;
    expect(() =>
      planOperation(legacy, { ...operation, email: 'a.b+teste@example.test' }, afterDraw, 'new'),
    ).toThrow('Já existe um participante com esse e-mail.');
    for (const email of ['ab+teste@example.test', 'a.b@example.test']) {
      expect(
        planOperation(legacy, { ...operation, email }, afterDraw, 'new').person?.after.email,
      ).toBe(email);
    }
  });
});

describe('TEC16 — calendário financeiro', () => {
  const payment = { date: '2026-12-16', description: 'Operação fictícia', amount: 100 };
  it.each([
    { type: 'individual', id: 'p', kind: 'Recebimento', ...payment },
    { type: 'bank', kind: 'Entrada bancária', ...payment },
    { type: 'collective', ...payment },
    { type: 'finishGame', id: 'j', amount: 100, date: payment.date },
    { type: 'correctGameCost', id: 'j', ...payment },
    { type: 'settleGames', ids: ['j'], description: payment.description, date: payment.date },
  ])('rejeita amanhã em $type e aceita a mesma data à meia-noite de Brasília', (input) => {
    const operation = operationSchema.parse(input);
    const open = planOperation(
      state,
      {
        type: 'createGame',
        description: 'Jogo fictício',
        amount: 100,
        prize: 10000,
        draw: payment.date,
      },
      new Date('2026-12-15T12:00:00Z'),
      'j',
    ).game!.after;
    const pool: PoolState = {
      ...state,
      games: [
        operation.type === 'finishGame'
          ? open
          : {
              ...open,
              status: 'Finalizado',
              closed: '2026-12-15',
              obligation: { original: 200, current: 200, date: '2026-12-15', events: [] },
            },
      ],
    };
    const plan = (instant: string) => planOperation(pool, operation, new Date(instant), 'id');
    expect(() => plan('2026-12-16T02:59:59.999Z')).toThrow('não pode ser futura');
    expect(plan('2026-12-16T03:00:00Z').movement?.date).toBe(payment.date);
  });

  it.each([
    ['2024-02-29', true],
    ['2025-02-29', false],
  ] as const)('valida a data civil %s para sorteio e despesa', (date, valid) => {
    expect(
      operationSchema.safeParse({ type: 'finishGame', id: 'j', amount: 100, date }).success,
    ).toBe(valid);
    expect(
      operationSchema.safeParse({
        type: 'createGame',
        description: 'Concurso fictício',
        prize: 10000,
        amount: 100,
        draw: date,
      }).success,
    ).toBe(valid);
  });
});
