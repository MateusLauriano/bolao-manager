import type { Game, ValidatedOperation, Person } from '../contracts/bolao.js';

export type FinancialKind =
  | 'opening'
  | 'receipt'
  | 'refund'
  | 'positive_adjustment'
  | 'negative_adjustment'
  | 'bank_deposit'
  | 'bank_withdrawal'
  | 'collective_credit'
  | 'collective_reversal'
  | 'individual_reversal'
  | 'bank_reversal'
  | 'game_charge'
  | 'game_finalize'
  | 'game_cancel'
  | 'game_cost_reversal';

export const labels: Record<FinancialKind, string> = {
  opening: 'Saldo Inicial',
  receipt: 'Recebimento',
  refund: 'Devolução',
  positive_adjustment: 'Ajuste positivo',
  negative_adjustment: 'Ajuste negativo',
  bank_deposit: 'Entrada bancária',
  bank_withdrawal: 'Saída bancária',
  collective_credit: 'Crédito coletivo',
  collective_reversal: 'Estorno coletivo',
  individual_reversal: 'Estorno',
  bank_reversal: 'Estorno',
  game_charge: 'Cobrança de jogo',
  game_finalize: 'Custo de jogo',
  game_cancel: 'Cancelamento de jogo',
  game_cost_reversal: 'Estorno',
};

export type Posting = {
  id: string;
  personId?: string;
  value: bigint;
};

export type Movement = {
  id: string;
  gameId?: string;
  originalId?: string;
  type: FinancialKind;
  date: string;
  recorded: string;
  description: string;
  postings: Posting[];
  beneficiaries?: string[];
};

export type PoolState = {
  revision: bigint;
  people: Person[];
  games: Game[];
  movements: Movement[];
};

export type FinancialDraft = Omit<Movement, 'id' | 'recorded' | 'postings'> & {
  postings: Omit<Posting, 'id'>[];
};

export type Plan = {
  description: string;
  person?: { before?: Person; after: Person };
  movement?: FinancialDraft;
  subject?: Person;
  lines?: string[];
  warning?: string;
};

export class RuleError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 409,
  ) {
    super(message);
  }
}

export const sumCents = (entries: readonly { value: bigint }[]) =>
  entries.reduce((total, entry) => total + entry.value, 0n);

export function balances(postings: readonly Omit<Posting, 'id'>[]) {
  let bank = 0n;
  let contribution = 0n;
  for (const entry of postings) {
    if (entry.personId) contribution += entry.value;
    else bank += entry.value;
  }
  return { bank, contribution, difference: bank - contribution };
}

export function exactNumber(value: bigint) {
  const result = Number(value);
  if (!Number.isSafeInteger(result))
    throw new RuleError('O valor ultrapassa o limite de centavos da aplicação.');
  return result;
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function moneyCents(value: bigint) {
  const magnitude = value < 0n ? -value : value;
  return money
    .formatToParts(value < 0n && magnitude < 100n ? -0 : value / 100n)
    .map((part) =>
      part.type === 'fraction' ? String(magnitude % 100n).padStart(2, '0') : part.value,
    )
    .join('');
}

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
export const localDay = (date: Date) => day.format(date);

export function findPerson(state: PoolState, id: string) {
  const person = state.people.find((item) => item.id === id);
  if (!person) throw new RuleError('Participante não encontrado.', 404);
  return person;
}

export function requireActive(state: PoolState, ids: string[]) {
  const inactive = ids.map((id) => findPerson(state, id)).filter((person) => !person.active);
  if (inactive.length)
    throw new RuleError(`Reative para continuar: ${inactive.map((p) => p.name).join(', ')}.`);
}

const individualTypes: Record<string, FinancialKind> = {
  Recebimento: 'receipt',
  Devolução: 'refund',
  'Ajuste positivo': 'positive_adjustment',
  'Ajuste negativo': 'negative_adjustment',
};
const individualReversible = new Set<FinancialKind>(Object.values(individualTypes));
const bankReversible = new Set<FinancialKind>(['bank_deposit', 'bank_withdrawal']);

export function reversible(type: FinancialKind, personId?: string) {
  return personId ? individualReversible.has(type) : bankReversible.has(type);
}

export function planOperation(
  state: PoolState,
  operation: ValidatedOperation,
  date: string,
  id: string,
): Plan {
  if ('date' in operation && operation.date > date) {
    throw new RuleError('A data efetiva não pode ser futura.', 400);
  }
  const postings = state.movements.flatMap((movement) => movement.postings);
  const individualBalance = (id: string) =>
    sumCents(postings.filter((entry) => entry.personId === id));
  switch (operation.type) {
    case 'createPerson':
    case 'editPerson': {
      const before = operation.type === 'editPerson' ? findPerson(state, operation.id) : undefined;
      const { name, phone, email } = operation;
      if (
        state.people.some(
          (person) =>
            person.id !== before?.id &&
            person.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'),
        )
      ) {
        throw new RuleError('Já existe um participante com esse nome.');
      }
      const after = { id, created: date, active: true, ...before, name, phone, email };
      return {
        person: { before, after },
        description: `${before ? 'Edição' : 'Cadastro'} de ${name}`,
      };
    }
    case 'setActive': {
      const before = findPerson(state, operation.id);
      if (before.active === operation.active)
        throw new RuleError('O participante já está nesse estado.');
      if (!operation.active) {
        const open = state.games.filter(
          (game) => game.status === 'Em andamento' && game.members.includes(before.id),
        );
        const reasons = [];
        if (individualBalance(before.id) !== 0n) reasons.push('o saldo precisa estar zerado');
        if (open.length)
          reasons.push(`há jogo em andamento: ${open.map((game) => game.description).join(', ')}`);
        if (reasons.length) throw new RuleError(`Inativação bloqueada: ${reasons.join('; ')}.`);
      }
      return {
        person: { before, after: { ...before, active: operation.active } },
        description: `${operation.active ? 'Reativação' : 'Inativação'} de ${before.name}`,
      };
    }
    case 'individual':
    case 'bank': {
      const { amount, date, description } = operation;
      const subject = operation.type === 'individual' ? findPerson(state, operation.id) : undefined;
      if (subject) requireActive(state, [subject.id]);
      const type =
        operation.type === 'individual'
          ? individualTypes[operation.kind]
          : operation.kind === 'Entrada bancária'
            ? 'bank_deposit'
            : 'bank_withdrawal';
      const value =
        BigInt(amount) *
        (['refund', 'negative_adjustment', 'bank_withdrawal'].includes(type) ? -1n : 1n);
      const next = [{ personId: subject?.id, value }];
      if (type === 'receipt' || type === 'refund') next.push({ personId: undefined, value });
      return {
        movement: { type, date, description, postings: next },
        subject,
        description: [operation.kind, subject?.name, description].filter(Boolean).join(' · '),
        warning:
          type === 'refund' && subject && individualBalance(subject.id) + value < 0n
            ? 'Esta devolução deixará o saldo individual negativo.'
            : undefined,
      };
    }
    case 'collective': {
      const active = state.people.filter((person) => person.active);
      if (!active.length) throw new RuleError('Cadastre ou reative pelo menos um participante.');
      const value = BigInt(operation.amount);
      const total = value * BigInt(active.length);
      return {
        movement: {
          type: 'collective_credit',
          date: operation.date,
          description: operation.description,
          beneficiaries: active.map((person) => person.id),
          postings: [...active.map((person) => ({ personId: person.id, value })), { value: total }],
        },
        description: `Crédito coletivo · ${operation.description}`,
        lines: [`${active.length} participantes × ${moneyCents(value)} = ${moneyCents(total)}`],
      };
    }
    case 'reverse':
    case 'reverseCollective': {
      const original = state.movements.find((movement) =>
        movement.postings.some((entry) => entry.id === operation.id),
      );
      const selected = original?.postings.find((entry) => entry.id === operation.id);
      if (!original || !selected) throw new RuleError('Lançamento não encontrado.', 404);
      const reversed = state.movements.filter((movement) => movement.originalId === original.id);
      const description = operation.description;
      if (operation.type === 'reverseCollective') {
        if (selected.personId || original.type !== 'collective_credit')
          throw new RuleError('Selecione o crédito coletivo original.');
        if (reversed.length) throw new RuleError('Este crédito coletivo já foi estornado.');
        const members = original.beneficiaries ?? [];
        requireActive(state, members);
        return {
          movement: {
            type: 'collective_reversal',
            date: operation.date,
            description,
            originalId: original.id,
            postings: original.postings.map(({ personId, value }) => ({ personId, value: -value })),
          },
          description: `Estorno coletivo · ${description}`,
          lines: [`Estorno integral para os ${members.length} beneficiários originais.`],
        };
      }
      if (!reversible(original.type, selected.personId))
        throw new RuleError('O lançamento selecionado não permite estorno.');
      const subject = selected.personId ? findPerson(state, selected.personId) : undefined;
      if (subject) requireActive(state, [subject.id]);
      const sign = selected.value > 0n ? 1n : -1n;
      const reversedValue = sumCents(
        reversed
          .flatMap((movement) => movement.postings)
          .filter((entry) => entry.personId === selected.personId),
      );
      const limit = (selected.value + reversedValue) * sign;
      const amount = BigInt(operation.amount);
      if (amount > limit)
        throw new RuleError(`Valor acima do limite estornável de ${moneyCents(limit)}.`);
      return {
        subject,
        movement: {
          type: subject ? 'individual_reversal' : 'bank_reversal',
          date: operation.date,
          description,
          originalId: original.id,
          postings: original.postings.map(({ personId, value }) => ({
            personId,
            value: value > 0n ? -amount : amount,
          })),
        },
        description: `Estorno de ${labels[original.type]} · ${description}`,
      };
    }
    default:
      throw new RuleError('Operação indisponível.', 400);
  }
}

export function financialEffects(state: PoolState, plan: Plan) {
  const before = state.movements.flatMap((movement) => movement.postings);
  const additions = plan.movement?.postings ?? [];
  for (const entry of additions) exactNumber(entry.value);
  const after = [...before, ...additions];
  const asNumbers = (postings: readonly Omit<Posting, 'id'>[]) => {
    const totals = balances(postings);
    return {
      bank: exactNumber(totals.bank),
      contribution: exactNumber(totals.contribution),
      difference: exactNumber(totals.difference),
    };
  };
  // Validate balances for every affected participant, also in bulk operations.
  const touched = new Set(additions.flatMap((entry) => (entry.personId ? [entry.personId] : [])));
  const individual = new Map<string, bigint>();
  for (const entry of after)
    if (entry.personId && touched.has(entry.personId)) {
      individual.set(entry.personId, (individual.get(entry.personId) ?? 0n) + entry.value);
    }
  for (const value of individual.values()) exactNumber(value);
  const subject = plan.subject;
  return {
    before: asNumbers(before),
    after: asNumbers(after),
    person: subject
      ? {
          name: subject.name,
          before: exactNumber(sumCents(before.filter((entry) => entry.personId === subject.id))),
          after: exactNumber(individual.get(subject.id) ?? 0n),
        }
      : undefined,
  };
}
