import { and, asc, desc, eq, gte, lte, ne, not, sql } from 'drizzle-orm';
import type {
  GamesQuery,
  ParticipantGame,
  StatementQuery,
} from '../../contracts/participant-area.js';
import { displayShare } from '../../contracts/prize.js';
import { firstUpcomingDrawDate } from '../../contracts/upcoming-draws.js';
import { exactNumber, labels } from '../../domain/bolao.js';
import type { ParticipantScope } from '../security/participant-access.js';
import type { Transaction } from './postgres.js';
import { gameParticipants, games, individualEntries, operations, pixSettings } from './schema.js';

const pageSize = 20;

export async function readParticipantStatement(
  tx: Transaction,
  scope: ParticipantScope,
  filter: StatementQuery,
) {
  const rows = await tx
    .select({
      date: operations.effectiveOn,
      description: operations.description,
      type: operations.type,
      amount: individualEntries.amountCents,
    })
    .from(individualEntries)
    .innerJoin(
      operations,
      and(
        eq(operations.poolId, individualEntries.poolId),
        eq(operations.id, individualEntries.operationId),
      ),
    )
    .where(
      and(
        eq(individualEntries.poolId, scope.poolId),
        eq(individualEntries.participantId, scope.participantId),
        filter.from ? gte(operations.effectiveOn, filter.from) : undefined,
        filter.to ? lte(operations.effectiveOn, filter.to) : undefined,
      ),
    )
    .orderBy(desc(operations.effectiveOn), desc(operations.createdAt), desc(individualEntries.id))
    .limit(pageSize + 1)
    .offset((filter.page - 1) * pageSize);
  return {
    items: rows.slice(0, pageSize).map(({ type, amount, ...entry }) => ({
      ...entry,
      kind: labels[type],
      amount: exactNumber(amount),
    })),
    more: rows.length > pageSize,
  };
}

async function selectGames(
  tx: Transaction,
  scope: ParticipantScope,
  view: GamesQuery['view'],
  limit: number,
  offset: number,
  now: Date,
) {
  const upcoming = and(
    ne(games.status, 'cancelled'),
    gte(games.drawOn, firstUpcomingDrawDate(now)),
  )!;
  const order = view === 'upcoming' ? asc : desc;
  const members =
    view === 'upcoming'
      ? sql<number>`(select count(*)::int from game_participants as snapshot
       where snapshot.pool_id = ${games.poolId} and snapshot.game_id = ${games.id})`
      : sql<null>`null`;
  return tx
    .select({
      description: games.description,
      draw: games.drawOn,
      prize: games.prizeCents,
      contribution: games.contributionCents,
      status: games.status,
      members,
    })
    .from(gameParticipants)
    .innerJoin(
      games,
      and(eq(games.poolId, gameParticipants.poolId), eq(games.id, gameParticipants.gameId)),
    )
    .where(
      and(
        eq(gameParticipants.poolId, scope.poolId),
        eq(gameParticipants.participantId, scope.participantId),
        view === 'upcoming' ? upcoming : not(upcoming),
      ),
    )
    .orderBy(order(games.drawOn), order(games.id))
    .limit(limit)
    .offset(offset);
}

function presentGame(row: Awaited<ReturnType<typeof selectGames>>[number]): ParticipantGame {
  const prize = exactNumber(row.prize);
  return {
    description: row.description,
    draw: row.draw,
    prize,
    estimate: row.members === null ? null : displayShare(prize, row.members),
    contribution: exactNumber(row.contribution),
    cancelled: row.status === 'cancelled',
  };
}

export async function readParticipantGames(
  tx: Transaction,
  scope: ParticipantScope,
  filter: GamesQuery,
  now: Date,
) {
  const rows = await selectGames(
    tx,
    scope,
    filter.view,
    pageSize + 1,
    (filter.page - 1) * pageSize,
    now,
  );
  return { items: rows.slice(0, pageSize).map(presentGame), more: rows.length > pageSize };
}

export async function readParticipantHome(tx: Transaction, scope: ParticipantScope, now: Date) {
  const [balance] = await tx
    .select({
      cents: sql<string>`coalesce(sum(${individualEntries.amountCents}), 0)::text`,
    })
    .from(individualEntries)
    .where(
      and(
        eq(individualEntries.poolId, scope.poolId),
        eq(individualEntries.participantId, scope.participantId),
      ),
    );
  const [pix] = await tx
    .select({ key: pixSettings.key })
    .from(pixSettings)
    .where(eq(pixSettings.poolId, scope.poolId));
  const rows = await selectGames(tx, scope, 'upcoming', 3, 0, now);
  return {
    balance: exactNumber(BigInt(balance.cents)),
    pix: pix?.key ?? '',
    games: rows.map(presentGame),
  };
}
