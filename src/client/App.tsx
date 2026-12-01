import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { createApiSource } from './api';
import { Workspace } from './demo/Workspace';
import { ParticipantWorkspace } from './ParticipantWorkspace';
import { LoginLegal, ParticipantLogin } from './ParticipantLogin';
import { announceSessionChange, watchSessionChanges } from './session-lifecycle';
import { Startup } from './Startup';
import { useOnline } from './online';
import { sessionSchema } from '../contracts/auth';

import { participantSessionSchema } from '../contracts/participant-auth';

async function getParticipantSession(signal: AbortSignal) {
  const response = await fetch('/api/participant/session', {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) throw new Error('Servidor indisponível.');
  return participantSessionSchema.parse(await response.json());
}

const sessionKey = ['administrator-session'];
const participantSessionKey = ['participant-session'];

async function getSession(signal: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = window.setTimeout(abort, 10_000);
  signal.addEventListener('abort', abort, { once: true });
  try {
    if (signal.aborted) abort();
    const response = await fetch('/api/auth/session', {
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.headers.get('content-type')?.startsWith('application/json')) {
      if (response.status === 200) return sessionSchema.parse(await response.json());
      if (response.status === 401 && (await response.json())?.code === 'unauthenticated') {
        return null;
      }
    }
    throw new Error('Servidor indisponível.');
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export function App() {
  const queryClient = useQueryClient();
  const online = useOnline();
  useEffect(() => watchSessionChanges(() => queryClient.clear()), [queryClient]);
  const [sessionExpired, setSessionExpired] = useState(false);
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => getSession(signal),
    retry: (failureCount) => queryClient.getQueryData(sessionKey) === undefined && failureCount < 6,
    retryDelay: (attempt) => Math.min(2_000 * 2 ** attempt, 12_000),
  });
  const adminPath = window.location.pathname.replace(/\/$/, '') === '/administrador';
  const participant = useQuery({
    queryKey: participantSessionKey,
    queryFn: ({ signal }) => getParticipantSession(signal),
    enabled: !adminPath && session.data === null,
    retry: (failureCount) =>
      queryClient.getQueryData(participantSessionKey) === undefined && failureCount < 2,
    retryDelay: (attempt) => 1_000 * 2 ** attempt,
    gcTime: 0,
  });
  const adminContext = adminPath || Boolean(session.data);
  const hasParticipant = !adminContext && Boolean(participant.data?.participant);
  useEffect(() => {
    if (!hasParticipant) return;
    const reload = () => window.location.reload();
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [hasParticipant]);
  useEffect(() => {
    if (adminContext) queryClient.removeQueries({ queryKey: participantSessionKey });
  }, [adminContext, queryClient]);
  const login = useMutation({
    networkMode: 'always',
    mutationFn: async (form: HTMLFormElement) => {
      const data = new FormData(form);
      const body = JSON.stringify({ login: data.get('login'), password: data.get('password') });
      form.reset();
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (response.status === 401) throw new Error('Login ou senha inválidos.');
      if (response.status === 429) throw new Error('Muitas tentativas. Aguarde um minuto.');
      if (response.status === 400) throw new Error('Verifique o login e a senha informados.');
      if (!response.ok) throw new Error('Servidor indisponível.');
    },
    onSuccess: () => {
      announceSessionChange();
      setSessionExpired(false);
      return queryClient.invalidateQueries({ queryKey: sessionKey });
    },
  });
  const logout = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Não foi possível encerrar a sessão. Tente novamente.');
    },
    onSuccess: () => {
      announceSessionChange();
      queryClient.setQueryData(sessionKey, null);
      queryClient.removeQueries({ queryKey: ['bolao'] });
      queryClient.removeQueries({ queryKey: ['audit'] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate(event.currentTarget);
  }

  if (!online && !session.data) return <Startup />;
  if (session.data && !session.isError)
    return (
      <Authenticated
        key={session.data.pool.id}
        poolId={session.data.pool.id}
        logout={() => logout.mutate()}
        onExpire={() => setSessionExpired(true)}
        logoutPending={logout.isPending}
        logoutError={logout.error?.message}
      />
    );
  if (session.isPending) return <Startup />;
  if (session.isError) {
    return <Startup retry={session.isFetching ? undefined : () => void session.refetch()} />;
  }
  if (!adminPath && participant.isPending && !participant.isError) return <Startup />;
  if (!adminPath && participant.isError)
    return (
      <Startup retry={participant.isFetching ? undefined : () => void participant.refetch()} />
    );
  if (!adminPath && participant.data?.enabled) {
    const active = participant.data.participant;
    const refresh = () => participant.refetch();
    return active ? (
      <ParticipantWorkspace
        key={active.context}
        participant={active}
        onExit={() => {
          queryClient.setQueryData(participantSessionKey, { enabled: true, participant: null });
          void refresh();
        }}
      />
    ) : (
      <ParticipantLogin refresh={refresh} />
    );
  }
  return (
    <main className="login">
      <section aria-labelledby="page-title" className="login-card stack">
        <h1 id="page-title">Controle de Bolão</h1>
        {session.data === null && (
          <form className="stack" onSubmit={submit}>
            {sessionExpired && (
              <p className="notice" role="alert">
                A sessão expirou. Entre novamente.
              </p>
            )}
            <label>
              Login
              <input
                name="login"
                autoComplete="username"
                autoCapitalize="none"
                required
                maxLength={100}
              />
            </label>
            <label>
              Senha
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={256}
              />
            </label>
            <button disabled={login.isPending}>Entrar</button>
            {login.isError && (
              <p className="error" role="alert">
                {login.error.message}
              </p>
            )}
          </form>
        )}
        {adminPath && (
          <a className="legal-link" href="/">
            Acesso do participante
          </a>
        )}
        <LoginLegal />
      </section>
    </main>
  );
}

function Authenticated({
  poolId,
  logout,
  onExpire,
  logoutPending,
  logoutError,
}: {
  poolId: string;
  logout: () => void;
  onExpire: () => void;
  logoutPending: boolean;
  logoutError?: string;
}) {
  const client = useQueryClient();
  const [source] = useState(() =>
    createApiSource(() => {
      onExpire();
      client.setQueryData(sessionKey, null);
      client.removeQueries({ queryKey: ['bolao'] });
      client.removeQueries({ queryKey: ['audit'] });
    }),
  );
  const queryKey = ['bolao', poolId];
  const snapshot = useQuery({ queryKey, queryFn: source.read, retry: false, gcTime: 0 });
  if (snapshot.isError || snapshot.isPending)
    return (
      <main className="login">
        <section className="login-card stack">
          {snapshot.isPending ? (
            <p role="status">Carregando bolão…</p>
          ) : (
            <>
              <p className="error" role="alert">
                Não foi possível consultar o bolão.
              </p>
              <button onClick={() => void snapshot.refetch()}>Tentar novamente</button>
            </>
          )}
          <button className="quiet" disabled={logoutPending} onClick={logout}>
            Sair
          </button>
          {logoutError && (
            <p className="error" role="alert">
              {logoutError}
            </p>
          )}
        </section>
      </main>
    );
  return (
    <Workspace
      source={source}
      state={snapshot.data}
      onChange={(next) => {
        void client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, (current: typeof next | undefined) =>
          current && current.revision > next.revision ? current : next,
        );
      }}
      onLogout={logout}
      logoutPending={logoutPending}
      logoutError={logoutError}
      audit={source.audit}
      poolId={poolId}
    />
  );
}
