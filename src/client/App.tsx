import { useQuery } from '@tanstack/react-query';
import { healthResponseSchema } from '../contracts/health';

async function getHealth(): Promise<'ok'> {
  const response = await fetch('/api/health');
  if (!response.ok) throw new Error('Não foi possível verificar a disponibilidade do servidor.');
  const body: unknown = await response.json();
  return healthResponseSchema.parse(body).status;
}

export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: getHealth, retry: false });
  return (
    <main className="app-shell">
      <section aria-labelledby="page-title" className="bootstrap-card">
        <p className="eyebrow">Controle de Bolão</p>
        <h1 id="page-title">Bootstrap técnico concluído</h1>
        <p>
          A fundação da aplicação está pronta. Funcionalidades de negócio serão adicionadas nas
          próximas milestones.
        </p>
        <p aria-live="polite" className="health-status">
          {health.isPending && 'Verificando servidor…'}
          {health.isSuccess && 'Servidor disponível.'}
          {health.isError && 'Servidor indisponível.'}
        </p>
      </section>
    </main>
  );
}
