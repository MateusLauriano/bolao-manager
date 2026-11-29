import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { createApiSource } from './api';
import { Workspace } from './demo/Workspace';
import { sessionSchema } from '../contracts/auth';

const sessionKey = ['administrator-session'];

async function getSession() {
  const response = await fetch('/api/auth/session');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Servidor indisponível.');
  return sessionSchema.parse(await response.json());
}

export function App() {
  const queryClient = useQueryClient();
  const [sessionExpired, setSessionExpired] = useState(false);
  const session = useQuery({ queryKey: sessionKey, queryFn: getSession, retry: false });
  const login = useMutation({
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
      setSessionExpired(false);
      return queryClient.invalidateQueries({ queryKey: sessionKey });
    },
  });
  const logout = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Não foi possível encerrar a sessão. Tente novamente.');
    },
    onSuccess: () => {
      queryClient.setQueryData(sessionKey, null);
      queryClient.removeQueries({ queryKey: ['bolao'] });
      queryClient.removeQueries({ queryKey: ['audit'] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate(event.currentTarget);
  }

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
  return (
    <main className="login">
      <section aria-labelledby="page-title" className="login-card stack">
        <h1 id="page-title">Controle de Bolão</h1>
        {session.isPending && <p role="status">Verificando sessão…</p>}
        {session.isError && (
          <>
            <p className="error" role="alert">
              Servidor indisponível.
            </p>
            <button onClick={() => void session.refetch()}>Tentar novamente</button>
          </>
        )}
        {!session.isError && session.data === null && (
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
