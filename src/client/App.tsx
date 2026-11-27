import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });
  const logout = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Não foi possível encerrar a sessão. Tente novamente.');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate(event.currentTarget);
  }

  return (
    <main className="app-shell">
      <section aria-labelledby="page-title" className="bootstrap-card">
        <p className="eyebrow">Controle de Bolão</p>
        <h1 id="page-title">{session.data?.pool.name ?? 'Bolão Manager'}</h1>
        {session.isPending && <p role="status">Verificando sessão…</p>}
        {session.isError && (
          <>
            <p role="alert">Servidor indisponível.</p>
            <button onClick={() => void session.refetch()}>Tentar novamente</button>
          </>
        )}
        {!session.isError && session.data === null && (
          <form onSubmit={submit}>
            <p>
              <label>
                Login <input name="login" autoComplete="username" required maxLength={100} />
              </label>
            </p>
            <p>
              <label>
                Senha{' '}
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={256}
                />
              </label>
            </p>
            <button disabled={login.isPending}>Entrar</button>
            {login.isError && <p role="alert">{login.error.message}</p>}
          </form>
        )}
        {!session.isError && session.data && (
          <>
            <p>Sessão de administrador ativa.</p>
            <button disabled={logout.isPending} onClick={() => logout.mutate()}>
              Sair
            </button>
            {logout.isError && <p role="alert">{logout.error.message}</p>}
          </>
        )}
      </section>
    </main>
  );
}
