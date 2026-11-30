import { moneyCents } from '../contracts/money';
import { displayShare } from '../contracts/prize';
import { describe, expect, it } from 'vitest';
import { balances, exactNumber, planOperation, type PoolState } from './bolao';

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

  it('desconta faturas e contribuições do saldo bancário', () => {
    expect(balances([{ value: 1000n }, { personId: 'p', value: 600n }], 210n)).toEqual({
      bank: 1000n,
      invoices: 210n,
      contribution: 600n,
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
