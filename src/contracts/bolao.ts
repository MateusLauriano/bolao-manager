import { z } from 'zod';

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const id = z.string().min(1);
const cents = z.number().int().positive().max(100_000_000_000);
const date = z.iso.date();
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const person = {
  name: z
    .string()
    .trim()
    .transform((name) => name.replace(/\s+/g, ' '))
    .pipe(text(2, 100)),
  phone: z
    .string()
    .trim()
    .regex(/^(?:(?:\([1-9]\d\)|[1-9]\d)[ .-]?9?\d{4}[ .-]?\d{4})?$/)
    .default(''),
  email: z
    .string()
    .transform(normalizeEmail)
    .pipe(z.union([z.literal(''), z.email()]))
    .default(''),
};
const payment = { amount: cents, date, description: text(1, 140) };
const game = {
  description: text(2, 140),
  draw: date,
  prize: cents,
  // Ausência indica zero no cadastro e preservação na edição. Limpeza explícita envia 0.
  forecast: z.number().int().min(0).max(100_000_000_000).optional(),
};
export const individualKinds = [
  'Recebimento',
  'Devolução',
  'Ajuste positivo',
  'Ajuste negativo',
] as const;
export const bankKinds = ['Entrada bancária', 'Saída bancária'] as const;

export const operationSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('createPerson'), ...person }),
  z.strictObject({ type: z.literal('editPerson'), id, ...person }),
  z.strictObject({ type: z.literal('setActive'), id, active: z.boolean() }),
  z.strictObject({ type: z.literal('individual'), id, kind: z.enum(individualKinds), ...payment }),
  z.strictObject({ type: z.literal('bank'), kind: z.enum(bankKinds), ...payment }),
  z.strictObject({ type: z.literal('collective'), ...payment }),
  z.strictObject({ type: z.literal('reverse'), id, ...payment }),
  z.strictObject({
    type: z.literal('reverseCollective'),
    id,
    date,
    description: payment.description,
  }),
  z.strictObject({ type: z.literal('createGame'), ...game, amount: cents }),
  z.strictObject({ type: z.literal('editGame'), id, ...game }),
  z.strictObject({ type: z.literal('finishGame'), id, amount: cents, date }),
  z.strictObject({ type: z.literal('cancelGame'), id }),
  z.strictObject({ type: z.literal('correctGameCost'), id, ...payment }),
  z.strictObject({
    type: z.literal('settleGames'),
    ids: z.array(id).min(1),
    date,
    description: payment.description,
  }),
  z.strictObject({
    type: z.literal('reverseSettlement'),
    id,
    date,
    description: payment.description,
  }),
  z.strictObject({
    type: z.literal('pix'),
    pix: z
      .string()
      .trim()
      .max(140)
      .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u),
  }),
  z.strictObject({ type: z.literal('message') }),
]);

export type Operation = z.input<typeof operationSchema>;
export type ValidatedOperation = z.output<typeof operationSchema>;
export type Person = {
  id: string;
  name: string;
  phone: string;
  email: string;
  active: boolean;
  created: string;
};
export type Game = {
  id: string;
  description: string;
  draw: string;
  prize: number;
  forecast?: number;
  contribution: number;
  members: string[];
  created: string;
  closed?: string;
  registered?: string;
  status: 'Em andamento' | 'Finalizado' | 'Baixado' | 'Cancelado';
  obligation?: { original: number; current: number; date: string; events: ObligationEvent[] };
};
export type ObligationEvent = {
  id: string;
  kind: string;
  date: string;
  description: string;
  change: number;
};
export type Entry = {
  gameIds?: string[];
  operationId?: string;
  id: string;
  personId?: string;
  gameId?: string;
  collectiveId?: string;
  originalId?: string;
  kind: string;
  description: string;
  date: string;
  recorded: string;
  value: number;
  reversible?: boolean;
};
export type Event = {
  id: string;
  actor: string;
  kind: string;
  recorded: string;
  description: string;
  references: string[];
  before?: object;
  after?: object;
  financial?: import('./financial-audit.js').FinancialEvidence;
  bankChange?: number;
  invoicesChange?: number;
  contributionChange?: number;
};
export type Snapshot = {
  revision: number;
  people: Person[];
  games: Game[];
  entries: Entry[];
  history: Event[];
  pix: string;
};
export type Preview = {
  revision: number;
  token?: string;
  idempotencyKey?: string;
  operation: Operation;
  lines: string[];
  warning?: string;
  person?: { name: string; before: number; after: number };
  before: Balances;
  after: Balances;
};
export type Balances = {
  bank: number;
  invoices: number;
  contribution: number;
  forecast: number;
  difference: number;
};
export interface BolaoSource {
  read(): Snapshot;
  preview(operation: Operation): Preview;
  confirm(preview: Preview): Snapshot;
  reset(): Snapshot;
}

export type AuditPage = { events: Event[]; page: number; pages: number };
export interface WorkspaceSource {
  generateMessage(): Promise<{ text: string; revision: number; state: Snapshot }>;
  preview(operation: Operation): Preview | Promise<Preview>;
  confirm(preview: Preview): Snapshot | Promise<Snapshot>;
  reset?(): Snapshot;
}
