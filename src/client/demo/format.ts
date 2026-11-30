import { moneyCents } from '../../contracts/money';
import { whatsappMessage } from '../../contracts/whatsapp';
import { displayShare } from '../../contracts/prize';
import type { Entry, Game, Snapshot } from '../../contracts/bolao';

const zone = 'America/Sao_Paulo';
export const money = (value: number) => moneyCents(BigInt(Math.round(value)));
export function parseMoneyInput(input: string): number | undefined {
  const text = input.trim().replace(/^R\$\s*/, '');
  const brazilian = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text);
  const decimalPoint = /^(\d+)\.(\d{1,2})$/.exec(text);
  const parts = brazilian ?? decimalPoint;
  if (!parts) return undefined;

  const whole = BigInt(parts[1].replaceAll('.', ''));
  const fraction = BigInt((parts[2] ?? '').padEnd(2, '0'));
  const cents = Number(whole * 100n + fraction);
  return Number.isSafeInteger(cents) ? cents : undefined;
}

export function formatMoneyInput(input: string): string {
  const cents = parseMoneyInput(input);
  if (cents === undefined) return input;

  const value = BigInt(cents);
  return `${(value / 100n).toLocaleString('pt-BR')},${String(value % 100n).padStart(2, '0')}`;
}

export const day = (value: string) => value.split('-').reverse().join('/');
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
export const time = (value: string) => new Date(value).toLocaleString('pt-BR', { timeZone: zone });
export const byName = new Intl.Collator('pt-BR', { sensitivity: 'base' }).compare;
export const sum = (entries: Entry[]) =>
  Number(entries.reduce((total, entry) => total + BigInt(entry.value), 0n));
export const personBalance = (state: Snapshot, id: string) =>
  sum(state.entries.filter((entry) => entry.personId === id));
export function balances(state: Snapshot) {
  const bank = sum(state.entries.filter((entry) => !entry.personId));
  const contribution = sum(state.entries.filter((entry) => entry.personId));
  const invoices = Number(
    state.games.reduce(
      (total, game) =>
        total + BigInt(game.status === 'Finalizado' ? (game.obligation?.current ?? 0) : 0),
      0n,
    ),
  );
  return { bank, invoices, contribution, difference: bank - invoices - contribution };
}
export const share = (game: Game) => displayShare(game.prize, game.members.length);
export const openGames = (state: Snapshot) =>
  state.games.filter((game) => game.status === 'Em andamento');
export const peopleWithBalance = (state: Snapshot) =>
  state.people.map((person) => ({ ...person, balance: personBalance(state, person.id) }));
export const whatsapp = (state: Snapshot) =>
  whatsappMessage(
    state.games,
    state.pix,
    peopleWithBalance(state).map((person) => ({
      ...person,
      balance: BigInt(person.balance),
    })),
    new Date(),
  );
export const collectives = (state: Snapshot) =>
  state.entries.filter((entry) => entry.kind === 'Crédito coletivo' && !entry.personId);
export const reversed = (state: Snapshot, id: string) =>
  state.entries.filter((entry) => entry.originalId === id);
export const remaining = (state: Snapshot, entry: Entry) =>
  Math.abs(entry.value) -
  reversed(state, entry.id)
    .filter((item) => item.kind === 'Estorno')
    .reduce((total, item) => total + Math.abs(item.value), 0);
