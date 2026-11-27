import { useState } from 'react';
import type { Entry, Game, Snapshot } from '../../contracts/bolao';
import { Amount, BalanceCards, Empty, Ledger, Period } from './components';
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
import type { Action } from './forms';

type Props = { state: Snapshot; act: (action: Action) => void };
const gameStates = ['Em andamento', 'Finalizado', 'Baixado', 'Cancelado'] as const;
const gameUrl = (id: string) => '#/jogos/' + id;
const personUrl = (id: string) => '#/participantes/' + id;

function GameRows({ games }: { games: Game[] }) {
  return games.length ? (
    <ul className="rows">
      {games.map((game) => (
        <li className="row game-row" key={game.id}>
          <div>
            <a href={gameUrl(game.id)}>{game.description}</a>
            <p className="muted">
              {game.status} · Sorteio {day(game.draw)}
            </p>
          </div>
          <dl className="row-end game-values">
            <div>
              <dt>Estimativa do prêmio</dt>
              <dd>{money(game.prize)}</dd>
            </div>
            <div>
              <dt>Por pessoa</dt>
              <dd>{money(share(game))}</dd>
            </div>
            <div>
              <dt>Contribuição</dt>
              <dd>{money(game.contribution)}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  ) : (
    <Empty>Nenhum jogo encontrado.</Empty>
  );
}

const quickActions = [
  {
    label: 'Novo jogo',
    short: 'Novo jogo',
    action: 'createGame',
    icon: 'M4 6h16v12H4zM8 10h8m-4-2v4',
  },
  {
    label: 'Lançamento individual',
    short: 'Individual',
    action: 'chooseIndividual',
    icon: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2',
  },
  {
    label: 'Lançamento bancário',
    short: 'Caixa',
    action: 'bank',
    icon: 'm3 9 9-5 9 5H3Zm2 10h14M7 12v4m5-4v4m5-4v4',
  },
  {
    label: 'Crédito coletivo',
    short: 'Crédito coletivo',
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
        values={balances(state)}
        dashboard
        onInvoices={() => act({ type: 'settleGames' })}
      />
      <section className="panel stack" aria-labelledby="quick-actions">
        <h2 id="quick-actions">Ações rápidas</h2>
        <div className="actions quick-actions">
          {quickActions.map(({ label, short, action, icon }) => (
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
              <span className="quick-label">{label}</span>
              <span className="quick-short" aria-hidden="true">
                {short}
              </span>
            </button>
          ))}
        </div>
      </section>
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
      <div className="split">
        <section className="panel">
          <div className="section-heading">
            <h2>Jogos em andamento</h2>
            <a href="#/jogos">Todos os jogos</a>
          </div>
          <GameRows games={games} />
          {!games.length && <p className="muted">Estimativa por pessoa: Não aplicável.</p>}
        </section>
        <section className="panel">
          <h2>Saldos negativos</h2>
          {debtors.length ? (
            <ul className="rows">
              {debtors.map((person) => (
                <li className="row" key={person.id}>
                  <a href={personUrl(person.id)}>{person.name}</a>
                  <Amount value={person.balance} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Sem pendências.</Empty>
          )}
        </section>
      </div>
    </div>
  );
}

export function People({ state, act }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('name');
  const people = peopleWithBalance(state)
    .filter((person) => {
      const matches = person.name
        .toLocaleLowerCase('pt-BR')
        .includes(query.trim().toLocaleLowerCase('pt-BR'));
      if (!matches) return false;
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
    <section className="panel">
      <div className="section-heading">
        <h2>Lista de participantes</h2>
        <button onClick={() => act({ type: 'createPerson' })}>Novo participante</button>
      </div>
      <div className="filters">
        <label>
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
          Ordenar por
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Nome</option>
            <option value="balance">Menor saldo</option>
          </select>
        </label>
      </div>
      {people.length ? (
        <ul className="rows">
          {people.map((person) => (
            <li key={person.id} className="row">
              <div>
                <a href={personUrl(person.id)}>{person.name}</a>
                <p className="muted">
                  {[person.active ? 'Ativo' : 'Inativo', person.phone, person.email]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <Amount value={person.balance} />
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

export function PersonDetail({ state, act, id }: Props & { id: string }) {
  const person = state.people.find((item) => item.id === id);
  if (!person) return <Empty>Participante não encontrado.</Empty>;
  return (
    <div className="stack">
      <a href="#/participantes">← Participantes</a>
      <section className="panel stack">
        <div className="section-heading">
          <h2>{person.name}</h2>
          <span className="status">{person.active ? 'Ativo' : 'Inativo'}</span>
        </div>
        <p className="muted">
          Cadastro em {day(person.created)} · {person.phone || 'Sem telefone'} ·{' '}
          {person.email || 'Sem e-mail'}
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
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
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
    <section className="panel">
      <div className="section-heading">
        <h2>Lista de jogos</h2>
        <button onClick={() => act({ type: 'createGame' })}>Novo jogo</button>
      </div>
      <div className="filters">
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
        <Period from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>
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
      <a href="#/jogos">← Jogos</a>
      <section className="panel stack">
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
  return (
    <div className="stack">
      <BalanceCards values={balances(state)} />
      <div className="actions">
        <button onClick={() => act({ type: 'bank' })}>Novo lançamento bancário</button>
        <button className="quiet" onClick={() => act({ type: 'settleGames' })}>
          Baixa financeira de jogos
        </button>
        <a href="#/estornos">Consultar estornos</a>
      </div>
      <Ledger
        entries={state.entries.filter((entry) => !entry.personId)}
        total={balances(state).bank}
        gameNames={Object.fromEntries(state.games.map((game) => [game.id, game.description]))}
        canReverse={(entry) => Boolean(entry.reversible && remaining(state, entry) > 0)}
        onReverse={(entry) => reverseAction(state, act, entry)}
      />
    </div>
  );
}

export function Collective({ state, act }: Props) {
  const active = state.people.filter((person) => person.active);
  const credits = collectives(state).slice().reverse();
  return (
    <section className="panel stack">
      <div className="section-heading">
        <h2>Créditos registrados</h2>
        <button onClick={() => act({ type: 'collective' })}>Novo crédito coletivo</button>
      </div>
      <p className="muted">{active.length} participantes ativos receberão o próximo crédito.</p>
      {credits.length ? (
        <ul className="rows">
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
                <div className="row-end">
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
  const eligible = state.entries
    .filter(
      (entry) =>
        (entry.reversible && remaining(state, entry) > 0) ||
        (entry.kind === 'Baixa financeira de jogos' && !reversed(state, entry.id).length),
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
      <section className="panel">
        <h2>Lançamentos estornáveis</h2>
        {eligible.length ? (
          <ul className="rows">
            {eligible.map((entry) => (
              <li className="row" key={entry.id}>
                <div>
                  <strong>{entry.description}</strong>
                  <p className="muted">
                    {entry.kind} · {day(entry.date)} ·{' '}
                    {entry.personId
                      ? state.people.find((item) => item.id === entry.personId)?.name
                      : 'Caixa'}
                  </p>
                </div>
                <div className="row-end">
                  <span>Disponível {money(remaining(state, entry))}</span>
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
            ))}
          </ul>
        ) : (
          <Empty>Nenhum lançamento estornável.</Empty>
        )}
        <a href="#/credito-coletivo">Estornar um crédito coletivo</a>
      </section>
      <Ledger entries={completed} />
    </div>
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
    <section className="panel stack">
      <h2>Atividade do administrador</h2>
      {events.length === 0 && <Empty>Nenhuma operação registrada.</Empty>}
      <ul className="rows">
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
                <p>
                  Variação do caixa {money(event.bankChange)}
                  {event.invoicesChange !== undefined &&
                    ` · Variação das faturas ${money(event.invoicesChange)}`}{' '}
                  · Variação das contribuições {money(event.contributionChange)}
                </p>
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
        <div className="actions">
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
