import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ZodType } from 'zod';
import { moneyCents } from '../contracts/money';
import {
  participantGamesSchema,
  participantHomeSchema,
  participantProfileSchema,
  participantStatementSchema,
  type ParticipantGame,
} from '../contracts/participant-area';
import { defaultConsultationPeriod } from './consultation-period';
import { announceSessionChange } from './session-lifecycle';
import { LoginLegal } from './ParticipantLogin';
import { TabIcon } from './TabIcon';
import { primaryIcons } from './tab-icons';

type Access = { context: string; onExit: () => void };
type Participant = { name: string; context: string };

const tabs = {
  Extrato: primaryIcons.financeiro,
  Jogos: primaryIcons.jogos,
  Perfil: primaryIcons.participantes,
};
type Tab = keyof typeof tabs;
const money = (cents: number) => moneyCents(BigInt(cents));
const date = (iso: string) => iso.split('-').reverse().join('/');

function usePrivateQuery<T>(access: Access, path: string, schema: ZodType<T>) {
  const client = useQueryClient();
  return useQuery({
    queryKey: [path],
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/participant/' + path, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        cache: 'no-store',
        redirect: 'error',
        headers: { 'X-Participant-Context': access.context },
      });
      if (response.status === 401 && !signal.aborted) {
        client.clear();
        access.onExit();
      }
      if (!response.ok) throw new Error('Não foi possível consultar seus dados.');
      return schema.parse(await response.json());
    },
    gcTime: 0,
  });
}

function Load<T>({
  query,
  children,
}: {
  query: { isPending: boolean; isError: boolean; data: T | undefined; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <p role="status">Carregando…</p>;
  if (query.isError || !query.data)
    return (
      <div className="panel stack">
        <p role="alert">Não foi possível carregar seus dados.</p>
        <button className="quiet" onClick={() => void query.refetch()}>
          Tentar novamente
        </button>
      </div>
    );
  return children(query.data);
}

function GameCards({ items }: { items: ParticipantGame[] }) {
  return (
    <ul className="participant-items">
      {items.map((game, index) => (
        <li className="panel stack" key={index}>
          <div>
            <h3>{game.description}</h3>
            <p className="muted">Sorteio em {date(game.draw)}</p>
            {game.cancelled && <p className="status">Cancelado</p>}
          </div>
          <dl className="participant-game-values">
            <div>
              <dt>Prêmio estimado do sorteio</dt>
              <dd>{money(game.prize)}</dd>
            </div>
            {game.estimate !== null && (
              <div>
                <dt>Estimativa individual</dt>
                <dd>{money(game.estimate)}</dd>
              </div>
            )}
            <div>
              <dt>Sua contribuição original</dt>
              <dd>{money(game.contribution)}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

function Pix({ value, pending }: { value: string; pending: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Chave PIX copiada.');
    } catch {
      if (details.current) details.current.open = true;
      input.current?.focus();
      input.current?.select();
      setFeedback('Copie a chave selecionada usando o menu do dispositivo.');
    }
  }
  return (
    <div className="participant-pix">
      {value ? (
        <>
          <button type="button" onClick={() => void copy()}>
            Copiar chave PIX
          </button>
          <details ref={details}>
            <summary>
              {pending ? 'Regularizar contribuição via PIX' : 'Adicionar saldo via PIX'}
            </summary>
            <label>
              Chave PIX do bolão
              <input ref={input} readOnly value={value} />
            </label>
          </details>
          {feedback && <p role="status">{feedback}</p>}
        </>
      ) : (
        <p>O administrador ainda não cadastrou uma chave PIX.</p>
      )}
    </div>
  );
}

function Balance({ access }: { access: Access }) {
  const query = usePrivateQuery(access, 'home', participantHomeSchema);
  return (
    <Load query={query}>
      {({ balance, pix }) => (
        <section className="participant-balance-card stack" aria-label="Saldo e PIX">
          <h2>Seu saldo atual</h2>
          <strong className="participant-balance">{money(balance)}</strong>
          <p>
            {balance > 0
              ? 'Você está em dia.'
              : balance < 0
                ? 'Contribuição pendente.'
                : 'Você não possui saldo disponível nem pendências.'}
          </p>
          <Pix value={pix} pending={balance < 0} />
        </section>
      )}
    </Load>
  );
}

function Pagination({
  page,
  more,
  change,
}: {
  page: number;
  more: boolean;
  change: (next: number) => void;
}) {
  if (page === 1 && !more) return;
  return (
    <div className="actions participant-pagination">
      <button className="quiet" disabled={page === 1} onClick={() => change(page - 1)}>
        Anterior
      </button>
      <span>Página {page}</span>
      <button className="quiet" disabled={!more} onClick={() => change(page + 1)}>
        Próxima
      </button>
    </div>
  );
}

function Statement({ access }: { access: Access }) {
  const [filter, setFilter] = useState(() => ({ page: 1, ...defaultConsultationPeriod() }));
  const [dates, setDates] = useState(() => ({ from: filter.from, to: filter.to }));
  const [invalid, setInvalid] = useState(false);
  const params = new URLSearchParams({ page: String(filter.page) });
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  const query = usePrivateQuery(access, 'statement?' + params, participantStatementSchema);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { from, to } = dates;
    setInvalid(Boolean(from && to && from > to));
    if (!from || !to || from <= to) setFilter({ page: 1, from, to });
  }
  return (
    <>
      <Balance access={access} />
      <h2>Meu extrato</h2>
      <form onSubmit={apply} className="filters participant-period">
        <label>
          Data inicial
          <input
            name="from"
            type="date"
            value={dates.from}
            onChange={(event) => setDates({ ...dates, from: event.target.value })}
          />
        </label>
        <label>
          Data final
          <input
            name="to"
            type="date"
            value={dates.to}
            onChange={(event) => setDates({ ...dates, to: event.target.value })}
          />
        </label>
        <div className="actions">
          <button>Filtrar período</button>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              const defaults = defaultConsultationPeriod();
              setDates(defaults);
              setFilter({ page: 1, ...defaults });
              setInvalid(false);
            }}
          >
            Restaurar período
          </button>
        </div>
        {invalid && (
          <p className="error" role="alert">
            A data inicial deve ser anterior à data final ou igual a ela.
          </p>
        )}
      </form>
      <Load query={query}>
        {({ items, more }) => (
          <>
            {items.length ? (
              <ul className="participant-items participant-entries">
                {items.map((item, index) => (
                  <li className="participant-entry" key={index}>
                    <div>
                      <strong>{item.description}</strong>
                      <p className="muted">
                        {date(item.date)} · {item.kind}
                      </p>
                    </div>
                    <strong data-sign={Math.sign(item.amount)}>
                      {item.amount > 0 ? '+' : ''}
                      {money(item.amount)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">Nenhuma movimentação neste período.</p>
            )}
            <Pagination
              page={filter.page}
              more={more}
              change={(page) => setFilter({ ...filter, page })}
            />
          </>
        )}
      </Load>
    </>
  );
}

function Games({ access }: { access: Access }) {
  const [filter, setFilter] = useState<{ view: 'upcoming' | 'history'; page: number }>({
    view: 'upcoming',
    page: 1,
  });
  const query = usePrivateQuery(
    access,
    `games?view=${filter.view}&page=${filter.page}`,
    participantGamesSchema,
  );
  return (
    <>
      <h2>Meus jogos</h2>
      <div className="actions" role="group" aria-label="Visão dos jogos">
        <button
          className={filter.view === 'upcoming' ? '' : 'quiet'}
          aria-pressed={filter.view === 'upcoming'}
          onClick={() => setFilter({ view: 'upcoming', page: 1 })}
        >
          Próximos sorteios
        </button>
        <button
          className={filter.view === 'history' ? '' : 'quiet'}
          aria-pressed={filter.view === 'history'}
          onClick={() => setFilter({ view: 'history', page: 1 })}
        >
          Histórico individual
        </button>
      </div>
      <Load query={query}>
        {({ items, more }) => (
          <>
            {items.length ? (
              <GameCards items={items} />
            ) : (
              <p className="empty">Nenhum jogo nesta visão.</p>
            )}
            <Pagination
              page={filter.page}
              more={more}
              change={(page) => setFilter({ ...filter, page })}
            />
          </>
        )}
      </Load>
    </>
  );
}

function Profile({ access }: { access: Access }) {
  const client = useQueryClient();
  const query = usePrivateQuery(access, 'profile', participantProfileSchema);
  const logout = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const response = await fetch('/api/participant/logout', {
        method: 'POST',
        headers: { 'X-Participant-Context': access.context },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok && response.status !== 401)
        throw new Error('Não foi possível sair. Tente novamente.');
    },
    onSuccess: () => {
      announceSessionChange();
      client.clear();
      access.onExit();
    },
  });
  return (
    <section className="panel stack">
      <h2>Meu perfil</h2>
      <Load query={query}>
        {({ name, email }) => (
          <>
            <dl className="stack">
              <div>
                <dt>Nome</dt>
                <dd>{name}</dd>
              </div>
              <div>
                <dt>E-mail cadastrado</dt>
                <dd>{email}</dd>
              </div>
            </dl>
            <p>Solicite ao administrador qualquer alteração nos seus dados.</p>
          </>
        )}
      </Load>
      <LoginLegal />
      <button className="quiet" disabled={logout.isPending} onClick={() => logout.mutate()}>
        Sair
      </button>
      {logout.isError && (
        <p className="error" role="alert">
          {logout.error.message}
        </p>
      )}
    </section>
  );
}

export function ParticipantWorkspace({
  participant,
  onExit,
}: {
  participant: Participant;
  onExit: () => void;
}) {
  const [client] = useState(() => new QueryClient());
  useEffect(() => {
    const clear = () => client.clear();
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('pagehide', clear);
      clear();
    };
  }, [client]);
  const [tab, setTab] = useState<Tab>('Extrato');
  const access = { context: participant.context, onExit };
  const content = useRef<HTMLElement>(null);
  function navigate(next: Tab) {
    if (next === tab) return;
    setTab(next);
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }
  return (
    <QueryClientProvider client={client}>
      <div className="participant-workspace">
        <header className="participant-banner">
          <div>
            <p>
              <img src="/icons/bolao-180.png" width="24" height="24" alt="" />
              Controle de Bolão
            </p>
            <h1>Olá, {participant.name}!</h1>
          </div>
        </header>
        <main ref={content} tabIndex={-1} className="participant-content stack" aria-label={tab}>
          {tab === 'Extrato' && <Statement access={access} />}
          {tab === 'Jogos' && <Games access={access} />}
          {tab === 'Perfil' && <Profile access={access} />}
        </main>
        <nav className="participant-nav" aria-label="Área do participante">
          {(Object.entries(tabs) as [Tab, string][]).map(([label, icon]) => (
            <button
              key={label}
              className="quiet"
              aria-current={tab === label ? 'page' : undefined}
              onClick={() => navigate(label)}
            >
              <TabIcon path={icon} />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </QueryClientProvider>
  );
}
