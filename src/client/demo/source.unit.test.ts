import { expect, it, vi } from 'vitest';
import { createDemoSource } from './source';

it('D-01 exige nova prévia na virada de Brasília sem lançar ou auditar o estorno rejeitado', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-12-15T23:59:59Z'));
    const source = createDemoSource();
    const payment = { amount: 100, date: '2026-12-15', description: 'Tarifa fictícia' };
    const original = source.preview({ type: 'bank', kind: 'Saída bancária', ...payment });
    // A mudança de data em UTC ainda não encerra o dia em Brasília.
    vi.setSystemTime(new Date('2026-12-16T02:59:59Z'));
    const before = source.confirm(original);
    const reversal = { type: 'reverse', id: before.entries.at(-1)!.id, ...payment } as const;
    const review = source.preview(reversal);
    vi.setSystemTime(new Date('2026-12-16T03:00:00Z'));
    expect(() => source.confirm(review)).toThrow('nova prévia');
    expect(source.read()).toEqual(before);
    const after = source.confirm(source.preview(reversal));
    expect(after.entries.at(-1)).toMatchObject({ originalId: reversal.id, value: 100 });
    expect(after.history).toHaveLength(before.history.length + 1);
  } finally {
    vi.useRealTimers();
  }
});
