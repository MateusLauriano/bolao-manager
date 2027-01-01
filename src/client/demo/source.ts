import { financialEvidence } from '../../contracts/financial-audit.js';
import {
  duplicateEmailMessage,
  emailInUse,
  labels,
  localDay,
  obligationPlan,
  validateReversalDate,
  type Movement,
} from '../../domain/bolao';
import {
  operationSchema,
  type BolaoSource,
  type Entry,
  type Event,
  type Game,
  type Operation,
  type Person,
  type Preview,
  type Snapshot,
} from '../../contracts/bolao';
import { fixtures } from './fixtures';
import {
  balances,
  collectives,
  money,
  openGames,
  personBalance,
  remaining,
  reversed,
  share,
} from './format';

const fields: Record<string, string> = {
  name: 'Nome',
  email: 'E-mail',
  phone: 'Telefone',
  amount: 'Valor',
  prize: 'Prêmio',
  forecast: 'Valor previsto do jogo',
  date: 'Data efetiva',
  draw: 'Data do sorteio',
  description: 'Descrição ou motivo',
};
const invalid = (message: string): never => {
  throw new Error(message);
};

function simulate(state: Snapshot, input: Operation, date: string, recorded: string) {
  const validation = operationSchema.safeParse(input);
  if (!validation.success) {
    invalid(
      validation.error.issues
        .map(
          (issue) => `${fields[String(issue.path[0])] || 'Operação'}: verifique o valor informado.`,
        )
        .join(' '),
    );
  }
  const operation = operationSchema.parse(input);
  if ('date' in operation && operation.date > date) invalid('A data efetiva não pode ser futura.');
  const next = structuredClone(state);
  next.revision++;
  const id = 'D' + next.revision;
  const event: Event = {
    id,
    actor: 'Administrador demo',
    kind: operation.type,
    recorded,
    description: '',
    references: [],
    bankChange: 0,
    contributionChange: 0,
  };
  const lines: string[] = [];
  function add(entry: Omit<Entry, 'id' | 'recorded' | 'date'> & { date?: string }) {
    const item = { date, ...entry, id: `${id}-${next.entries.length}`, recorded };
    next.entries.push(item);
    event.references.push(item.id);
    return item;
  }
  const person = (id: string) =>
    next.people.find((candidate) => candidate.id === id) ?? invalid('Participante não encontrado.');
  const game = (id: string) =>
    next.games.find((candidate) => candidate.id === id) ?? invalid('Jogo não encontrado.');
  const active = next.people.filter((person) => person.active);
  const requireActive = (ids: string[]) => {
    const names = ids
      .map(person)
      .filter((item) => !item.active)
      .map((item) => item.name);
    if (names.length) invalid(`Reative para continuar: ${names.join(', ')}.`);
  };
  const requireOpen = (item: Game) => {
    if (item.status !== 'Em andamento') invalid('O jogo já foi encerrado.');
  };
  let warning: string | undefined;
  let subject: Person | undefined;
  switch (operation.type) {
    case 'createPerson':
    case 'editPerson': {
      const name = operation.name.toLocaleLowerCase('pt-BR');
      const editing = operation.type === 'editPerson' ? person(operation.id) : undefined;
      if (
        next.people.some(
          (item) => item.id !== editing?.id && item.name.toLocaleLowerCase('pt-BR') === name,
        )
      )
        invalid('Já existe um participante com esse nome.');
      if (emailInUse(next.people, operation.email, editing?.id)) invalid(duplicateEmailMessage);
      const contact = { name: operation.name, phone: operation.phone, email: operation.email };
      if (editing) {
        event.before = { ...editing };
        Object.assign(editing, contact);
        subject = editing;
      } else {
        subject = { id, ...contact, active: true, created: date };
        next.people.push(subject);
      }
      event.after = { ...subject };
      event.description = `${editing ? 'Edição' : 'Cadastro'} de ${subject.name}`;
      break;
    }
    case 'setActive': {
      subject = person(operation.id);
      if (subject.active === operation.active) invalid('O participante já está nesse estado.');
      if (!operation.active) {
        const games = openGames(next).filter((item) => item.members.includes(operation.id));
        const reasons = [];
        if (personBalance(next, subject.id) !== 0) reasons.push('o saldo precisa estar zerado');
        if (games.length)
          reasons.push(`há jogo em andamento: ${games.map((item) => item.description).join(', ')}`);
        if (reasons.length) invalid(`Inativação bloqueada: ${reasons.join('; ')}.`);
      }
      event.before = { active: subject.active };
      subject.active = operation.active;
      event.after = { active: subject.active };
      event.description = `${subject.active ? 'Reativação' : 'Inativação'} de ${subject.name}`;
      break;
    }
    case 'individual':
    case 'bank': {
      const { type, kind, amount, date, description } = operation;
      if (type === 'individual') {
        subject = person(operation.id);
        requireActive([subject.id]);
      }
      const positive =
        kind === 'Recebimento' || kind === 'Ajuste positivo' || kind === 'Entrada bancária';
      const entry = {
        kind,
        value: positive ? amount : -amount,
        date,
        description,
        reversible: true,
      };
      const original = add({ ...entry, personId: subject?.id });
      if (kind === 'Recebimento' || kind === 'Devolução') {
        add({ ...entry, reversible: false, originalId: original.id });
      }
      event.description = subject
        ? `${kind} · ${subject.name} · ${description}`
        : `${kind} · ${description}`;
      break;
    }
    case 'collective': {
      if (!active.length) invalid('Cadastre ou reative pelo menos um participante.');
      const { amount, date, description } = operation;
      const entry = { kind: 'Crédito coletivo', date, description, collectiveId: id };
      add({ ...entry, value: amount * active.length });
      active.forEach((item) => add({ ...entry, personId: item.id, value: amount }));
      lines.push(
        `${active.length} participantes × ${money(amount)} = ${money(amount * active.length)}`,
      );
      event.description = `Crédito coletivo · ${description}`;
      break;
    }
    case 'reverse': {
      const original =
        next.entries.find((item) => item.id === operation.id && item.reversible) ??
        invalid('O lançamento selecionado não permite estorno.');
      const limit = remaining(next, original);
      if (operation.amount > limit) invalid(`Valor acima do limite estornável de ${money(limit)}.`);
      if (original.personId) {
        subject = person(original.personId);
        requireActive([subject.id]);
      }
      validateReversalDate(operation.date, original.date);
      const linkedBank = next.entries.find(
        (entry) =>
          !entry.personId &&
          entry.originalId === original.id &&
          (entry.kind === 'Recebimento' || entry.kind === 'Devolução'),
      );
      const entry = {
        date: operation.date,
        description: operation.description,
        kind: 'Estorno',
        value: -Math.sign(original.value) * operation.amount,
        personId: original.personId,
        gameId: original.gameId,
        originalId: original.id,
      };
      add(entry);
      if (linkedBank) add({ ...entry, personId: undefined, originalId: linkedBank.id });
      event.references.push(original.id);
      event.description = `Estorno de ${original.kind} · ${operation.description}`;
      break;
    }
    case 'reverseCollective': {
      const original =
        collectives(next).find((item) => item.id === operation.id) ??
        invalid('Crédito coletivo não encontrado.');
      if (reversed(next, original.id).length) invalid('Este crédito coletivo já foi estornado.');
      const credits = next.entries.filter((entry) => entry.collectiveId === original.collectiveId);
      const members = credits.flatMap((entry) => (entry.personId ? [entry.personId] : []));
      requireActive(members);
      validateReversalDate(operation.date, original.date);
      credits.forEach((entry) =>
        add({
          personId: entry.personId,
          collectiveId: entry.collectiveId,
          originalId: entry.id,
          date: operation.date,
          description: operation.description,
          kind: 'Estorno coletivo',
          value: -entry.value,
        }),
      );
      lines.push(`Estorno integral para os ${members.length} beneficiários originais.`);
      event.references.push(original.id);
      event.description = `Estorno coletivo · ${operation.description}`;
      break;
    }
    case 'createGame': {
      if (!active.length) invalid('Cadastre ou reative pelo menos um participante.');
      const item: Game = {
        id,
        description: operation.description,
        draw: operation.draw,
        prize: operation.prize,
        forecast: operation.forecast ?? 0,
        contribution: operation.amount,
        members: active.map((item) => item.id),
        created: date,
        status: 'Em andamento',
      };
      next.games.push(item);
      item.members.forEach((personId) =>
        add({
          personId,
          gameId: id,
          description: item.description,
          kind: 'Cobrança de jogo',
          value: -item.contribution,
        }),
      );
      lines.push(
        `${item.members.length} participantes × ${money(item.contribution)} = ${money(item.members.length * item.contribution)}`,
        `Prêmio estimado por pessoa: ${money(share(item))} (inclui o administrador no rateio).`,
      );
      event.references.push(id);
      event.after = { ...item };
      event.description = `Cadastro de jogo · ${item.description}`;
      break;
    }
    case 'editGame':
    case 'finishGame':
    case 'cancelGame': {
      const item = game(operation.id);
      requireOpen(item);
      event.references.push(item.id);
      event.before = { ...item };
      if (operation.type === 'editGame') {
        Object.assign(item, {
          description: operation.description,
          draw: operation.draw,
          prize: operation.prize,
          forecast: operation.forecast ?? item.forecast ?? 0,
        });
        event.description = `Edição de jogo · ${item.description}`;
      } else if (operation.type === 'finishGame') {
        item.status = 'Finalizado';
        item.closed = date;
        item.obligation = {
          original: operation.amount,
          current: operation.amount,
          date: operation.date,
          events: [
            {
              id,
              kind: labels.game_finalize,
              date: operation.date,
              description: item.description,
              change: operation.amount,
            },
          ],
        };
        event.description = `Finalização de jogo · ${item.description}`;
      } else {
        requireActive(item.members);
        item.status = 'Cancelado';
        item.closed = date;
        const charges = next.entries.filter(
          (entry) => entry.gameId === item.id && entry.kind === 'Cobrança de jogo',
        );
        charges.forEach((entry) =>
          add({
            personId: entry.personId,
            gameId: item.id,
            originalId: entry.id,
            kind: 'Cancelamento de jogo',
            description: item.description,
            value: -entry.value,
          }),
        );
        lines.push(`Devolução de ${money(item.contribution)} para cada participante original.`);
        event.description = `Cancelamento de jogo · ${item.description}`;
      }
      event.after = { ...item };
      break;
    }
    case 'correctGameCost':
    case 'settleGames':
    case 'reverseSettlement': {
      const movements: Movement[] = next.entries
        .filter((entry) => !entry.personId)
        .map((entry) => ({
          id: entry.id,
          date: entry.date,
          recorded: entry.recorded,
          description: entry.description,
          type: entry.kind === labels.game_settlement ? 'game_settlement' : 'bank_deposit',
          originalId: entry.originalId,
          postings: [{ id: entry.id, value: BigInt(entry.value) }],
          obligations: entry.gameIds?.map((gameId) => ({
            gameId,
            value: BigInt(
              game(gameId).obligation!.events.find((event) => event.id === entry.id)!.change,
            ),
          })),
        }));
      const plan = obligationPlan(
        { revision: BigInt(state.revision), people: next.people, games: next.games, movements },
        operation,
      );
      const draft = plan.movement!;
      const posting = draft.postings[0];
      const bankEntry =
        posting &&
        add({
          kind: labels[draft.type],
          date: draft.date,
          description: draft.description,
          value: Number(posting.value),
          originalId: draft.originalId,
          gameIds: draft.obligations?.map(({ gameId }) => gameId),
        });
      for (const { gameId, value } of draft.obligations ?? []) {
        const item = game(gameId);
        const obligation = item.obligation!;
        if (operation.type === 'correctGameCost') obligation.current += Number(value);
        if (plan.financialGames) item.status = plan.financialGames.status;
        obligation.events.push({
          id: bankEntry?.id ?? id,
          kind: labels[draft.type],
          date: draft.date,
          description: draft.description,
          change: Number(value),
        });
        event.references.push(gameId);
      }
      event.description = plan.description;
      lines.push(...(plan.lines ?? []));
      warning = plan.warning;
      break;
    }
    case 'pix':
      event.before = { pix: next.pix };
      next.pix = operation.pix;
      event.after = { pix: next.pix };
      event.description = 'Configuração de PIX atualizada';
      break;
    case 'message':
      event.description = 'Mensagem para WhatsApp gerada';
      break;
  }
  if (subject) event.references.push(subject.id);
  const before = balances(state);
  const after = balances(next);
  event.financial = financialEvidence(operation.type, next.revision, before, after);
  event.invoicesChange = after.invoices - before.invoices;
  event.bankChange = after.bank - before.bank;
  event.contributionChange = after.contribution - before.contribution;
  next.history.push(event);
  const preview: Preview = {
    revision: state.revision,
    token: date,
    operation,
    lines: [event.description, ...lines],
    before,
    after,
    warning,
    person: subject && {
      name: subject.name,
      before: personBalance(state, subject.id),
      after: personBalance(next, subject.id),
    },
  };
  if (
    operation.type === 'individual' &&
    operation.kind === 'Devolução' &&
    preview.person &&
    preview.person.after < 0
  ) {
    preview.warning = 'Esta devolução deixará o saldo individual negativo.';
  }
  return { next, preview };
}

export function createDemoSource(): BolaoSource {
  let state = fixtures();
  return {
    read: () => structuredClone(state),
    preview(operation) {
      const now = new Date();
      return simulate(state, operation, localDay(now), now.toISOString()).preview;
    },
    confirm(preview) {
      if (preview.revision !== state.revision) invalid('Os dados mudaram. Gere uma nova prévia.');
      const now = new Date();
      const date = localDay(now);
      if (preview.token !== date) invalid('O dia mudou. Gere uma nova prévia.');
      state = simulate(state, preview.operation, date, now.toISOString()).next;
      return this.read();
    },
    reset() {
      state = { ...fixtures(), revision: state.revision + 1 };
      return this.read();
    },
  };
}
