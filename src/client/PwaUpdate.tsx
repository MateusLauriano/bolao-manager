import { useEffect, useState } from 'react';

export function PwaUpdate() {
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };

    void navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (listeners.signal.aborted) return;
        function checkWaiting() {
          setWaiting(Boolean(registration.waiting && navigator.serviceWorker.controller));
        }
        function watchInstallation() {
          registration.installing?.addEventListener('statechange', checkWaiting, options);
        }
        registration.addEventListener('updatefound', watchInstallation, options);
        document.addEventListener(
          'visibilitychange',
          () => {
            if (document.visibilityState === 'visible') {
              void registration.update().catch(() => {});
            }
          },
          options,
        );
        watchInstallation();
        checkWaiting();
      })
      .catch(() => {});

    return () => listeners.abort();
  }, []);

  if (!waiting) return null;
  return (
    <aside className="pwa-update" role="status">
      Nova versão disponível. Ao terminar, feche o app e as abas do Bolão para atualizar.
    </aside>
  );
}
