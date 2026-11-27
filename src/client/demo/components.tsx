import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Balances, Entry, Preview } from '../../contracts/bolao';
import { day, money, time, today } from './format';

const balanceLabels = {
  bank: 'Saldo bancário',
  invoices: 'Faturas em aberto',
  contribution: 'Saldo de contribuição',
  difference: 'Diferença',
} as const;

export function BalanceCards({
  values,
  dashboard = false,
  onInvoices,
}: {
  values: Balances;
  dashboard?: boolean;
  onInvoices?: () => void;
}) {
  return (
    <div className={dashboard ? 'metrics dashboard-metrics' : 'metrics'}>
      {(Object.keys(balanceLabels) as (keyof Balances)[]).map((key) => (
        <article className="metric" key={key}>
          {key === 'invoices' && onInvoices ? (
            <button className="quiet" onClick={onInvoices}>
              {balanceLabels[key]}
            </button>
          ) : (
            <span>{balanceLabels[key]}</span>
          )}
          <Amount value={values[key]} />
        </article>
      ))}
    </div>
  );
}

export function Amount({ value }: { value: number }) {
  return <strong className={'amount' + (value < 0 ? ' negative' : '')}>{money(value)}</strong>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Field({
  label,
  name,
  type = 'text',
  value,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        inputMode={name === 'amount' || name === 'prize' ? 'decimal' : undefined}
      />
    </label>
  );
}

export const EffectiveDate = () => (
  <Field label="Data efetiva" name="date" type="date" value={today()} />
);

export function Select({
  label,
  name,
  values,
  initial,
}: {
  label: string;
  name: string;
  values: readonly string[];
  initial?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={initial}>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  );
}

export function Modal({
  title,
  onClose,
  showClose,
  children,
}: {
  title: string;
  onClose: () => void;
  showClose: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const viewport = window.visualViewport;
    function fitViewport() {
      if (!viewport || !dialog) return;
      dialog.style.setProperty('--dialog-height', `${viewport.height}px`);
      dialog.style.setProperty('--dialog-top', `${viewport.offsetTop}px`);
    }
    dialog.showModal();
    fitViewport();
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    return () => {
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="section-heading">
        <h2 id="dialog-title">{title}</h2>
        {showClose && (
          <button className="quiet icon-button" type="button" aria-label="Fechar" onClick={onClose}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}

export function Effects({ preview }: { preview: Preview }) {
  return (
    <div className="stack">
      {preview.lines.map((line, index) => (
        <p key={line + index}>{line}</p>
      ))}
      {preview.warning && (
        <p role="alert" className="warning">
          {preview.warning}
        </p>
      )}
      <dl className="effects">
        {preview.person && (
          <div>
            <dt>Saldo de {preview.person.name}</dt>
            <dd>
              {money(preview.person.before)} → {money(preview.person.after)}
            </dd>
          </div>
        )}
        {(Object.keys(balanceLabels) as (keyof Balances)[]).map((key) => (
          <div key={key}>
            <dt>{balanceLabels[key]}</dt>
            <dd>
              {money(preview.before[key])} → {money(preview.after[key])}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Period({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <>
      <label>
        De
        <input type="date" value={from} onChange={(event) => onFrom(event.target.value)} />
      </label>
      <label>
        Até
        <input type="date" value={to} onChange={(event) => onTo(event.target.value)} />
      </label>
    </>
  );
}

export function Ledger({
  entries,
  total,
  onReverse,
  canReverse,
  gameNames,
}: {
  entries: Entry[];
  total?: number;
  onReverse?: (entry: Entry) => void;
  gameNames?: Record<string, string>;
  canReverse?: (entry: Entry) => boolean;
}) {
  const [kind, setKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [order, setOrder] = useState('recent');
  const kinds = [...new Set(entries.map((entry) => entry.kind))].sort();
  const rows = entries
    .filter(
      (entry) =>
        (!kind || entry.kind === kind) &&
        (!from || entry.date >= from) &&
        (!to || entry.date <= to),
    )
    .sort(
      (a, b) =>
        (order === 'value' ? b.value - a.value : 0) ||
        b.date.localeCompare(a.date) ||
        b.recorded.localeCompare(a.recorded) ||
        b.id.localeCompare(a.id),
    );
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>Extrato</h2>
        {total !== undefined && (
          <span>
            Saldo atual <Amount value={total} />
          </span>
        )}
      </div>
      <div className="filters">
        <Period from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <label>
          Tipo
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">Todos</option>
            {kinds.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Ordenar por
          <select value={order} onChange={(event) => setOrder(event.target.value)}>
            <option value="recent">Mais recentes</option>
            <option value="value">Maior valor</option>
          </select>
        </label>
      </div>
      {rows.length ? (
        <ul className="rows">
          {rows.map((entry) => (
            <li key={entry.id} className="row">
              <div>
                <strong>{entry.description}</strong>
                <p className="muted">
                  {entry.kind} · {day(entry.date)}
                </p>
                <details>
                  <summary>Registro e referências</summary>
                  <p>
                    {entry.id} · {time(entry.recorded)}
                  </p>
                  {entry.gameIds?.length && (
                    <ul>
                      {entry.gameIds.map((id) => (
                        <li key={id}>
                          <a href={'#/jogos/' + id}>{gameNames?.[id] ?? id}</a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(entry.originalId || entry.gameId || entry.collectiveId) && (
                    <p>
                      Vínculos{' '}
                      {[entry.originalId, entry.gameId, entry.collectiveId]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </details>
              </div>
              <div className="row-end">
                <strong className={entry.value < 0 ? 'amount negative' : 'amount'}>
                  {entry.value > 0 ? '+' : ''}
                  {money(entry.value)}
                </strong>
                {onReverse && canReverse?.(entry) && (
                  <button className="quiet" onClick={() => onReverse(entry)}>
                    Estornar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nenhum lançamento encontrado.</Empty>
      )}
    </section>
  );
}
