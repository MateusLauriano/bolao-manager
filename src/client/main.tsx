import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LegalPage } from './LegalPage';
import { PwaUpdate } from './PwaUpdate';
import './styles.css';

const DemoApp =
  import.meta.env.DEV && import.meta.env.VITE_DEMO === '1'
    ? lazy(() => import('./demo/DemoApp'))
    : App;

const queryClient = new QueryClient();
const pathname = window.location.pathname.replace(/\/$/, '');
const isLegalPage = pathname === '/privacidade' || pathname === '/termos';

if (isLegalPage) {
  document.title =
    (pathname === '/privacidade' ? 'Política de Privacidade' : 'Termos de Uso') +
    ' | Bolão Manager';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<p role="status">Carregando…</p>}>
        {isLegalPage ? <LegalPage privacy={pathname === '/privacidade'} /> : <DemoApp />}
        {import.meta.env.PROD && <PwaUpdate />}
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
);
