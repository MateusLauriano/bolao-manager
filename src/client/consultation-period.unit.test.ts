import { describe, expect, it } from 'vitest';
import { defaultConsultationPeriod } from './consultation-period';

describe('intervalo padrão de consulta em São Paulo', () => {
  it.each([
    ['2026-05-01T15:00:00Z', '2026-04-01', '2026-05-01'],
    ['2026-01-01T15:00:00Z', '2025-12-02', '2026-01-01'],
    ['2024-03-30T15:00:00Z', '2024-02-29', '2024-03-30'],
    ['2026-12-14T02:59:59Z', '2026-11-13', '2026-12-13'],
    ['2026-12-14T03:00:00Z', '2026-11-14', '2026-12-14'],
    ['2018-11-04T03:00:00Z', '2018-10-05', '2018-11-04'],
  ])('calcula o período para %s', (instant, from, to) => {
    expect(defaultConsultationPeriod(new Date(instant))).toEqual({ from, to });
  });
});
