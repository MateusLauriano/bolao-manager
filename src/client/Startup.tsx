import { useSyncExternalStore } from 'react';

function subscribeOnline(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function Startup({ retry }: { retry?: () => void }) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  return (
    <main className="startup">
      <img src="/icons/bolao-192.png" alt="" width={72} height={72} />
      <h1>Controle de Bolão</h1>
      {online && !retry && <span className="startup-spinner" aria-hidden="true" />}
      <p role="status">
        {!online
          ? 'Sem conexão. Conecte-se para continuar.'
          : retry
            ? 'Servidor indisponível.'
            : 'Preparando seu ambiente...'}
      </p>
      {online && retry && <button onClick={retry}>Tentar novamente</button>}
    </main>
  );
}
