import { auditBalancesV1, hasFinancialImpact } from '../../contracts/financial-audit';
import { moneyCents } from '../../contracts/money';
import { PeriodFilters } from '../PeriodFilters';
import { defaultConsultationPeriod } from '../consultation-period';
import { useMemo, useState } from 'react';
import type { Entry, Game, Snapshot } from '../../contracts/bolao';
import { accessStatuses, participantAccess } from '../../domain/bolao';
import { Amount, BalanceCards, Empty, Ledger } from './components';
import {
  balances,
  byName,
  collectives,
  day,
  money,
  openGames,
  peopleWithBalance,
  personBalance,
  remaining,
  reversed,
  share,
  time,
} from './format';
import { ParticipantAccess } from './ParticipantAccess';
import { indexLedger } from './ledger-context';
import type { Action } from './forms';

type Props = { state: Snapshot; act: (action: Action) => void };
const gameStates = ['Em andamento', 'Finalizado', 'Baixado', 'Cancelado'] as const;
const gameUrl = (id: string) => '#/jogos/' + id;
const personUrl = (id: string) => '#/participantes/' + id;

function GameRows({ games }: { games: Game[] }) {
  return games.length ? (
    <ul className="ongoing-games">
      {games.map((game) => (
        <li key={game.id}>
          <a
            className="ongoing-game game-list-card"
            href={gameUrl(game.id)}
            aria-labelledby={'game-name-' + game.id}
          >
            <div className="ongoing-game-heading">
              <h3 id={'game-name-' + game.id}>{game.description}</h3>
              <p>
                {game.status} · Sorteio {day(game.draw)}
              </p>
            </div>
            <span className="cash-chevron" aria-hidden="true" />
            <dl className="game-list-values">
              <div>
                <dt>Estimativa do prêmio</dt>
                <dd>
                  <Amount value={game.prize} />
                </dd>
              </div>
              <div>
                <dt>Por pessoa</dt>
                <dd>
                  <Amount value={share(game)} />
                </dd>
              </div>
              <div>
                <dt>Contribuição</dt>
                <dd>
                  <Amount value={game.contribution} />
                </dd>
              </div>
            </dl>
          </a>
        </li>
      ))}
    </ul>
  ) : (
    <Empty>Nenhum jogo encontrado.</Empty>
  );
}

function OngoingGames({ games }: { games: Game[] }) {
  if (!games.length) {
    return (
      <div className="dashboard-empty">
        <Empty>Nenhum jogo encontrado.</Empty>
        <p className="muted">Estimativa por pessoa: Não aplicável.</p>
      </div>
    );
  }

  return (
    <ul className="ongoing-games">
      {games.map((game) => (
        <li key={game.id}>
          <a
            className="ongoing-game"
            href={gameUrl(game.id)}
            aria-labelledby={'ongoing-' + game.id}
          >
            <span className="ongoing-game-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="29"
                height="29"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 6c-4-5-10 0-6 4-6 1-4 8 1 7 0 5 7 5 7 0 6 2 9-5 4-7 3-5-3-8-6-4Zm1 11c0 2-1 4-3 5" />
              </svg>
            </span>
            <div className="ongoing-game-heading">
              <h3 id={'ongoing-' + game.id}>{game.description}</h3>
              <p>
                Sorteio em <time dateTime={game.draw}>{day(game.draw)}</time>
              </p>
              <p>{money(share(game))} por pessoa</p>
            </div>
            <span className="cash-chevron" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

const quickActions = [
  {
    label: 'Novo jogo',
    action: 'createGame',
    icon: 'M12 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM7 21l2-3m8 3-2-3M10 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm-2 5h.01m8 0h.01',
  },
  {
    label: 'Lançamento individual',
    action: 'chooseIndividual',
    icon: 'M13 20H4V4h14v6M7 8h8m-8 4h6m2 7 1-4 4-4 3 3-4 4z',
  },
  {
    label: 'Lançamento bancário',
    action: 'bank',
    icon: 'm3 9 9-5 9 5H3Zm2 10h14M7 12v4m5-4v4m5-4v4',
  },
  {
    label: 'Crédito coletivo',
    action: 'collective',
    icon: 'M14 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m0-14a3 3 0 0 1 0 6m3 8v-2a4 4 0 0 0-2-3',
  },
] as const;

export function Dashboard({ state, act }: Props) {
  const active = state.people.filter((person) => person.active);
  const debtors = peopleWithBalance(state)
    .filter((person) => person.balance < 0)
    .sort((a, b) => a.balance - b.balance || byName(a.name, b.name));
  const games = openGames(state).sort((a, b) => a.draw.localeCompare(b.draw));
  return (
    <div className="stack">
      <BalanceCards
        games={games}
        values={balances(state)}
        onInvoices={() => act({ type: 'settleGames' })}
      />
      <section className="stack dashboard-shortcuts" aria-labelledby="quick-actions">
        <h2 id="quick-actions">Ações rápidas</h2>
        <div className="actions quick-actions">
          {quickActions.map(({ label, action, icon }) => (
            <button key={action} aria-label={label} onClick={() => act({ type: action })}>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={icon} />
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="split dashboard-lists">
        <section className="dashboard-list">
          <div className="section-heading">
            <h2>Jogos em andamento</h2>
            <a href="#/jogos">Todos os jogos</a>
          </div>
          <OngoingGames games={games} />
        </section>
        <section className="dashboard-list">
          <h2>Saldos negativos</h2>
          {debtors.length ? (
            <ul className="dashboard-debtors">
              {debtors.map((person) => (
                <li key={person.id}>
                  <a href={personUrl(person.id)} aria-labelledby={'debtor-' + person.id}>
                    <span id={'debtor-' + person.id}>{person.name}</span>
                    <Amount value={person.balance} />
                    <span className="cash-chevron" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Sem pendências.</Empty>
          )}
        </section>
      </div>
      <div className="summary">
        <div>
          <strong>{active.length}</strong> Ativos
        </div>
        <div>
          <strong>{debtors.length}</strong> Com saldo negativo
        </div>
        {gameStates.map((status) => (
          <div key={status}>
            <strong>{state.games.filter((game) => game.status === status).length}</strong> {status}
          </div>
        ))}
      </div>
    </div>
  );
}

export function People({ state, act }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('name');
  const [access, setAccess] = useState('');
  const people = peopleWithBalance(state)
    .filter((person) => {
      const matches = person.name
        .toLocaleLowerCase('pt-BR')
        .includes(query.trim().toLocaleLowerCase('pt-BR'));
      if (!matches || (access && participantAccess(person) !== access)) return false;
      switch (filter) {
        case 'active':
          return person.active;
        case 'inactive':
          return !person.active;
        case 'negative':
          return person.balance < 0;
        case 'positive':
          return person.balance > 0;
        case 'zero':
          return person.balance === 0;
        default:
          return true;
      }
    })
    .sort((a, b) => (sort === 'balance' ? a.balance - b.balance : 0) || byName(a.name, b.name));
  return (
    <section className="stack record-list">
      <div className="section-heading record-toolbar">
        <h2>Lista de participantes</h2>
        <button onClick={() => act({ type: 'createPerson' })}>Novo participante</button>
      </div>
      <div className="filters">
        <label className="record-search">
          Buscar por nome
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label>
          Filtrar
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">Todos</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
            <option value="negative">Negativos</option>
            <option value="positive">Positivos</option>
            <option value="zero">Saldo zero</option>
          </select>
        </label>
        <label>
          Situação de acesso
          <select value={access} onChange={(event) => setAccess(event.target.value)}>
            <option value="">Todas</option>
            {accessStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          Ordenar por
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Nome</option>
            <option value="balance">Menor saldo</option>
          </select>
        </label>
      </div>
      {people.length ? (
        <ul className="record-people">
          {people.map((person) => (
            <li key={person.id}>
              <a
                href={personUrl(person.id)}
                aria-labelledby={'person-name-' + person.id}
                aria-describedby={'person-status-' + person.id}
              >
                <div>
                  <strong id={'person-name-' + person.id}>{person.name}</strong>
                  {(person.phone || person.email) && (
                    <p className="muted">
                      {[person.phone, person.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <span className="person-status" id={'person-status-' + person.id}>
                  {person.active ? 'Ativo' : 'Inativo'}
                </span>
                <Amount value={person.balance} />
                <span className="cash-chevron" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nenhum participante encontrado.</Empty>
      )}
    </section>
  );
}

function reverseAction(state: Snapshot, act: Props['act'], entry: Entry) {
  act({ type: 'reverse', entry, limit: remaining(state, entry) });
}

export function PersonDetail({ state, act, id, poolId }: Props & { id: string; poolId?: string }) {
  const person = state.people.find((item) => item.id === id);
  if (!person) return <Empty>Participante não encontrado.</Empty>;
  return (
    <div className="stack">
      <a className="detail-back" href="#/participantes">
        ← Participantes
      </a>
      <section className="panel stack record-detail">
        <div className="section-heading">
          <h2>{person.name}</h2>
          <span className="status">{person.active ? 'Ativo' : 'Inativo'}</span>
        </div>
        <p className="muted">
          Cadastro em {day(person.created)} · {person.phone || 'Sem telefone'}
        </p>
        <div className="actions">
          {person.active && (
            <button onClick={() => act({ type: 'individual', person })}>Nova movimentação</button>
          )}
          <button className="quiet" onClick={() => act({ type: 'editPerson', person })}>
            Editar dados
          </button>
          <button className="quiet" onClick={() => act({ type: 'setActive', person })}>
            {person.active ? 'Inativar' : 'Reativar'}
          </button>
        </div>
      </section>
      <section className="panel stack record-detail" aria-labelledby="participant-access">
        <div className="section-heading">
          <h3 id="participant-access">Acesso ao aplicativo</h3>
          <span className="status">{participantAccess(person)}</span>
        </div>
        <p className="participant-email">
          E-mail cadastrado: {person.email.trim() || 'Não informado'}
        </p>
        <p className="muted">
          O acesso é habilitado automaticamente para participantes ativos com e-mail. A autenticação
          dos participantes ainda não está disponível.
        </p>
        <div className="actions">
          <button className="quiet" onClick={() => act({ type: 'editPerson', person })}>
            {person.email.trim() ? 'Editar ou remover e-mail' : 'Cadastrar e-mail'}
          </button>
        </div>
        {poolId ? (
          <ParticipantAccess key={`${id}:${state.revision}`} poolId={poolId} id={id} />
        ) : (
          <p className="muted">
            A autenticação dos participantes está indisponível na demonstração.
          </p>
        )}
      </section>
      <Ledger
        key={id}
        entries={state.entries.filter((entry) => entry.personId === id)}
        total={personBalance(state, id)}
        canReverse={(entry) => Boolean(entry.reversible && remaining(state, entry) > 0)}
        onReverse={(entry) => reverseAction(state, act, entry)}
      />
    </div>
  );
}

export function Games({ state, act }: Props) {
  const [status, setStatus] = useState('');
  const [period, setPeriod] = useState<'draw' | 'created' | 'closed'>('draw');
  const [dates, setDates] = useState(defaultConsultationPeriod);
  const { from, to } = dates;
  const games = state.games
    .filter((game) => {
      const date = game[period];
      return (
        (!status || game.status === status) &&
        (!from || Boolean(date && date >= from)) &&
        (!to || Boolean(date && date <= to))
      );
    })
    .sort(
      (a, b) =>
        (b.registered ?? b.created).localeCompare(a.registered ?? a.created) ||
        b.id.localeCompare(a.id, 'pt-BR', { numeric: true }),
    );
  return (
    <section className="stack record-list">
      <div className="section-heading record-toolbar">
        <h2>Lista de jogos</h2>
        <button onClick={() => act({ type: 'createGame' })}>Novo jogo</button>
      </div>
      <PeriodFilters dates={dates} onChange={setDates}>
        <label>
          Estado
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todos</option>
            {gameStates.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Período por
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as typeof period)}
          >
            <option value="draw">Sorteio</option>
            <option value="created">Cadastro</option>
            <option value="closed">Encerramento</option>
          </select>
        </label>
      </PeriodFilters>
      <GameRows games={games} />
    </section>
  );
}

export function GameDetail({ state, act, id }: Props & { id: string }) {
  const game = state.games.find((item) => item.id === id);
  if (!game) return <Empty>Jogo não encontrado.</Empty>;
  const obligation = game.obligation;
  return (
    <div className="stack">
      <a className="detail-back" href="#/jogos">
        ← Jogos
      </a>
      <section className="panel stack record-detail">
        <div className="section-heading">
          <h2>{game.description}</h2>
          <span className="status">{game.status}</span>
        </div>
        <p className="muted">
          Sorteio {day(game.draw)} · Cadastro {day(game.created)}
          {game.closed && ` · Encerramento ${day(game.closed)}`}
        </p>
        <dl className="effects">
          <div>
            <dt>Prêmio estimado</dt>
            <dd>{money(game.prize)}</dd>
          </div>
          <div>
            <dt>Estimativa por pessoa</dt>
            <dd>{money(share(game))}</dd>
          </div>
          <div>
            <dt>Contribuição individual</dt>
            <dd>{money(game.contribution)}</dd>
          </div>
          <div>
            <dt>Valor previsto do jogo</dt>
            <dd>{money(game.forecast ?? 0)}</dd>
          </div>
          <div>
            <dt>Cobrança total</dt>
            <dd>{money(game.contribution * game.members.length)}</dd>
          </div>
        </dl>
        {game.status === 'Em andamento' && (
          <div className="actions">
            <button onClick={() => act({ type: 'finishGame', game })}>Finalizar jogo</button>
            <button className="quiet" onClick={() => act({ type: 'editGame', game })}>
              Editar jogo
            </button>
            <button className="quiet" onClick={() => act({ type: 'cancelGame', game })}>
              Cancelar jogo
            </button>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Participantes originais · {game.members.length}</h2>
        <ul className="member-list">
          {game.members.map((member) => (
            <li key={member}>
              <a href={personUrl(member)}>
                {state.people.find((person) => person.id === member)?.name ?? member}
              </a>
            </li>
          ))}
        </ul>
        <p className="muted">O administrador entra no rateio do prêmio estimado.</p>
      </section>
      {obligation && (
        <section className="panel stack">
          <h2>Situação financeira</h2>
          <p>
            {game.status === 'Finalizado' ? 'Pendente de baixa' : 'Baixado'} · Despesa em{' '}
            {day(obligation.date)}
          </p>
          <dl className="effects">
            <div>
              <dt>Custo real original</dt>
              <dd>{money(obligation.original)}</dd>
            </div>
            <div>
              <dt>Custo real vigente</dt>
              <dd>{money(obligation.current)}</dd>
            </div>
          </dl>
          {game.status === 'Finalizado' && (
            <div className="actions">
              <button onClick={() => act({ type: 'correctGameCost', game })}>
                Corrigir custo real
              </button>
            </div>
          )}
          <ul className="rows">
            {obligation.events.map((event) => (
              <li key={event.id} className="row">
                <div>
                  <strong>{event.kind}</strong>
                  <p>
                    {day(event.date)} · {event.description}
                  </p>
                  <details>
                    <summary>Referência</summary>
                    {event.id}
                  </details>
                </div>
                <Amount value={event.change} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function Finance({ state, act }: Props) {
  const ledgerContext = useMemo(() => indexLedger(state), [state]);
  return (
    <div className="stack">
      <BalanceCards games={openGames(state)} values={balances(state)} />
      <div className="actions finance-actions">
        <button onClick={() => act({ type: 'bank' })}>Novo lançamento bancário</button>
        <button className="quiet" onClick={() => act({ type: 'settleGames' })}>
          Baixa financeira de jogos
        </button>
        <a href="#/estornos">Consultar estornos</a>
      </div>
      <Ledger
        entries={state.entries.filter((entry) => !entry.personId)}
        total={balances(state).bank}
        ledgerContext={ledgerContext.resolve}
        canReverse={(entry) => Boolean(entry.reversible && ledgerContext.remaining(entry) > 0)}
        onReverse={(entry) => reverseAction(state, act, entry)}
      />
    </div>
  );
}

export function Collective({ state, act }: Props) {
  const active = state.people.filter((person) => person.active);
  const credits = collectives(state).slice().reverse();
  return (
    <section className="stack record-list">
      <div className="section-heading record-toolbar">
        <h2>Créditos registrados</h2>
        <button onClick={() => act({ type: 'collective' })}>Novo crédito coletivo</button>
      </div>
      <div className="movement-summary">
        <strong>Participantes ativos</strong>
        <strong className="amount">{active.length}</strong>
      </div>
      {credits.length ? (
        <ul className="rows ledger-entries">
          {credits.map((entry) => {
            const isReversed = reversed(state, entry.id).length > 0;
            return (
              <li className="row" key={entry.id}>
                <div>
                  <strong>{entry.description}</strong>
                  <p className="muted">
                    {day(entry.date)} · {isReversed ? 'Estornado' : 'Confirmado'}
                  </p>
                </div>
                <div className="row-end record-amount-actions">
                  <Amount value={entry.value} />
                  {!isReversed && (
                    <button
                      className="quiet"
                      onClick={() => act({ type: 'reverseCollective', entry, limit: entry.value })}
                    >
                      Estornar integralmente
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Nenhum crédito coletivo registrado.</Empty>
      )}
    </section>
  );
}

export function Reversals({ state, act }: Props) {
  const ledgerContext = useMemo(() => indexLedger(state), [state]);
  const eligible = state.entries
    .filter(
      (entry) =>
        (entry.reversible && ledgerContext.remaining(entry) > 0) ||
        (entry.kind === 'Baixa financeira de jogos' && !ledgerContext.hasReversals(entry.id)),
    )
    .reverse();
  const completed = state.entries.filter(
    (entry) =>
      entry.kind === 'Estorno' ||
      entry.kind === 'Estorno coletivo' ||
      entry.kind === 'Estorno de baixa financeira',
  );
  return (
    <div className="stack">
      <section className="stack record-list">
        <h2>Lançamentos estornáveis</h2>
        {eligible.length ? (
          <ul className="rows ledger-entries">
            {eligible.map((entry) => {
              const { context } = ledgerContext.resolve(entry);
              return (
                <li className="row" key={entry.id}>
                  <div>
                    <strong>{entry.description}</strong>
                    <p className="muted">
                      {context.length ? (
                        <>
                          <b>{context.join(' · ')}</b> ·{' '}
                        </>
                      ) : null}
                      {entry.kind} · {day(entry.date)}
                    </p>
                  </div>
                  <div className="row-end record-amount-actions">
                    <div className="available-to-reverse">
                      <span>Disponível</span>
                      <Amount value={ledgerContext.remaining(entry)} />
                    </div>
                    <button
                      className="quiet"
                      onClick={() =>
                        entry.kind === 'Baixa financeira de jogos'
                          ? act({ type: 'reverseSettlement', entry })
                          : reverseAction(state, act, entry)
                      }
                    >
                      {entry.kind === 'Baixa financeira de jogos'
                        ? 'Estornar integralmente'
                        : 'Estornar'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>Nenhum lançamento estornável.</Empty>
        )}
        <a className="detail-back" href="#/credito-coletivo">
          Estornar um crédito coletivo
        </a>
      </section>
      <Ledger entries={completed} ledgerContext={ledgerContext.resolve} />
    </div>
  );
}

const indicators = [
  ['bank', 'Saldo bancário'],
  ['invoices', 'Faturas em aberto'],
  ['contribution', 'Saldo de contribuição'],
  ['forecast', 'Jogos previstos'],
  ['difference', 'Diferença projetada'],
] as const;

function FinancialHistory({ event }: { event: Snapshot['history'][number] }) {
  const financial = event.financial?.version === 1 ? event.financial : undefined;
  const before = financial && auditBalancesV1(financial.before);
  const after = financial && auditBalancesV1(financial.after);
  const legacy = {
    bank: event.bankChange,
    invoices: event.invoicesChange,
    contribution: event.contributionChange,
    forecast: undefined,
    difference: undefined,
  };
  if (!financial && !hasFinancialImpact(event.kind)) return null;
  return (
    <section className="audit-finance" aria-label="Impacto financeiro">
      <strong>Impacto financeiro{financial && ' · Revisão ' + financial.revision}</strong>
      {!financial && (
        <p className="muted">Registro parcial. O traço (—) indica informação indisponível.</p>
      )}
      {indicators.map(([key, label]) => {
        const change = before && after ? after[key] - before[key] : legacy[key];
        return (
          <div key={key}>
            <strong>{label}</strong>
            <dl>
              <div>
                <dt>Antes</dt>
                <dd>{before ? moneyCents(before[key]) : '—'}</dd>
              </div>
              <div>
                <dt>Depois</dt>
                <dd>{after ? moneyCents(after[key]) : '—'}</dd>
              </div>
              <div>
                <dt>Variação</dt>
                <dd>
                  {change === undefined
                    ? '—'
                    : (change > 0 ? '+' : '') + moneyCents(BigInt(change))}
                </dd>
              </div>
            </dl>
          </div>
        );
      })}
    </section>
  );
}

export function History({
  state,
  pagination,
  onPage,
}: {
  state: Pick<Snapshot, 'history'>;
  pagination?: { page: number; pages: number };
  onPage?: (page: number) => void;
}) {
  const [page, setPage] = useState(1);
  const pages = pagination?.pages ?? Math.max(1, Math.ceil(state.history.length / 8));
  const current = pagination?.page ?? Math.min(page, pages);
  const events = pagination
    ? state.history
    : state.history
        .slice()
        .reverse()
        .slice((current - 1) * 8, current * 8);
  const changePage = onPage ?? setPage;
  return (
    <section className="stack record-list">
      <h2>Atividade do administrador</h2>
      {events.length === 0 && <Empty>Nenhuma operação registrada.</Empty>}
      <ul className="rows ledger-entries audit-entries">
        {events.map((event) => (
          <li key={event.id} className="row">
            <div>
              <strong>{event.description}</strong>
              <p className="muted">
                {time(event.recorded)} · {event.actor}
              </p>
              <details>
                <summary>Detalhes da operação</summary>
                <p>
                  Evento {event.id} · {event.kind}
                </p>
                {event.references.length > 0 && <p>Referências {event.references.join(' · ')}</p>}
                <FinancialHistory event={event} />
                {event.before && (
                  <p>
                    Antes <code>{JSON.stringify(event.before)}</code>
                  </p>
                )}
                {event.after && (
                  <p>
                    Depois <code>{JSON.stringify(event.after)}</code>
                  </p>
                )}
              </details>
            </div>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="actions audit-pagination">
          <button
            className="quiet"
            disabled={current === 1}
            onClick={() => changePage(current - 1)}
          >
            Anterior
          </button>
          <span>
            Página {current} de {pages}
          </span>
          <button
            className="quiet"
            disabled={current === pages}
            onClick={() => changePage(current + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </section>
  );
}
