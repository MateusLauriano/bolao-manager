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
