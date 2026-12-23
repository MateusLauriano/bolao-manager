import { sql, type SQLWrapper } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').defaultRandom().primaryKey();
const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const cents = (name: string) => bigint(name, { mode: 'bigint' }).notNull();
const effectiveOn = () => date('effective_on').notNull();

export const administrators = pgTable('administrators', {
  id: id(),
  login: varchar('login', { length: 100 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAt(),
});

export const pools = pgTable('pools', {
  id: id(),
  name: text('name').notNull(),
  revision: bigint('revision', { mode: 'bigint' })
    .default(sql`0`)
    .notNull(),
  createdAt: createdAt(),
});

const poolId = () =>
  uuid('pool_id')
    .notNull()
    .references(() => pools.id);
const administratorId = () =>
  uuid('administrator_id')
    .notNull()
    .references(() => administrators.id);

export const memberships = pgTable(
  'memberships',
  {
    poolId: poolId(),
    administratorId: administratorId(),
  },
  (t) => [primaryKey({ columns: [t.poolId, t.administratorId] }), index().on(t.administratorId)],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
    poolId: poolId(),
    administratorId: administratorId(),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      columns: [t.poolId, t.administratorId],
      foreignColumns: [memberships.poolId, memberships.administratorId],
    }).onDelete('cascade'),
    index().on(t.expiresAt),
  ],
);

export const participantEmailIndex = 'participants_pool_email_unique';

// Match the characters removed by JavaScript String.trim() in the email contract.
const emailTrimCharacters = sql.raw(
  String.raw`U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'`,
);

export const participantEmailKey = (email: SQLWrapper) =>
  sql`nullif(lower(btrim(${email}, ${emailTrimCharacters}) collate "C"), '')`;

export const participantStatus = pgEnum('participant_status', ['active', 'inactive']);
export const participants = pgTable(
  'participants',
  {
    id: id(),
    poolId: poolId(),
    name: varchar('name', { length: 100 }).notNull(),
    normalizedName: text('normalized_name').generatedAlwaysAs(
      sql`lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))`,
    ),
    phone: text('phone'),
    email: text('email'),
    status: participantStatus('status').default('active').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.poolId, t.id),
    unique().on(t.poolId, t.normalizedName),
    uniqueIndex(participantEmailIndex).on(t.poolId, participantEmailKey(t.email)),
    check('participants_name_length', sql`char_length(${t.normalizedName}) between 2 and 100`),
    index().on(t.poolId, t.status),
  ],
);

export const gameStatus = pgEnum('game_status', ['open', 'finalized', 'cancelled', 'settled']);
export const games = pgTable(
  'games',
  {
    id: id(),
    poolId: poolId(),
    description: varchar('description', { length: 140 }).notNull(),
    drawOn: date('draw_on').notNull(),
    prizeCents: cents('prize_cents'),
    forecastCents: cents('forecast_cents').default(sql`0`),
    contributionCents: cents('contribution_cents'),
    status: gameStatus('status').default('open').notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.poolId, t.id),
    check('games_forecast_nonnegative', sql`${t.forecastCents} >= 0`),
    check('games_positive_amounts', sql`${t.prizeCents} > 0 and ${t.contributionCents} > 0`),
    check('games_description_length', sql`char_length(btrim(${t.description})) >= 2`),
    check('games_closed_state', sql`(${t.status} = 'open') = (${t.closedAt} is null)`),
    index().on(t.poolId, t.status, t.drawOn),
    index().on(t.poolId, t.createdAt),
    index().on(t.poolId, t.closedAt),
  ],
);

export const gameParticipants = pgTable(
  'game_participants',
  {
    poolId: poolId(),
    gameId: uuid('game_id').notNull(),
    participantId: uuid('participant_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.gameId, t.participantId] }),
    foreignKey({ columns: [t.poolId, t.gameId], foreignColumns: [games.poolId, games.id] }),
    foreignKey({
      columns: [t.poolId, t.participantId],
      foreignColumns: [participants.poolId, participants.id],
    }),
    index().on(t.poolId, t.participantId),
  ],
);

export const operationType = pgEnum('operation_type', [
  'opening',
  'receipt',
  'refund',
  'positive_adjustment',
  'negative_adjustment',
  'bank_deposit',
  'bank_withdrawal',
  'collective_credit',
  'collective_reversal',
  'game_charge',
  'game_finalize',
  'game_cancel',
  'individual_reversal',
  'bank_reversal',
  'game_cost_reversal',
  'game_cost_correction',
  'game_settlement',
  'game_settlement_reversal',
]);
export const operations = pgTable(
  'financial_operations',
  {
    id: id(),
    poolId: poolId(),
    administratorId: administratorId(),
    gameId: uuid('game_id'),
    type: operationType('type').notNull(),
    description: text('description').notNull(),
    effectiveOn: effectiveOn(),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.poolId, t.id),
    foreignKey({ columns: [t.poolId, t.gameId], foreignColumns: [games.poolId, games.id] }),
    check('operations_description_required', sql`btrim(${t.description}) <> ''`),
    check(
      'operations_game_required',
      sql`(${t.type} in ('game_charge', 'game_finalize', 'game_cancel', 'game_cost_reversal')) = (${t.gameId} is not null)`,
    ),
    index().on(t.poolId, t.effectiveOn),
    index().on(t.poolId, t.gameId),
    uniqueIndex('operations_unique_game_event')
      .on(t.poolId, t.gameId, t.type)
      .where(sql`type in ('game_charge', 'game_finalize', 'game_cancel')`),
  ],
);

export const individualEntries = pgTable(
  'individual_entries',
  {
    id: id(),
    poolId: poolId(),
    operationId: uuid('operation_id').notNull(),
    participantId: uuid('participant_id').notNull(),
    amountCents: cents('amount_cents'),
  },
  (t) => [
    unique().on(t.poolId, t.operationId, t.participantId),
    foreignKey({
      columns: [t.poolId, t.operationId],
      foreignColumns: [operations.poolId, operations.id],
    }),
    foreignKey({
      columns: [t.poolId, t.participantId],
      foreignColumns: [participants.poolId, participants.id],
    }),
    check('individual_entries_nonzero', sql`${t.amountCents} <> 0`),
    index().on(t.poolId, t.participantId),
  ],
);

export const bankEntries = pgTable(
  'bank_entries',
  {
    id: id(),
    poolId: poolId(),
    operationId: uuid('operation_id').notNull(),
    amountCents: cents('amount_cents'),
  },
  (t) => [
    unique().on(t.poolId, t.operationId),
    foreignKey({
      columns: [t.poolId, t.operationId],
      foreignColumns: [operations.poolId, operations.id],
    }),
    check('bank_entries_nonzero', sql`${t.amountCents} <> 0`),
  ],
);

export const collectiveBeneficiaries = pgTable(
  'collective_beneficiaries',
  {
    poolId: poolId(),
    operationId: uuid('operation_id').notNull(),
    participantId: uuid('participant_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.operationId, t.participantId] }),
    foreignKey({
      columns: [t.poolId, t.operationId, t.participantId],
      foreignColumns: [
        individualEntries.poolId,
        individualEntries.operationId,
        individualEntries.participantId,
      ],
    }),
  ],
);

export const reversals = pgTable(
  'reversals',
  {
    poolId: poolId(),
    operationId: uuid('operation_id').notNull(),
    originalOperationId: uuid('original_operation_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.operationId] }),
    foreignKey({
      columns: [t.poolId, t.operationId],
      foreignColumns: [operations.poolId, operations.id],
    }),
    foreignKey({
      columns: [t.poolId, t.originalOperationId],
      foreignColumns: [operations.poolId, operations.id],
    }),
    check('reversals_distinct_operations', sql`${t.operationId} <> ${t.originalOperationId}`),
    index().on(t.poolId, t.originalOperationId),
  ],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: id(),
    poolId: poolId(),
    administratorId: administratorId(),
    createdAt: createdAt(),
    type: text('type').notNull(),
    entity: text('entity').notNull(),
    entityId: uuid('entity_id'),
    description: text('description').notNull(),
    details: jsonb('details').notNull(),
  },
  (t) => [index().on(t.poolId, t.createdAt, t.id)],
);

export const pixSettings = pgTable('pix_settings', {
  poolId: poolId().primaryKey(),
  key: text('key').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    poolId: poolId(),
    operation: varchar('operation', { length: 100 }).notNull(),
    key: varchar('key', { length: 128 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    result: jsonb('result').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.poolId, t.operation, t.key] })],
);

export const obligationEntries = pgTable(
  'obligation_entries',
  {
    poolId: poolId(),
    operationId: uuid('operation_id').notNull(),
    gameId: uuid('game_id').notNull(),
    amountCents: cents('amount_cents'),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.operationId, t.gameId] }),
    foreignKey({
      columns: [t.poolId, t.operationId],
      foreignColumns: [operations.poolId, operations.id],
    }),
    foreignKey({ columns: [t.poolId, t.gameId], foreignColumns: [games.poolId, games.id] }),
    check('obligation_entries_nonzero', sql`${t.amountCents} <> 0`),
    index().on(t.poolId, t.gameId),
  ],
);

export const participantCodes = pgTable(
  'participant_codes',
  {
    poolId: uuid('pool_id').notNull(),
    participantId: uuid('participant_id').notNull(),
    digest: varchar('digest', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.participantId] }),
    foreignKey({
      name: 'participant_codes_participant_fk',
      columns: [t.poolId, t.participantId],
      foreignColumns: [participants.poolId, participants.id],
    }),
    check('participant_codes_attempts_range', sql`${t.attempts} between 0 and 5`),
    index().on(t.expiresAt),
  ],
);

export const participantSessions = pgTable(
  'participant_sessions',
  {
    tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
    poolId: uuid('pool_id').notNull(),
    participantId: uuid('participant_id').notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: 'participant_sessions_participant_fk',
      columns: [t.poolId, t.participantId],
      foreignColumns: [participants.poolId, participants.id],
    }),
    index().on(t.poolId, t.participantId),
    index().on(t.expiresAt),
  ],
);

export const participantAccessHistory = pgTable(
  'participant_access_history',
  {
    poolId: uuid('pool_id').notNull(),
    participantId: uuid('participant_id').notNull(),
    lastAccessAt: timestamp('last_access_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.poolId, t.participantId] }),
    foreignKey({
      name: 'participant_access_history_participant_fk',
      columns: [t.poolId, t.participantId],
      foreignColumns: [participants.poolId, participants.id],
    }),
  ],
);

export const participantRateLimits = pgTable(
  'participant_rate_limits',
  {
    key: varchar('key', { length: 64 }).primaryKey(),
    count: integer('count').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.expiresAt)],
);
