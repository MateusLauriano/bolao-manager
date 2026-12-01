import { z } from 'zod';

const date = z.iso.date();
const cents = z.number().int();
const pagination = { page: z.coerce.number().int().min(1).max(100_000).default(1) };
export const statementQuery = z
  .strictObject({
    ...pagination,
    from: date.optional(),
    to: date.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to);
export const gamesQuery = z.strictObject({
  ...pagination,
  view: z.enum(['upcoming', 'history']).default('upcoming'),
});
export const participantGameSchema = z.object({
  description: z.string(),
  draw: date,
  prize: cents,
  estimate: cents.nullable(),
  contribution: cents,
  cancelled: z.boolean(),
});
export const participantHomeSchema = z.object({
  balance: cents,
  pix: z.string(),
  games: z.array(participantGameSchema),
});
export const participantStatementSchema = z.object({
  items: z.array(z.object({ date, description: z.string(), kind: z.string(), amount: cents })),
  more: z.boolean(),
});
export const participantGamesSchema = z.object({
  items: z.array(participantGameSchema),
  more: z.boolean(),
});
export const participantProfileSchema = z.object({ name: z.string(), email: z.string() });

export type ParticipantGame = z.infer<typeof participantGameSchema>;
export type StatementQuery = z.output<typeof statementQuery>;
export type GamesQuery = z.output<typeof gamesQuery>;
