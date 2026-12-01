const channel =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel('bolao-session-change') : undefined;

export function announceSessionChange() {
  channel?.postMessage('changed');
}

export function watchSessionChanges(clear: () => void) {
  const reload = () => window.location.reload();
  const hide = () => {
    document.getElementById('root')?.setAttribute('hidden', '');
    clear();
  };
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) reload();
  };
  channel?.addEventListener('message', reload);
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', restore);
  return () => {
    channel?.removeEventListener('message', reload);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pageshow', restore);
  };
}
