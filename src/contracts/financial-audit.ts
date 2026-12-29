import { z } from 'zod';
import type { Balances, Operation } from './bolao.js';

const state = z.object({
  bank: z.int(),
  invoices: z.int().nonnegative(),
  contribution: z.int(),
  forecast: z.int().nonnegative(),
});

export const financialV1 = z.object({
  version: z.literal(1),
  revision: z.int().positive(),
  before: state,
  after: state,
});
export type FinancialEvidence = z.infer<typeof financialV1>;

export function financialEvidence(
  type: Operation['type'],
  revision: number,
  before: Balances,
  after: Balances,
) {
  if (!hasFinancialImpact(type)) return undefined;
  // Keep only the four aggregate inputs for each state.
  return financialV1.parse({ version: 1, revision, before, after });
}

export function hasFinancialImpact(type: string) {
  return ![
    'createPerson',
    'editPerson',
    'setActive',
    'revokeParticipantAccess',
    'pix',
    'message',
  ].includes(type);
}

// Freeze the interpretation of v1 independently of future operational formulas.
export function auditBalancesV1(values: FinancialEvidence['before']) {
  const bank = BigInt(values.bank);
  const invoices = BigInt(values.invoices);
  const contribution = BigInt(values.contribution);
  const forecast = BigInt(values.forecast);
  return {
    bank,
    invoices,
    contribution,
    forecast,
    difference: bank - invoices - contribution - forecast,
  };
}
