import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { normalizeEmail } from '../contracts/bolao';

export function LoginLegal() {
  return (
    <footer className="login-legal">
      <a className="legal-link" href="/privacidade">
        Política de Privacidade
      </a>
      <a className="legal-link" href="/termos">
        Termos de Uso
      </a>
    </footer>
  );
}

async function post(path: string, payload?: object) {
  const response = await fetch('/api/participant/' + path, {
    method: 'POST',
    ...(payload && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) throw new Error('Código inválido ou expirado.');
  if (!response.ok) throw new Error('Não foi possível concluir. Tente novamente.');
}

export function ParticipantLogin({
  participant,
  refresh,
}: {
  participant: { name: string } | null;
  refresh: () => Promise<unknown>;
}) {
  const [email, setEmail] = useState('');
  const [requested, setRequested] = useState(false);
  const [digits, setDigits] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (!resendAt || !requested || clock >= resendAt) return;
    const timer = window.setTimeout(() => setClock(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [resendAt, requested, clock]);

  const request = useMutation({
    mutationFn: (address: string) => post('request-code', { email: address }),
    onSuccess: (_, address) => {
      const now = Date.now();
      setEmail(address);
      setRequested(true);
      setDigits('');
      setClock(now);
      setResendAt(now + 60_000);
    },
  });
  const verify = useMutation({
    mutationFn: () => post('verify-code', { email, code: digits }),
    onSuccess: () => {
      setRequested(false);
      setEmail('');
      setDigits('');
      return refresh();
    },
  });
  const logout = useMutation({ mutationFn: () => post('logout'), onSuccess: refresh });
  const busy = request.isPending || verify.isPending;
  const remaining = Math.max(0, Math.ceil((resendAt - clock) / 1000));
  const countdown = remaining === 60 ? '01:00' : `00:${String(remaining).padStart(2, '0')}`;
  const error = request.error ?? verify.error ?? logout.error;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (requested) verify.mutate();
    else request.mutate(normalizeEmail(email));
  }

  return (
    <main className="login participant-login">
      <section className="login-card stack" aria-labelledby="page-title">
        {participant ? (
          <>
            <h1 id="page-title">Olá, {participant.name}</h1>
            <p>Você está na área do participante.</p>
            <button disabled={logout.isPending} onClick={() => logout.mutate()}>
              Sair
            </button>
          </>
        ) : (
          <>
            <header className="participant-login-header">
              {!requested && <img src="/icons/bolao-192.png" alt="" width={64} height={64} />}
              <h1 id="page-title">{requested ? 'Confirme seu acesso' : 'Controle de Bolão'}</h1>
              {!requested && <p>Acompanhe sua participação</p>}
            </header>
            <form onSubmit={submit} className="stack">
              {requested ? (
                <>
                  <p id="code-hint">
                    Se o e-mail estiver habilitado, você receberá um código de 6 dígitos.
                  </p>
                  <div className="access-code">
                    <input
                      aria-label="Código de 6 dígitos"
                      autoFocus
                      aria-describedby="code-hint"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      value={digits}
                      onChange={(event) =>
                        setDigits(event.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      pattern="[0-9]{6}"
                      required
                    />
                    <div className="access-code-boxes" aria-hidden="true">
                      {Array.from({ length: 6 }, (_, index) => (
                        <span
                          className={index === Math.min(digits.length, 5) ? 'current' : ''}
                          key={index}
                        >
                          {digits[index] ?? '–'}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button disabled={busy || digits.length !== 6}>Confirmar acesso</button>
                </>
              ) : (
                <>
                  <h2>Acesse sua conta</h2>
                  <p>Informe o e-mail cadastrado no bolão.</p>
                  <label>
                    E-mail
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      placeholder="seuemail@exemplo.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                  </label>
                  <button disabled={busy}>Receber código de acesso</button>
                </>
              )}
            </form>
            {requested ? (
              <div className="participant-login-links">
                <button
                  className="quiet"
                  disabled={busy || remaining > 0}
                  onClick={() => {
                    verify.reset();
                    request.mutate(email);
                  }}
                >
                  {remaining > 0 ? 'Reenviar código em ' + countdown : 'Reenviar código'}
                </button>
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => {
                    verify.reset();
                    request.reset();
                    setDigits('');
                    setRequested(false);
                  }}
                >
                  Alterar e-mail
                </button>
              </div>
            ) : (
              <>
                <a className="legal-link participant-admin-link" href="/administrador">
                  Acesso administrativo
                </a>
                <LoginLegal />
              </>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
      </section>
    </main>
  );
}
