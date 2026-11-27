import { useState } from 'react';
import type { BolaoSource } from '../../contracts/bolao';
import { whatsapp } from './format';
import { Workspace } from './Workspace';
import { createDemoSource } from './source';

export default function DemoApp({ source: supplied }: { source?: BolaoSource }) {
  const [source] = useState(() => supplied ?? createDemoSource());
  const [state, setState] = useState(() => source.read());
  const [loggedIn, setLoggedIn] = useState(false);

  if (loggedIn)
    return (
      <Workspace
        source={{
          ...source,
          async generateMessage() {
            const state = source.confirm(source.preview({ type: 'message' }));
            return { state, text: whatsapp(state), revision: state.revision };
          },
        }}
        state={state}
        onChange={setState}
        onLogout={() => setLoggedIn(false)}
      />
    );

  return (
    <main className="login">
      <section className="login-card stack">
        <span className="demo-label">Modo demonstração</span>
        <h1>Bolão Manager</h1>
        <p>
          Experimente a administração do bolão com dados fictícios. As alterações ficam nesta
          sessão.
        </p>
        <button onClick={() => setLoggedIn(true)}>Entrar como administrador</button>
      </section>
    </main>
  );
}
