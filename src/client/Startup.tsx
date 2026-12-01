import { useOnline } from './online';

export function Startup({ retry }: { retry?: () => void }) {
  const online = useOnline();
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
