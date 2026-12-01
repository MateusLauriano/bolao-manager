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
import { announceSessionChange } from './session-lifecycle';
import { LoginLegal } from './ParticipantLogin';
import { TabIcon } from './TabIcon';
import { primaryIcons } from './tab-icons';

type Access = { context: string; onExit: () => void };
type Participant = { name: string; context: string };

const tabs = {
  Início: primaryIcons.dashboard,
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
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Chave PIX copiada.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback('Copie a chave selecionada usando o menu do dispositivo.');
    }
  }
  return (
    <section className={`panel stack participant-pix${pending ? ' participant-pix-pending' : ''}`}>
      <h2>{pending ? 'Regularizar contribuição via PIX' : 'Adicionar saldo via PIX'}</h2>
      {value ? (
        <>
          <label>
            Chave PIX do bolão
            <input ref={input} readOnly value={value} />
          </label>
          <button onClick={() => void copy()}>Copiar chave PIX</button>
          {feedback && <p role="status">{feedback}</p>}
        </>
      ) : (
        <p className="muted">O administrador ainda não cadastrou uma chave PIX.</p>
      )}
    </section>
  );
}

function Home({ access, navigate }: { access: Access; navigate: (tab: Tab) => void }) {
  const query = usePrivateQuery(access, 'home', participantHomeSchema);
  return (
    <Load query={query}>
      {({ balance, pix, games }) => (
        <>
          <section className="panel stack">
            <h2>Seu saldo atual</h2>
            <strong className="participant-balance" data-sign={Math.sign(balance)}>
              {money(balance)}
            </strong>
            <p data-sign={Math.sign(balance)}>
              {balance > 0
                ? 'Você está em dia.'
                : balance < 0
                  ? 'Contribuição pendente.'
                  : 'Você não possui saldo disponível nem pendências.'}
            </p>
            <button className="quiet participant-shortcut" onClick={() => navigate('Extrato')}>
              Ver extrato
            </button>
          </section>
          <Pix value={pix} pending={balance < 0} />
          <section className="stack">
            <div className="section-heading">
              <h2>Próximos sorteios</h2>
              <button className="quiet" onClick={() => navigate('Jogos')}>
                Ver todos
              </button>
            </div>
            {games.length ? (
              <GameCards items={games} />
            ) : (
              <p className="empty">Você não participa de próximos sorteios.</p>
            )}
          </section>
        </>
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
  const [filter, setFilter] = useState({ page: 1, from: '', to: '' });
  const [invalid, setInvalid] = useState(false);
  const params = new URLSearchParams({ page: String(filter.page) });
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  const query = usePrivateQuery(access, 'statement?' + params, participantStatementSchema);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get('from') ?? '');
    const to = String(form.get('to') ?? '');
    setInvalid(Boolean(from && to && from > to));
    if (!from || !to || from <= to) setFilter({ page: 1, from, to });
  }
  return (
    <>
      <h2>Extrato individual</h2>
      <form onSubmit={apply} className="panel filters participant-period">
        <label>
          De
          <input name="from" type="date" />
        </label>
        <label>
          Até
          <input name="to" type="date" />
        </label>
        <button>Filtrar período</button>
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
              <ul className="participant-items">
                {items.map((item, index) => (
                  <li className="panel participant-entry" key={index}>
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
  const [tab, setTab] = useState<Tab>('Início');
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
            <p>Controle de Bolão</p>
            <h1>Olá, {participant.name}!</h1>
          </div>
        </header>
        <main ref={content} tabIndex={-1} className="participant-content stack" aria-label={tab}>
          {tab === 'Início' && <Home access={access} navigate={navigate} />}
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
