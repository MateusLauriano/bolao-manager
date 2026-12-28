import { forecastOf, projectedBalances } from '../contracts/projection.js';
import { moneyCents } from '../contracts/money.js';
import { whatsappMessage } from '../contracts/whatsapp.js';
import { displayShare } from '../contracts/prize.js';
import {
  normalizeEmail,
  type Game,
  type ValidatedOperation,
  type Person,
} from '../contracts/bolao.js';

export const accessStatuses = ['Habilitado', 'Não habilitado', 'Bloqueado'] as const;

export function participantAccess({ active, email }: Pick<Person, 'active' | 'email'>) {
  if (!active) return 'Bloqueado';
  return email.trim() ? 'Habilitado' : 'Não habilitado';
}

export function emailInUse(people: Person[], email: string, editingId?: string) {
  return Boolean(
    email &&
    people.some((person) => person.id !== editingId && normalizeEmail(person.email) === email),
  );
}

export const duplicateEmailMessage = 'Já existe um participante com esse e-mail.';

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
  | 'game_cost_reversal'
  | 'game_cost_correction'
  | 'game_settlement'
  | 'game_settlement_reversal';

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
  game_cost_correction: 'Correção de custo',
  game_settlement: 'Baixa financeira de jogos',
  game_settlement_reversal: 'Estorno de baixa financeira',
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
  obligations?: { gameId: string; value: bigint }[];
};

export type PoolState = {
  revision: bigint;
  pix?: string;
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
  game?: { before?: Game; after: Game };
  movement?: FinancialDraft;
  financialGames?: { ids: string[]; status: 'Finalizado' | 'Baixado' };
  subject?: Person;
  lines?: string[];
  warning?: string;
  pix?: string;
  message?: string;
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

export function balances(postings: readonly Omit<Posting, 'id'>[], invoices = 0n, forecast = 0n) {
  let bank = 0n;
  let contribution = 0n;
  for (const entry of postings) {
    if (entry.personId) contribution += entry.value;
    else bank += entry.value;
  }
  return projectedBalances(bank, invoices, contribution, forecast);
}

export function exactNumber(value: bigint) {
  const result = Number(value);
  if (!Number.isSafeInteger(result))
    throw new RuleError('O valor ultrapassa o limite de centavos da aplicação.');
  return result;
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

export function validateReversalDate(date: string, originalDate: string) {
  if (date < originalDate)
    throw new RuleError(
      'A data do estorno deve ser igual ou posterior à data da operação original.',
    );
}

export function reversible(type: FinancialKind, personId?: string) {
  return personId ? individualReversible.has(type) : bankReversible.has(type);
}

function findGame(state: PoolState, id: string) {
  const game = state.games.find((item) => item.id === id);
  if (!game) throw new RuleError('Jogo não encontrado.', 404);
  return game;
}

function gamePlan(
  state: PoolState,
  operation: Extract<
    ValidatedOperation,
    { type: 'createGame' | 'editGame' | 'finishGame' | 'cancelGame' }
  >,
  date: string,
  id: string,
): Plan {
  if (operation.type === 'createGame') {
    const members = state.people.filter((person) => person.active).map((person) => person.id);
    if (!members.length) throw new RuleError('Cadastre ou reative pelo menos um participante.');
    const after: Game = {
      id,
      description: operation.description,
      draw: operation.draw,
      prize: operation.prize,
      forecast: operation.forecast ?? 0,
      contribution: operation.amount,
      members,
      created: date,
      status: 'Em andamento',
    };
    const contribution = BigInt(after.contribution);
    const estimated = BigInt(displayShare(after.prize, members.length));
    return {
      game: { after },
      description: `Cadastro de jogo · ${after.description}`,
      lines: [
        `${members.length} participantes × ${moneyCents(contribution)} = ${moneyCents(contribution * BigInt(members.length))}`,
        `Prêmio estimado por pessoa: ${moneyCents(estimated)} (inclui o administrador no rateio).`,
      ],
      movement: {
        type: 'game_charge',
        gameId: id,
        date,
        description: after.description,
        postings: members.map((personId) => ({ personId, value: -contribution })),
      },
    };
  }
  const before = findGame(state, operation.id);
  if (before.status !== 'Em andamento') throw new RuleError('O jogo já foi encerrado.');
  if (operation.type === 'editGame') {
    const after = {
      ...before,
      description: operation.description,
      draw: operation.draw,
      prize: operation.prize,
      forecast: operation.forecast ?? before.forecast ?? 0,
    };
    return {
      game: { before, after },
      description: `Edição de jogo · ${after.description}`,
      lines: [
        `Prêmio estimado por pessoa: ${moneyCents(BigInt(displayShare(after.prize, after.members.length)))}.`,
      ],
    };
  }
  if (operation.type === 'finishGame') {
    return {
      game: { before, after: { ...before, status: 'Finalizado', closed: date } },
      description: `Finalização de jogo · ${before.description}`,
      movement: {
        type: 'game_finalize',
        gameId: before.id,
        date: operation.date,
        description: before.description,
        postings: [],
        obligations: [{ gameId: before.id, value: BigInt(operation.amount) }],
      },
    };
  }
  requireActive(state, before.members);
  const charge = state.movements.find(
    (movement) => movement.gameId === before.id && movement.type === 'game_charge',
  );
  if (!charge) throw new RuleError('Cobrança original do jogo não encontrada.');
  return {
    game: { before, after: { ...before, status: 'Cancelado', closed: date } },
    description: `Cancelamento de jogo · ${before.description}`,
    lines: [
      `Devolução de ${moneyCents(BigInt(before.contribution))} para cada participante original.`,
    ],
    movement: {
      type: 'game_cancel',
      gameId: before.id,
      date,
      description: before.description,
      originalId: charge.id,
      postings: charge.postings.map(({ personId, value }) => ({ personId, value: -value })),
    },
  };
}

export function planOperation(
  state: PoolState,
  operation: ValidatedOperation,
  now: Date,
  id: string,
): Plan {
  const date = localDay(now);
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
      if (emailInUse(state.people, email, before?.id)) throw new RuleError(duplicateEmailMessage);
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
    case 'createGame':
    case 'editGame':
    case 'finishGame':
    case 'cancelGame':
      return gamePlan(state, operation, date, id);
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
        validateReversalDate(operation.date, original.date);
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
      validateReversalDate(operation.date, original.date);
      return {
        subject,
        movement: {
          type: subject ? 'individual_reversal' : 'bank_reversal',
          gameId: original.gameId,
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
    case 'correctGameCost':
    case 'settleGames':
    case 'reverseSettlement':
      return obligationPlan(state, operation);
    case 'pix':
      return { pix: operation.pix, description: 'Configuração de PIX atualizada' };
    case 'message': {
      const balances = new Map<string, bigint>();
      for (const entry of postings) {
        if (entry.personId)
          balances.set(entry.personId, (balances.get(entry.personId) ?? 0n) + entry.value);
      }
      return {
        description: 'Mensagem para WhatsApp gerada',
        message: whatsappMessage(
          state.games,
          state.pix ?? '',
          state.people.map((person) => ({
            ...person,
            balance: balances.get(person.id) ?? 0n,
          })),
          now,
        ),
      };
    }
    default:
      throw new RuleError('Operação indisponível.', 400);
  }
}

export function obligationPlan(
  state: PoolState,
  operation: Extract<
    ValidatedOperation,
    { type: 'correctGameCost' | 'settleGames' | 'reverseSettlement' }
  >,
): Plan {
  const { date, description } = operation;
  if (operation.type === 'reverseSettlement') {
    const original = state.movements.find(
      (movement) =>
        movement.type === 'game_settlement' &&
        movement.postings.some((posting) => posting.id === operation.id),
    );
    if (!original?.obligations?.length)
      throw new RuleError('Baixa financeira não encontrada.', 404);
    if (state.movements.some((movement) => movement.originalId === original.id))
      throw new RuleError('Esta baixa já foi estornada.');
    if (date < original.date)
      throw new RuleError('A data do estorno deve ser igual ou posterior à da baixa.');
    const ids = original.obligations.map(({ gameId }) => gameId);
    if (ids.some((id) => findGame(state, id).status !== 'Baixado'))
      throw new RuleError('Os jogos da baixa precisam estar baixados.');
    return {
      description: `Estorno de baixa financeira · ${description}`,
      lines: [`${ids.length} jogo(s) voltam para Finalizado.`],
      financialGames: { ids, status: 'Finalizado' },
      movement: {
        type: 'game_settlement_reversal',
        date,
        description,
        originalId: original.id,
        postings: original.postings.map(({ value }) => ({ value: -value })),
        obligations: original.obligations.map(({ gameId, value }) => ({ gameId, value: -value })),
      },
    };
  }
  const ids = operation.type === 'correctGameCost' ? [operation.id] : operation.ids;
  if (new Set(ids).size !== ids.length) throw new RuleError('Há jogos repetidos na seleção.');
  const selected = ids.map((id) => {
    const game = findGame(state, id);
    if (game.status !== 'Finalizado' || !game.obligation)
      throw new RuleError('A operação exige jogos finalizados com obrigação em aberto.');
    if (date < game.obligation.date)
      throw new RuleError(
        'A data efetiva deve ser igual ou posterior à constituição da obrigação.',
      );
    return { game, obligation: game.obligation };
  });
  if (operation.type === 'correctGameCost') {
    const [{ game, obligation }] = selected;
    const change = BigInt(operation.amount) - BigInt(obligation.current);
    if (!change) throw new RuleError('Informe um custo diferente do custo vigente.');
    return {
      description: `Correção de custo · ${game.description} · ${description}`,
      lines: [
        `Custo vigente: ${moneyCents(BigInt(obligation.current))} → ${moneyCents(BigInt(operation.amount))}`,
      ],
      movement: {
        type: 'game_cost_correction',
        date,
        description,
        postings: [],
        obligations: [{ gameId: game.id, value: change }],
      },
    };
  }
  const obligations = selected.map(({ game, obligation }) => ({
    gameId: game.id,
    value: -BigInt(obligation.current),
  }));
  const value = sumCents(obligations);
  return {
    description: `Baixa financeira de jogos · ${description}`,
    lines: [
      `${ids.length} jogo(s) · ${moneyCents(-value)}`,
      ...selected.map(
        ({ game, obligation }) => `${game.description} · ${moneyCents(BigInt(obligation.current))}`,
      ),
    ],
    warning:
      balances(state.movements.flatMap((movement) => movement.postings)).bank + value < 0n
        ? 'Esta baixa deixará o saldo bancário negativo.'
        : undefined,
    financialGames: { ids, status: 'Baixado' },
    movement: { type: 'game_settlement', date, description, postings: [{ value }], obligations },
  };
}

export function financialEffects(state: PoolState, plan: Plan) {
  const before = state.movements.flatMap((movement) => movement.postings);
  const additions = plan.movement?.postings ?? [];
  for (const entry of additions) exactNumber(entry.value);
  const changes = balances(additions);
  exactNumber(changes.bank);
  exactNumber(changes.contribution);
  const after = [...before, ...additions];
  const openInvoices = sumCents(state.movements.flatMap((movement) => movement.obligations ?? []));
  const nextInvoices = openInvoices + sumCents(plan.movement?.obligations ?? []);
  if (nextInvoices < 0n) throw new RuleError('Saldo de faturas inválido.');
  const forecast = state.games.reduce((total, g) => total + forecastOf(g), 0n);
  const nextForecast = forecast - forecastOf(plan.game?.before) + forecastOf(plan.game?.after);
  const asNumbers = (
    postings: readonly Omit<Posting, 'id'>[],
    invoices: bigint,
    projected: bigint,
  ) => {
    const totals = balances(postings, invoices, projected);
    return {
      bank: exactNumber(totals.bank),
      invoices: exactNumber(totals.invoices),
      contribution: exactNumber(totals.contribution),
      forecast: exactNumber(totals.forecast),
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
    before: asNumbers(before, openInvoices, forecast),
    after: asNumbers(after, nextInvoices, nextForecast),
    person: subject
      ? {
          name: subject.name,
          before: exactNumber(sumCents(before.filter((entry) => entry.personId === subject.id))),
          after: exactNumber(individual.get(subject.id) ?? 0n),
        }
      : undefined,
  };
}
