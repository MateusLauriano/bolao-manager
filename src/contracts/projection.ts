import type { Game } from './bolao.js';

export function forecastOf(game?: Game) {
  return game?.status === 'Em andamento' ? BigInt(game.forecast ?? 0) : 0n;
}

export function projectedBalances(
  bank: bigint,
  invoices: bigint,
  contribution: bigint,
  forecast: bigint,
) {
  return {
    bank,
    invoices,
    contribution,
    forecast,
    difference: bank - invoices - contribution - forecast,
  };
}
