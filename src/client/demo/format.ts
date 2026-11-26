import type { Entry, Game, Snapshot } from '../../contracts/bolao';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const zone = 'America/Sao_Paulo';
export const money = (value: number) => currency.format(value / 100);
export const day = (value: string) => value.split('-').reverse().join('/');
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
export const time = (value: string) => new Date(value).toLocaleString('pt-BR', { timeZone: zone });
export const byName = new Intl.Collator('pt-BR', { sensitivity: 'base' }).compare;
export const sum = (entries: Entry[]) => entries.reduce((total, entry) => total + entry.value, 0);
export const personBalance = (state: Snapshot, id: string) =>
  sum(state.entries.filter((entry) => entry.personId === id));
export function balances(state: Snapshot) {
  const bank = sum(state.entries.filter((entry) => !entry.personId));
  const contribution = sum(state.entries.filter((entry) => entry.personId));
  return { bank, contribution, difference: bank - contribution };
}
export const share = (game: Game) => game.prize / (game.members.length + 1);
export const openGames = (state: Snapshot) =>
  state.games.filter((game) => game.status === 'Em andamento');
export const peopleWithBalance = (state: Snapshot) =>
  state.people.map((person) => ({ ...person, balance: personBalance(state, person.id) }));
export function whatsapp(state: Snapshot) {
  const games = openGames(state)
    .sort((a, b) => a.draw.localeCompare(b.draw) || a.id.localeCompare(b.id))
    .map((game) =>
      [
        `🍀 ${game.description}`,
        `📅 Sorteio: ${day(game.draw)}`,
        `💰 Estimativa: ${money(game.prize)}`,
        `👤 Por pessoa: ${money(share(game))}`,
        `💵 Contribuição: ${money(game.contribution)}`,
      ].join('\n'),
    );
  const debtors = peopleWithBalance(state)
    .filter((person) => person.balance < 0)
    .sort((a, b) => byName(a.name, b.name))
    .map((person) => `❌ ${person.name}: ${money(person.balance)}`);
  return [
    ...games,
    `⚠️ PIX: ${state.pix || 'Não configurado'} ⚠️`,
    ['📋 Situação dos pagamentos:', ...(debtors.length ? debtors : ['Sem pendências.'])].join('\n'),
  ].join('\n\n');
}
export const collectives = (state: Snapshot) =>
  state.entries.filter((entry) => entry.kind === 'Crédito coletivo' && !entry.personId);
export const reversed = (state: Snapshot, id: string) =>
  state.entries.filter((entry) => entry.originalId === id);
export const remaining = (state: Snapshot, entry: Entry) =>
  Math.abs(entry.value) -
  reversed(state, entry.id)
    .filter((item) => item.kind === 'Estorno')
    .reduce((total, item) => total + Math.abs(item.value), 0);
