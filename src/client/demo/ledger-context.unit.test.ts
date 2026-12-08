import { describe, expect, it } from 'vitest';
import type { Entry } from '../../contracts/bolao';
import { fixtures } from './fixtures';
import { remaining } from './format';
import { indexLedger } from './ledger-context';

function posting(id: string, kind: string, fields: Partial<Entry> = {}): Entry {
  return {
    id,
    kind,
    date: '2026-11-08',
    recorded: '2026-11-08T15:00:00Z',
    description: 'Descrição original',
    value: 1000,
    ...fields,
  };
}

describe('contexto administrativo do extrato', () => {
  it.each(['Recebimento', 'Devolução'])(
    'resolve %s de participante inativo pelo vínculo',
    (kind) => {
      const individual = posting('individual', kind, { personId: 'P6' });
      const bank = posting('caixa', kind, { originalId: individual.id });
      const state = { ...fixtures(), entries: [individual, bank] };
      const { resolve } = indexLedger(state);

      expect(resolve(bank)).toMatchObject({ context: ['Fábio Luz'], missing: false });
      expect(bank.description).toBe('Descrição original');
      expect(resolve({ ...bank, description: 'Para FÁBIO LUZ.' }).context).toEqual([]);
      expect(resolve({ ...bank, originalId: 'desconhecido' })).toMatchObject({
        context: [],
        missing: true,
      });
    },
  );

  it('resolve estornos parciais e totais e preserva o cálculo da disponibilidade', () => {
    const individual = posting('individual', 'Recebimento', { personId: 'P6' });
    const bank = posting('caixa', 'Recebimento', { originalId: individual.id });
    const partial = posting('parcial', 'Estorno', { originalId: bank.id, value: -200 });
    const last = posting('restante', 'Estorno', { originalId: bank.id, value: -800 });
    const deposit = posting('depósito', 'Entrada bancária');
    const bankReversal = posting('estorno bancário', 'Estorno', {
      originalId: deposit.id,
      value: -1000,
    });
    const state = { ...fixtures(), entries: [individual, bank, partial, deposit, bankReversal] };
    const partialIndex = indexLedger(state);
    expect(partialIndex.resolve(partial)).toMatchObject({
      context: ['Recebimento', 'Fábio Luz'],
      origin: bank,
    });
    expect(partialIndex.remaining(bank)).toBe(800);
    expect(partialIndex.remaining(bank)).toBe(remaining(state, bank));
    expect(indexLedger({ ...state, entries: [...state.entries, last] }).remaining(bank)).toBe(0);
    expect(partialIndex.resolve(bankReversal).context).toEqual(['Entrada bancária']);
    expect(partialIndex.resolve(deposit)).toMatchObject({ context: [], missing: false });
  });

  it('conta os beneficiários originais, inclusive inativos, uma vez por pessoa', () => {
    const fields = { collectiveId: 'coletivo' };
    const credit = posting('crédito', 'Crédito coletivo', fields);
    const reversal = posting('estorno', 'Estorno coletivo', { ...fields, originalId: credit.id });
    const entries = [
      credit,
      reversal,
      posting('individual 1', credit.kind, { ...fields, personId: 'P6' }),
      posting('individual 2', credit.kind, { ...fields, personId: 'P1' }),
      posting('duplicado', credit.kind, { ...fields, personId: 'P1' }),
      posting('individual estornado', reversal.kind, { ...fields, personId: 'P6' }),
    ];
    const { resolve } = indexLedger({ ...fixtures(), entries });
    expect(resolve(credit).context).toEqual(['2 beneficiários']);
    expect(resolve(reversal)).toMatchObject({
      context: ['Crédito coletivo', '2 beneficiários'],
      beneficiaries: new Set(['P6', 'P1']),
    });
  });

  it('apresenta os jogos da baixa e da origem do estorno, inclusive vínculo legado', () => {
    const state = fixtures();
    const single = posting('baixa única', 'Baixa financeira de jogos', { gameId: 'J2' });
    const multiple = posting('baixa múltipla', 'Baixa financeira de jogos', {
      gameIds: ['J2', 'J3'],
    });
    const reversal = posting('estorno', 'Estorno de baixa financeira', { originalId: multiple.id });
    const { resolve, hasReversals } = indexLedger({
      ...state,
      entries: [single, multiple, reversal],
    });
    expect(resolve(single).context).toEqual([state.games[1].description]);
    expect(resolve(reversal)).toMatchObject({
      context: ['Baixa financeira de jogos', '2 jogos'],
      relatedGames: state.games.slice(1).map(({ id, description: name }) => ({ id, name })),
      missing: false,
    });
    expect(hasReversals(multiple.id)).toBe(true);
    expect(resolve({ ...single, gameId: 'desconhecido' })).toMatchObject({
      relatedGames: [{ id: 'desconhecido', name: undefined }],
      missing: true,
    });
  });
});
