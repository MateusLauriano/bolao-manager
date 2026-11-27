import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AuditPage, Snapshot, WorkspaceSource } from '../../contracts/bolao';
import { useQuery } from '@tanstack/react-query';
import { ActionDialog, type Action } from './forms';
import { whatsapp } from './format';
import {
  Collective,
  Dashboard,
  Finance,
  GameDetail,
  Games,
  History,
  People,
  PersonDetail,
  Reversals,
} from './screens';

const routes = {
  dashboard: 'Dashboard',
  participantes: 'Participantes',
  jogos: 'Jogos',
  financeiro: 'Financeiro',
  'credito-coletivo': 'Crédito coletivo',
  estornos: 'Estornos',
  whatsapp: 'WhatsApp',
  historico: 'Histórico',
  configuracoes: 'Configurações',
} as const;
type Route = keyof typeof routes;
const routeEntries = Object.entries(routes) as [Route, string][];
function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
const hash = () => window.location.hash;

type WorkspaceProps = {
  source: WorkspaceSource;
  state: Snapshot;
  onChange: (state: Snapshot) => void;
  onLogout: () => void;
  poolId?: string;
  audit?: (page: number) => Promise<AuditPage>;
  logoutPending?: boolean;
  logoutError?: string;
};

export function Workspace({
  source,
  state,
  onChange,
  onLogout,
  audit,
  poolId,
  logoutPending,
  logoutError,
}: WorkspaceProps) {
  const demo = Boolean(source.reset);
  const gamesEnabled = demo;
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');
  const [menu, setMenu] = useState(false);
  const location = useSyncExternalStore(subscribe, hash);
  const [, path, id] = location.split('/');
  const enabled = ([key]: [Route, string]) =>
    demo || (key !== 'whatsapp' && key !== 'configuracoes' && (gamesEnabled || key !== 'jogos'));
  const visibleRoutes = routeEntries.filter(enabled);
  const route: Route = visibleRoutes.find(([key]) => key === path)?.[0] ?? 'dashboard';
  useEffect(() => {
    document.title = `${routes[route]} | Bolão Manager`;
  }, [route]);

  const props = { state, act: setAction };
  const generated = message && message === whatsapp(state);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setNotice('Mensagem copiada.');
    } catch {
      document.querySelector<HTMLTextAreaElement>('#whatsapp-message')?.select();
      setNotice('Texto selecionado. Use o comando Copiar do dispositivo.');
    }
  }
  async function generate() {
    try {
      const next = await source.confirm(await source.preview({ type: 'message' }));
      onChange(next);
      setMessage(whatsapp(next));
      setNotice('Mensagem gerada.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível gerar a mensagem.');
    }
  }
  function renderScreen() {
    switch (route) {
      case 'dashboard':
        return <Dashboard {...props} gamesEnabled={gamesEnabled} />;
      case 'participantes':
        return id ? <PersonDetail key={id} {...props} id={id} /> : <People {...props} />;
      case 'jogos':
        return id ? <GameDetail key={id} {...props} id={id} /> : <Games {...props} />;
      case 'financeiro':
        return <Finance {...props} />;
      case 'credito-coletivo':
        return <Collective {...props} />;
      case 'estornos':
        return <Reversals {...props} />;
      case 'historico':
        return audit ? (
          <RemoteHistory read={audit} revision={state.revision} poolId={poolId} />
        ) : (
          <History state={state} />
        );
      case 'configuracoes':
        return (
          <section className="panel stack">
            <h2>Chave PIX da mensagem</h2>
            <p>{state.pix || 'Não configurada'}</p>
            <div className="actions">
              <button onClick={() => setAction({ type: 'pix', pix: state.pix })}>
                Alterar PIX
              </button>
            </div>
          </section>
        );
      case 'whatsapp':
        return (
          <section className="panel stack">
            <h2>Mensagem do bolão</h2>
            <p>Gere um texto com os jogos em andamento, a chave PIX e os pagamentos pendentes.</p>
            <div className="actions">
              <button onClick={generate}>Gerar mensagem</button>
              {generated && (
                <button className="quiet" onClick={() => void copy()}>
                  Copiar mensagem
                </button>
              )}
            </div>
            {generated && (
              <label>
                Texto para WhatsApp
                <textarea id="whatsapp-message" value={message} readOnly rows={12} />
              </label>
            )}
            {message && !generated && (
              <p className="muted">Os dados mudaram. Gere uma nova mensagem.</p>
            )}
          </section>
        );
    }
  }

  return (
    <div className="layout">
      <a
        className="skip"
        href="#conteudo"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('conteudo')?.focus();
        }}
      >
        Ir para o conteúdo
      </a>
      <aside className="sidebar">
        <div className="sidebar-top">
          <a className="brand" href="#/dashboard" onClick={() => setMenu(false)}>
            Bolão Manager
          </a>
          <button
            className="menu quiet"
            type="button"
            aria-controls="sections"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? 'Fechar menu' : 'Menu'}
          </button>
        </div>
        <nav id="sections" className={menu ? 'expanded' : ''} aria-label="Seções">
          {visibleRoutes.map(([key, label]) => (
            <a
              href={'#/' + key}
              key={key}
              aria-current={key === route ? 'page' : undefined}
              onClick={() => {
                setMenu(false);
                setNotice('');
              }}
            >
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          {demo && <span className="demo-label">Modo demonstração</span>}
          <div className="actions">
            {demo && (
              <button className="quiet" onClick={() => setAction({ type: 'reset' })}>
                Reiniciar dados
              </button>
            )}
            <button className="quiet" disabled={logoutPending} onClick={onLogout}>
              Sair
            </button>
          </div>
        </header>
        {logoutError && (
          <p role="alert" className="error">
            {logoutError}
          </p>
        )}
        <main className="content" id="conteudo" tabIndex={-1}>
          <h1>{routes[route]}</h1>
          <p role="status" className={notice ? 'notice' : 'sr-only'}>
            {notice}
          </p>
          {renderScreen()}
        </main>
      </div>
      {action && (
        <ActionDialog
          action={action}
          state={state}
          source={source}
          onClose={() => setAction(undefined)}
          onSuccess={(next, feedback) => {
            if (action.type === 'reset') {
              window.location.hash = '/dashboard';
              setMessage('');
            }
            onChange(next);
            setAction(undefined);
            setNotice(feedback);
          }}
        />
      )}
    </div>
  );
}

function RemoteHistory({
  read,
  revision,
  poolId,
}: {
  read: (page: number) => Promise<AuditPage>;
  revision: number;
  poolId?: string;
}) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['audit', poolId, revision, page],
    queryFn: () => read(page),
    retry: false,
    gcTime: 0,
  });
  if (history.isPending) return <p role="status">Carregando histórico…</p>;
  if (history.isError)
    return (
      <div className="panel stack">
        <p role="alert">Não foi possível consultar o histórico.</p>
        <button onClick={() => void history.refetch()}>Tentar novamente</button>
      </div>
    );
  return (
    <History state={{ history: history.data.events }} pagination={history.data} onPage={setPage} />
  );
}
