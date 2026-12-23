import { eq } from 'drizzle-orm';
import type { Database } from '../src/infrastructure/persistence/postgres.js';
import {
  gameParticipants,
  games,
  individualEntries,
  memberships,
  operations,
  participants,
  pixSettings,
  reversals,
} from '../src/infrastructure/persistence/schema.js';

export const fictitiousPix = 'pix-ficticio@example.test';
export const previewEmail = 'navegador@example.test';

export async function seedParticipantArea(db: Database, poolId: string, previewToday?: string) {
  // Keep deterministic historical dates for API tests and useful defaults in the visual preview.
  const effectiveDates = ['2026-01-10', '2026-01-11', '2026-01-12', '2026-01-13'];
  if (previewToday) {
    const date = new Date(previewToday + 'T00:00:00Z');
    for (let index = effectiveDates.length - 1; index >= 0; index--) {
      date.setUTCDate(date.getUTCDate() - 1);
      effectiveDates[index] = date.toISOString().slice(0, 10);
    }
  }
  return db.transaction(async (tx) => {
    const [{ administratorId }] = await tx
      .select()
      .from(memberships)
      .where(eq(memberships.poolId, poolId));
    const [person, other, empty] = await tx
      .insert(participants)
      .values([
        { poolId, name: 'Pessoa fictícia do navegador', email: previewEmail },
        { poolId, name: 'Participante fictício com pendência', email: 'pendente@example.test' },
        { poolId, name: 'Participante fictício sem saldo', email: 'zerado@example.test' },
      ])
      .returning();
    const [upcoming, past, cancelled, hidden] = await tx
      .insert(games)
      .values([
        {
          poolId,
          description: 'Mega-Sena fictícia futura',
          drawOn: '2099-01-02',
          forecastCents: 17151n,
          prizeCents: 8_500_000_000n,
          contributionCents: 450n,
        },
        {
          poolId,
          description: 'Sorteio fictício anterior',
          drawOn: '2026-01-02',
          forecastCents: 17151n,
          prizeCents: 2_000_000n,
          contributionCents: 500n,
          status: 'settled',
          closedAt: new Date('2026-01-03'),
        },
        {
          poolId,
          description: 'Sorteio fictício cancelado',
          drawOn: '2099-02-03',
          forecastCents: 17151n,
          prizeCents: 3_000_000n,
          contributionCents: 450n,
          status: 'cancelled',
          closedAt: new Date('2026-01-03'),
        },
        {
          poolId,
          description: 'Sorteio fictício de terceiro',
          drawOn: '2099-03-04',
          forecastCents: 17151n,
          prizeCents: 1_000_000n,
          contributionCents: 450n,
        },
      ])
      .returning();
    await tx.insert(gameParticipants).values([
      { poolId, gameId: upcoming.id, participantId: person.id },
      { poolId, gameId: upcoming.id, participantId: other.id },
      { poolId, gameId: past.id, participantId: person.id },
      { poolId, gameId: cancelled.id, participantId: person.id },
      { poolId, gameId: hidden.id, participantId: other.id },
    ]);
    await tx.insert(pixSettings).values({ poolId, key: fictitiousPix });
    const seed = { poolId, administratorId };
    const [initial, reversal, pending, ...filler] = await tx
      .insert(operations)
      .values([
        {
          ...seed,
          type: 'positive_adjustment',
          effectiveOn: effectiveDates[0],
          description: 'Crédito fictício inicial',
        },
        {
          ...seed,
          type: 'individual_reversal',
          effectiveOn: effectiveDates[2],
          description: 'Estorno fictício parcial',
        },
        {
          ...seed,
          type: 'negative_adjustment',
          effectiveOn: effectiveDates[3],
          description: 'Movimentação fictícia de terceiro',
        },
        ...Array.from({ length: 20 }, (_, index) => ({
          ...seed,
          type: 'positive_adjustment' as const,
          effectiveOn: effectiveDates[1],
          description: 'Movimentação fictícia ' + index,
        })),
      ])
      .returning();
    await tx.insert(individualEntries).values([
      { poolId, participantId: person.id, operationId: initial.id, amountCents: 2380n },
      { poolId, participantId: person.id, operationId: reversal.id, amountCents: -50n },
      { poolId, participantId: other.id, operationId: pending.id, amountCents: -677n },
      ...filler.map(({ id }) => ({
        poolId,
        participantId: person.id,
        operationId: id,
        amountCents: 1n,
      })),
    ]);
    await tx
      .insert(reversals)
      .values({ poolId, operationId: reversal.id, originalOperationId: initial.id });
    return { person, other, empty };
  });
}
