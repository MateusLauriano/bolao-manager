import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AuditPage, Snapshot, WorkspaceSource } from '../../contracts/bolao';
import { useQuery } from '@tanstack/react-query';
import { ActionDialog, type Action } from './forms';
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
  dashboard: 'Início',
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
const primaryIcons = {
  dashboard: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z',
  jogos: 'M4 5h16v14H4zM4 9h16M8 3v4m8-4v4m-8 7h3',
  participantes: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2',
  financeiro: 'M3 7h18v12H3zM3 7l14-4 1 4m-2 6h2',
} as const;
const primaryRoutes = Object.keys(primaryIcons) as (keyof typeof primaryIcons)[];

function TabIcon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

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
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState<{ text: string; revision: number }>();
  const [generating, setGenerating] = useState(false);
  const [messageError, setMessageError] = useState('');
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const sections = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    sections.current?.querySelector<HTMLElement>('a:not(.primary-section)')?.focus();
    function closeOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !sections.current?.contains(event.target) &&
        !moreButton.current?.contains(event.target)
      ) {
        setMenu(false);
      }
    }
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [menu]);
  const location = useSyncExternalStore(subscribe, hash);
  const [, path, id] = location.split('/');
  const route = routeEntries.find(([key]) => key === path)?.[0] ?? 'dashboard';
  useEffect(() => {
    document.title = `${routes[route]} | Controle de Bolão`;
  }, [route]);

  const props = { state, act: setAction };
  const generated = message && message.revision === state.revision;
  async function copy() {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(message.text);
      setNotice('Mensagem copiada.');
    } catch {
      messageField.current?.focus();
      messageField.current?.select();
      setNotice('Texto selecionado. Use o comando Copiar do dispositivo.');
    }
  }
  async function generate() {
    setGenerating(true);
    setMessageError('');
    try {
      const result = await source.generateMessage();
      onChange(result.state);
      setMessage({ text: result.text, revision: result.revision });
      setNotice('Mensagem gerada.');
    } catch (error) {
      setMessageError(
        error instanceof Error ? error.message : 'Não foi possível gerar a mensagem.',
      );
    } finally {
      setGenerating(false);
    }
  }
  function renderScreen() {
    switch (route) {
      case 'dashboard':
        return <Dashboard {...props} />;
      case 'participantes':
        return id ? (
          <PersonDetail key={id} {...props} id={id} poolId={poolId} />
        ) : (
          <People {...props} />
        );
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
          <section className="panel stack record-detail pix-panel">
            <h2>Chave PIX da mensagem</h2>
            <p className="pix-key">{state.pix || 'Não configurada'}</p>
            <button onClick={() => setAction({ type: 'pix', pix: state.pix, demo })}>
              Alterar PIX
            </button>
          </section>
        );
      case 'whatsapp':
        return (
          <section className="panel stack record-detail message-panel">
            <h2>Mensagem do bolão</h2>
            <p>Gere um texto com os próximos sorteios, a chave PIX e os pagamentos pendentes.</p>
            <div className="actions message-actions">
              <button disabled={generating} onClick={() => void generate()}>
                {generating ? 'Gerando…' : 'Gerar mensagem'}
              </button>
              {generated && (
                <button className="quiet" onClick={() => void copy()}>
                  Copiar mensagem
                </button>
              )}
            </div>
            {messageError && (
              <p role="alert" className="error">
                {messageError}
              </p>
            )}
            {generated && (
              <label className="message-content">
                Texto para WhatsApp
                <textarea ref={messageField} value={message.text} readOnly rows={12} />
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
    <div
      className="layout"
      onKeyDown={(event) => {
        if (menu && event.key === 'Escape') {
          setMenu(false);
          moreButton.current?.focus();
        }
      }}
    >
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
            Controle de Bolão
          </a>
        </div>

        <nav ref={sections} id="sections" className={menu ? 'expanded' : ''} aria-label="Seções">
          {routeEntries.map(([key, label]) => (
            <a
              href={'#/' + key}
              key={key}
              className={key in primaryIcons ? 'primary-section' : undefined}
              aria-current={key === route ? 'page' : undefined}
              onClick={() => {
                setMenu(false);
                setNotice('');
              }}
            >
              {label}
            </a>
          ))}
          <div className="mobile-session">
            {demo && (
              <button
                className="quiet"
                onClick={() => {
                  setMenu(false);
                  setAction({ type: 'reset' });
                }}
              >
                Reiniciar dados
              </button>
            )}
            <button
              className="quiet"
              disabled={logoutPending}
              onClick={() => {
                setMenu(false);
                onLogout();
              }}
            >
              Sair
            </button>
          </div>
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
          <div className="workspace-heading">
            <h1>{routes[route]}</h1>
            {demo && <span className="demo-label mobile-demo">Modo demonstração</span>}
          </div>
          <p role="status" className={notice ? 'notice' : 'sr-only'}>
            {notice}
          </p>
          {renderScreen()}
        </main>
      </div>
      <nav className="mobile-tabs" aria-label="Navegação principal">
        {primaryRoutes.map((key) => (
          <a
            key={key}
            href={'#/' + key}
            aria-current={key === route ? 'page' : undefined}
            onClick={() => {
              setMenu(false);
              setNotice('');
            }}
          >
            <TabIcon path={primaryIcons[key]} />
            {routes[key]}
          </a>
        ))}
        <button
          ref={moreButton}
          type="button"
          className="more-tab"
          aria-controls="sections"
          aria-expanded={menu}
          data-current={!(route in primaryIcons)}
          onClick={() => setMenu(!menu)}
        >
          <TabIcon path={menu ? 'm6 6 12 12M18 6 6 18' : 'M5 12h.01m6.99 0h.01m6.99 0h.01'} />
          Mais
        </button>
      </nav>
      {action && (
        <ActionDialog
          action={action}
          state={state}
          source={source}
          onClose={() => setAction(undefined)}
          onSuccess={(next, feedback) => {
            if (action.type === 'reset') {
              window.location.hash = '/dashboard';
              setMessage(undefined);
              setMessageError('');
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
      <div className="panel stack record-detail">
        <p className="error" role="alert">
          Não foi possível consultar o histórico.
        </p>
        <button onClick={() => void history.refetch()}>Tentar novamente</button>
      </div>
    );
  return (
    <History state={{ history: history.data.events }} pagination={history.data} onPage={setPage} />
  );
}
