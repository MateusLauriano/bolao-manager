import { financialV1 } from '../../contracts/financial-audit.js';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseError } from 'pg';
import { z } from 'zod';
import type { Entry, Event, Game, Snapshot } from '../../contracts/bolao.js';
import {
  duplicateEmailMessage,
  exactNumber,
  labels,
  localDay,
  reversible,
  RuleError,
  type Movement,
  type Plan,
  type PoolState,
} from '../../domain/bolao.js';
import { revokeParticipantAccess } from '../security/participant-access.js';
import type { Database, Transaction } from './postgres.js';
import {
  administrators,
  auditEvents,
  bankEntries,
  collectiveBeneficiaries,
  gameParticipants,
  games,
  individualEntries,
  operations,
  obligationEntries,
  participantEmailIndex,
  participants,
  pools,
  pixSettings,
  reversals,
} from './schema.js';

const statuses = {
  open: 'Em andamento',
  finalized: 'Finalizado',
  settled: 'Baixado',
  cancelled: 'Cancelado',
} as const;

export async function loadPool(tx: Transaction, poolId: string): Promise<PoolState> {
  const [pool] = await tx
    .select({ revision: pools.revision })
    .from(pools)
    .where(eq(pools.id, poolId));
  const people = await tx
    .select()
    .from(participants)
    .where(eq(participants.poolId, poolId))
    .orderBy(asc(participants.id));
  const poolGames = await tx
    .select()
    .from(games)
    .where(eq(games.poolId, poolId))
    .orderBy(asc(games.createdAt), asc(games.id));
  const members = await tx
    .select()
    .from(gameParticipants)
    .where(eq(gameParticipants.poolId, poolId))
    .orderBy(asc(gameParticipants.participantId));
  const movementRows = await tx
    .select()
    .from(operations)
    .where(eq(operations.poolId, poolId))
    .orderBy(asc(operations.createdAt), asc(operations.id));
  const obligations = await tx
    .select()
    .from(obligationEntries)
    .where(eq(obligationEntries.poolId, poolId));
  const individual = await tx
    .select()
    .from(individualEntries)
    .where(eq(individualEntries.poolId, poolId));
  const bank = await tx.select().from(bankEntries).where(eq(bankEntries.poolId, poolId));
  const beneficiaries = await tx
    .select()
    .from(collectiveBeneficiaries)
    .where(eq(collectiveBeneficiaries.poolId, poolId));
  const related = await tx.select().from(reversals).where(eq(reversals.poolId, poolId));

  const movements: Movement[] = movementRows.map((row) => ({
    id: row.id,
    type: row.type,
    date: row.effectiveOn,
    recorded: row.createdAt.toISOString(),
    description: row.description,
    gameId: row.gameId ?? undefined,
    postings: [],
  }));
  const byId = new Map(movements.map((row) => [row.id, row]));
  for (const row of obligations)
    (byId.get(row.operationId)!.obligations ??= []).push({
      gameId: row.gameId,
      value: row.amountCents,
    });
  for (const row of individual)
    byId.get(row.operationId)!.postings.push({
      id: row.id,
      personId: row.participantId,
      value: row.amountCents,
    });
  for (const row of bank)
    byId.get(row.operationId)!.postings.push({ id: row.id, value: row.amountCents });
  for (const row of related) byId.get(row.operationId)!.originalId = row.originalOperationId;
  for (const row of beneficiaries)
    (byId.get(row.operationId)!.beneficiaries ??= []).push(row.participantId);

  const mappedGames: Game[] = poolGames.map((row) => ({
    id: row.id,
    description: row.description,
    draw: row.drawOn,
    prize: exactNumber(row.prizeCents),
    forecast: exactNumber(row.forecastCents),
    contribution: exactNumber(row.contributionCents),
    status: statuses[row.status],
    created: localDay(row.createdAt),
    ...(row.closedAt && { closed: localDay(row.closedAt) }),
    registered: row.createdAt.toISOString(),
    members: [],
  }));
  const gamesById = new Map(mappedGames.map((game) => [game.id, game]));
  for (const row of members) gamesById.get(row.gameId)!.members.push(row.participantId);
  // Initialize each obligation before replaying its history, even if two operations share a timestamp.
  for (const movement of movements) {
    if (movement.type !== 'game_finalize') continue;
    for (const { gameId, value } of movement.obligations ?? []) {
      const original = exactNumber(value);
      gamesById.get(gameId)!.obligation = {
        original,
        current: original,
        date: movement.date,
        events: [],
      };
    }
  }
  for (const movement of movements) {
    for (const { gameId, value } of movement.obligations ?? []) {
      const obligation = gamesById.get(gameId)!.obligation!;
      if (movement.type === 'game_cost_correction')
        obligation.current = exactNumber(BigInt(obligation.current) + value);
      const event = {
        id: movement.id,
        kind: labels[movement.type],
        date: movement.date,
        description: movement.description,
        change: exactNumber(value),
      };
      if (movement.type === 'game_finalize') obligation.events.unshift(event);
      else obligation.events.push(event);
    }
  }
  // Legacy finalizations already posted to the bank. Keep the original ledger intact.
  for (const game of mappedGames)
    if (game.status === 'Finalizado' && !game.obligation) game.status = 'Baixado';
  const [pix] = await tx
    .select({ key: pixSettings.key })
    .from(pixSettings)
    .where(eq(pixSettings.poolId, poolId));
  return {
    pix: pix?.key ?? '',
    revision: pool.revision,
    games: mappedGames,
    movements,
    people: people.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone ?? '',
      email: row.email ?? '',
      active: row.status === 'active',
      created: localDay(row.createdAt),
    })),
  };
}

export function presentSnapshot(state: PoolState): Snapshot {
  const byId = new Map(state.movements.map((movement) => [movement.id, movement]));
  const entries: Entry[] = state.movements.flatMap((movement) => {
    const original = movement.originalId ? byId.get(movement.originalId) : undefined;
    const originalPostings = new Map(
      original?.postings.map((posting) => [posting.personId, posting.id]),
    );
    const pairedIndividual =
      movement.type === 'receipt' || movement.type === 'refund'
        ? movement.postings.find((posting) => posting.personId)
        : undefined;
    return movement.postings.map((posting) => ({
      id: posting.id,
      personId: posting.personId,
      gameId: movement.gameId,
      operationId: movement.id,
      gameIds: movement.obligations?.map(({ gameId }) => gameId),
      collectiveId:
        movement.type === 'collective_credit'
          ? movement.id
          : movement.type === 'collective_reversal'
            ? movement.originalId
            : undefined,
      originalId:
        originalPostings.get(posting.personId) ??
        (!posting.personId ? pairedIndividual?.id : undefined),
      kind: labels[movement.type],
      description: movement.description,
      date: movement.date,
      recorded: movement.recorded,
      value: exactNumber(posting.value),
      reversible: reversible(movement.type, posting.personId),
    }));
  });
  return {
    revision: exactNumber(state.revision),
    people: state.people,
    games: state.games,
    entries,
    history: [],
    pix: state.pix ?? '',
  };
}

export async function persistPlan(
  tx: Transaction,
  poolId: string,
  administratorId: string,
  plan: Plan,
  now: Date,
) {
  if (plan.pix !== undefined) {
    await tx
      .insert(pixSettings)
      .values({ poolId, key: plan.pix, updatedAt: now })
      .onConflictDoUpdate({ target: pixSettings.poolId, set: { key: plan.pix, updatedAt: now } });
  }
  const person = plan.person?.after;
  if (person) {
    const fields = {
      name: person.name,
      phone: person.phone || null,
      email: person.email || null,
      status: person.active ? ('active' as const) : ('inactive' as const),
    };
    const before = plan.person?.before;
    try {
      if (before) {
        const update = before.active === person.active ? fields : { status: fields.status };
        await tx
          .update(participants)
          .set(update)
          .where(and(eq(participants.poolId, poolId), eq(participants.id, person.id)));
      } else {
        await tx.insert(participants).values({ ...fields, id: person.id, poolId, createdAt: now });
      }
      if (before && (before.email !== person.email || (before.active && !person.active))) {
        await revokeParticipantAccess(tx, { poolId, participantId: person.id }, now);
      }
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      if (
        cause instanceof DatabaseError &&
        cause.code === '23505' &&
        cause.constraint === participantEmailIndex
      ) {
        throw new RuleError(duplicateEmailMessage);
      }
      throw error;
    }
  }
  const game = plan.game?.after;
  const references: string[] = [];
  if (game) {
    references.push(game.id);
    const details = {
      description: game.description,
      drawOn: game.draw,
      prizeCents: BigInt(game.prize),
      forecastCents: BigInt(game.forecast ?? 0),
    };
    if (!plan.game?.before) {
      await tx.insert(games).values({
        ...details,
        id: game.id,
        poolId,
        contributionCents: BigInt(game.contribution),
        createdAt: now,
      });
      await tx.insert(gameParticipants).values(
        game.members.map((participantId) => ({
          poolId,
          gameId: game.id,
          participantId,
        })),
      );
      references.push(...game.members);
    } else {
      const fields =
        game.status === 'Em andamento'
          ? details
          : {
              status:
                game.status === 'Finalizado' ? ('finalized' as const) : ('cancelled' as const),
              closedAt: now,
            };
      await tx
        .update(games)
        .set(fields)
        .where(and(eq(games.poolId, poolId), eq(games.id, game.id)));
    }
  }
  const draft = plan.movement;
  let movementId: string | undefined;
  if (draft) {
    if (draft.gameId && !game) references.push(draft.gameId);
    const [movement] = await tx
      .insert(operations)
      .values({
        poolId,
        administratorId,
        type: draft.type,
        description: draft.description,
        gameId: draft.gameId,
        effectiveOn: draft.date,
        createdAt: now,
      })
      .returning({ id: operations.id });
    movementId = movement.id;
    references.push(movementId);
    if (draft.obligations?.length) {
      await tx.insert(obligationEntries).values(
        draft.obligations.map(({ gameId, value }) => ({
          poolId,
          operationId: movement.id,
          gameId,
          amountCents: value,
        })),
      );
      references.push(...draft.obligations.map(({ gameId }) => gameId));
    }
    const individual = draft.postings.flatMap((entry) =>
      entry.personId
        ? [
            {
              poolId,
              operationId: movement.id,
              participantId: entry.personId,
              amountCents: entry.value,
            },
          ]
        : [],
    );
    if (individual.length) {
      const rows = await tx
        .insert(individualEntries)
        .values(individual)
        .returning({ id: individualEntries.id });
      references.push(...rows.map((row) => row.id));
    }
    const bank = draft.postings.find((entry) => !entry.personId);
    if (bank) {
      const [row] = await tx
        .insert(bankEntries)
        .values({
          poolId,
          operationId: movement.id,
          amountCents: bank.value,
        })
        .returning({ id: bankEntries.id });
      references.push(row.id);
    }
    if (draft.beneficiaries?.length) {
      await tx.insert(collectiveBeneficiaries).values(
        draft.beneficiaries.map((participantId) => ({
          poolId,
          operationId: movement.id,
          participantId,
        })),
      );
      references.push(...draft.beneficiaries);
    }
    if (draft.originalId) {
      await tx
        .insert(reversals)
        .values({ poolId, operationId: movement.id, originalOperationId: draft.originalId });
      references.push(draft.originalId);
    }
  }
  if (plan.financialGames) {
    const { ids, status } = plan.financialGames;
    await tx
      .update(games)
      .set({ status: status === 'Baixado' ? 'settled' : 'finalized' })
      .where(and(eq(games.poolId, poolId), inArray(games.id, ids)));
  }
  if (person || plan.subject) references.push((person ?? plan.subject)!.id);
  const [updated] = await tx
    .update(pools)
    .set({ revision: sql`${pools.revision} + 1` })
    .where(eq(pools.id, poolId))
    .returning({ revision: pools.revision });
  return {
    revision: exactNumber(updated.revision),
    id: game?.id ?? movementId ?? person?.id ?? poolId,
    references,
  };
}

const detailsSchema = z.object({
  references: z
    .array(z.unknown())
    .transform((items) => items.filter((item) => typeof item === 'string'))
    .catch([]),
  bankChange: z.int().optional().catch(undefined),
  invoicesChange: z.int().optional().catch(undefined),
  contributionChange: z.int().optional().catch(undefined),
  financial: financialV1.optional().catch(undefined),
  before: z.record(z.string(), z.json()).optional().catch(undefined),
  after: z.record(z.string(), z.json()).optional().catch(undefined),
});

export async function readAudit(db: Database, poolId: string, requestedPage: number) {
  return db.transaction(
    async (tx) => {
      const where = eq(auditEvents.poolId, poolId);
      const [{ total }] = await tx.select({ total: count() }).from(auditEvents).where(where);
      const pages = Math.max(1, Math.ceil(total / 8));
      const page = Math.min(requestedPage, pages);
      const rows = await tx
        .select({ event: auditEvents, actor: administrators.login })
        .from(auditEvents)
        .innerJoin(administrators, eq(administrators.id, auditEvents.administratorId))
        .where(where)
        .orderBy(
          desc(auditEvents.createdAt),
          sql`${auditEvents.details} #> '{financial,revision}' desc nulls last`,
          desc(auditEvents.id),
        )
        .limit(8)
        .offset((page - 1) * 8);
      const events: Event[] = rows.map(({ event, actor }) => {
        const details = detailsSchema.safeParse(event.details);
        return {
          id: event.id,
          actor,
          kind: event.type,
          description: event.description,
          recorded: event.createdAt.toISOString(),
          references: details.data?.references ?? [],
          financial: details.data?.financial,
          bankChange: details.data?.bankChange,
          invoicesChange: details.data?.invoicesChange,
          contributionChange: details.data?.contributionChange,
          before: details.data?.before ?? undefined,
          after: details.data?.after ?? undefined,
        };
      });
      return { events, page, pages };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
