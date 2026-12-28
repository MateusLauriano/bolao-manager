import { PeriodFilters } from '../PeriodFilters';
import { defaultConsultationPeriod } from '../consultation-period';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Balances, Entry, Game, Person, Preview } from '../../contracts/bolao';
import { day, money, share, time, today } from './format';

import type { LedgerContext } from './ledger-context';

const balanceLabels = {
  bank: 'Saldo bancário',
  invoices: 'Faturas em aberto',
  contribution: 'Saldo de contribuição',
  forecast: 'Jogos previstos',
  difference: 'Diferença',
} as const;

export function BalanceCards({
  values,
  games,
  onInvoices,
}: {
  games: Game[];
  values: Balances;
  onInvoices?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="cash-overview" aria-label="Resumo financeiro">
      <article className="cash-balance">
        <span>{balanceLabels.bank}</span>
        <Amount value={values.bank} />
      </article>
      <div className="cash-details">
        {onInvoices && (
          <article>
            <button className="cash-line invoice-link" onClick={onInvoices}>
              <span>{balanceLabels.invoices}</span>
              <Amount value={values.invoices} />
              <span className="cash-chevron" aria-hidden="true" />
            </button>
          </article>
        )}
        <article>
          <button
            className="cash-line invoice-link"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <span>{balanceLabels.forecast}</span>
            <Amount value={values.forecast} />
            <span className="cash-chevron" aria-hidden="true" />
          </button>
          {expanded && (
            <div className="forecast-list">
              {games.length ? (
                games.map((g) => (
                  <div className="cash-line" key={g.id}>
                    <span>
                      {g.description} · {day(g.draw)}
                    </span>
                    <Amount value={g.forecast ?? 0} />
                  </div>
                ))
              ) : (
                <p>Nenhum jogo em andamento.</p>
              )}
            </div>
          )}
        </article>
        {(['invoices', 'contribution', 'difference'] as const)
          .filter((key) => key !== 'invoices' || !onInvoices)
          .map((key) => (
            <article className="cash-line" key={key}>
              <span>{balanceLabels[key]}</span>
              <Amount value={values[key]} />
            </article>
          ))}
      </div>
    </section>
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
  min,
  max,
  value,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  min?: string;
  max?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} min={min} max={max} defaultValue={value} required={required} />
    </label>
  );
}

export function EffectiveDate({ originalDate }: { originalDate?: string }) {
  const current = today();
  return (
    <Field
      label="Data efetiva"
      name="date"
      type="date"
      value={current}
      min={originalDate}
      max={originalDate ? current : undefined}
    />
  );
}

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
  className,
}: {
  title: string;
  onClose: () => void;
  showClose: boolean;
  children: ReactNode;
  className?: string;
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
      className={className}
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

function ChangedFields({
  title,
  fields,
}: {
  title: string;
  fields: { label: string; before: string; after: string }[];
}) {
  const updates = fields.filter(({ before, after }) => before !== after);
  return (
    <section className="movement-balances" aria-label={title}>
      <h3>{title}</h3>
      {updates.length > 0 ? (
        <dl className="review-update-list">
          {updates.map(({ label, before, after }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <span className="muted">Antes: {before || 'Não informado'}</span>
                <strong>Depois: {after || 'Não informado'}</strong>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">Os dados informados são iguais aos atuais.</p>
      )}
    </section>
  );
}

export function Effects({
  preview,
  game,
  previousPix,
  reviewedPerson,
  settlementGameNames,
  refundParticipants,
  reversedEntry,
}: {
  preview: Preview;
  game?: Game;
  previousPix?: string;
  reviewedPerson?: Person;
  settlementGameNames?: string[];
  refundParticipants?: string[];
  reversedEntry?: Entry;
}) {
  const { operation, person } = preview;
  const reversingCollective = operation.type === 'reverseCollective';
  const reversingEntry = operation.type === 'reverse' || reversingCollective;
  const individual = operation.type === 'individual' || reversingEntry ? person : undefined;
  const correctingCost = operation.type === 'correctGameCost';
  const gameCost = operation.type === 'finishGame' || correctingCost;
  const bank = operation.type === 'bank';
  const collective = operation.type === 'collective';
  const reversingSettlement = operation.type === 'reverseSettlement';
  const settlement = operation.type === 'settleGames' || reversingSettlement;
  const movement =
    operation.type === 'individual' || bank || collective || reversingEntry ? operation : undefined;
  const reviewed = movement && (individual || bank || collective || reversingEntry);
  const mainBalance = individual ?? { before: preview.before.bank, after: preview.after.bank };
  const balanceTitle = individual ? `Saldo de ${individual.name}` : balanceLabels.bank;
  const change = mainBalance.after - mainBalance.before;
  const financialEffects = (
    <dl className="effects">
      {!individual && person && (
        <div>
          <dt>Saldo de {person.name}</dt>
          <dd>
            {money(person.before)} → {money(person.after)}
          </dd>
        </div>
      )}
      {(Object.keys(balanceLabels) as (keyof Balances)[])
        .filter(
          (key) =>
            key !== 'bank' ||
            (!bank && !collective && !settlement && (!reversingEntry || Boolean(individual))),
        )
        .filter((key) => key !== 'invoices' || (!settlement && (!gameCost || !game)))
        .map((key) => (
          <div key={key}>
            <dt>{balanceLabels[key]}</dt>
            <dd>
              {money(preview.before[key])} → {money(preview.after[key])}
            </dd>
          </div>
        ))}
    </dl>
  );

  if (operation.type === 'pix') {
    return (
      <div className="stack">
        <ChangedFields
          title="Chave PIX da mensagem"
          fields={[
            {
              label: 'Chave PIX',
              before: previousPix || 'Não configurada',
              after: operation.pix || 'Não configurada',
            },
          ]}
        />
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Consultar saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (operation.type === 'setActive' && reviewedPerson) {
    return (
      <div className="stack">
        <div className="movement-summary">
          <strong>{reviewedPerson.name}</strong>
        </div>
        <section className="movement-balances" aria-label="Situação do participante">
          <dl>
            <div>
              <dt>Situação atual</dt>
              <dd>{reviewedPerson.active ? 'Ativo' : 'Inativo'}</dd>
            </div>
            <div>
              <dt>Após confirmar</dt>
              <dd>{operation.active ? 'Ativo' : 'Inativo'}</dd>
            </div>
          </dl>
        </section>
        <p>
          {operation.active
            ? 'O participante voltará a aparecer nas seleções de participantes ativos.'
            : 'O participante deixará de aparecer nas seleções de participantes ativos.'}
        </p>
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Consultar saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (operation.type === 'createPerson' || (operation.type === 'editPerson' && reviewedPerson)) {
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{operation.name}</strong>
            <p className="muted">{reviewedPerson?.active === false ? 'Inativo' : 'Ativo'}</p>
          </div>
        </div>
        {reviewedPerson ? (
          <ChangedFields
            title="Alterações do participante"
            fields={[
              { label: 'Nome', before: reviewedPerson.name, after: operation.name },
              {
                label: 'Telefone',
                before: reviewedPerson.phone ?? '',
                after: operation.phone ?? '',
              },
              { label: 'E-mail', before: reviewedPerson.email ?? '', after: operation.email ?? '' },
            ]}
          />
        ) : (
          <section className="movement-balances" aria-label="Dados de contato">
            <dl className="review-update-list">
              <div>
                <dt>Telefone</dt>
                <dd>{operation.phone || 'Não informado'}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{operation.email || 'Não informado'}</dd>
              </div>
            </dl>
          </section>
        )}
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Consultar saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (settlement) {
    const games = reversingSettlement ? (settlementGameNames ?? []) : preview.lines.slice(2);
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{reversingSettlement ? 'Retorno ao caixa' : 'Saída do caixa'}</strong>
            <p className="muted">
              {reversingSettlement
                ? 'Estorno integral'
                : operation.ids.length === 1
                  ? '1 jogo'
                  : `${operation.ids.length} jogos`}
            </p>
          </div>
          <Amount value={preview.after.bank - preview.before.bank} />
        </div>
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <section
          className="movement-balances"
          aria-label={
            reversingSettlement
              ? 'Saldos antes e depois do estorno'
              : 'Saldos antes e depois da baixa'
          }
        >
          <dl>
            {(['bank', 'invoices'] as const).map((key) => (
              <div key={key}>
                <dt>{balanceLabels[key]}</dt>
                <dd>
                  {money(preview.before[key])} → <Amount value={preview.after[key]} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="movement-balances" aria-labelledby="settlement-review-heading">
          <h3 id="settlement-review-heading">
            {reversingSettlement ? 'Faturas reabertas' : 'Jogos a baixar'}
          </h3>
          {reversingSettlement && <p className="muted">{preview.lines[1]}</p>}
          {games.length > 0 && (
            <ul className="settlement-review-list">
              {games.map((line, index) => (
                <li key={line + index}>{line}</li>
              ))}
            </ul>
          )}
        </section>
        <dl className="movement-review-details">
          <div>
            <dt>{reversingSettlement ? 'Motivo' : 'Descrição'}</dt>
            <dd>{operation.description}</dd>
          </div>
          <div>
            <dt>{reversingSettlement ? 'Data efetiva do estorno' : 'Data efetiva do pagamento'}</dt>
            <dd>{day(operation.date)}</dd>
          </div>
        </dl>
        <details className="movement-effects">
          <summary>Impacto nos demais saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (operation.type === 'cancelGame' && game) {
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{game.description}</strong>
            <p className="muted">Total devolvido aos saldos</p>
          </div>
          <Amount value={preview.after.contribution - preview.before.contribution} />
        </div>
        <section className="movement-balances" aria-labelledby="game-refund-heading">
          <h3 id="game-refund-heading">Devolução das contribuições</h3>
          {preview.lines.slice(1).map((line, index) => (
            <p key={line + index}>{line}</p>
          ))}
          {refundParticipants && refundParticipants.length > 0 && (
            <details className="movement-effects">
              <summary>Participantes originais · {refundParticipants.length}</summary>
              <ul className="settlement-review-list">
                {refundParticipants.map((name, index) => (
                  <li key={name + index}>{name}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
        <dl className="movement-review-details">
          <div>
            <dt>Situação após confirmar</dt>
            <dd>Cancelado</dd>
          </div>
        </dl>
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Impacto no caixa e nos demais saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (gameCost && game) {
    const invoiceChange = preview.after.invoices - preview.before.invoices;
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{game.description}</strong>
            <p className="muted">{correctingCost ? 'Ajuste na fatura' : 'Custo real'}</p>
          </div>
          <Amount value={correctingCost ? invoiceChange : operation.amount} />
        </div>
        {correctingCost && (
          <section className="movement-balances" aria-label="Custo do jogo">
            <dl>
              <div>
                <dt>Custo vigente</dt>
                <dd>
                  <Amount value={operation.amount - invoiceChange} />
                </dd>
              </div>
              <div>
                <dt>Novo custo real</dt>
                <dd>
                  <Amount value={operation.amount} />
                </dd>
              </div>
            </dl>
          </section>
        )}
        <section className="movement-balances" aria-labelledby="game-cost-invoices-heading">
          <h3 id="game-cost-invoices-heading">Faturas em aberto</h3>
          <dl>
            <div>
              <dt>Saldo atual</dt>
              <dd>
                <Amount value={preview.before.invoices} />
              </dd>
            </div>
            <div>
              <dt>{correctingCost ? 'Após a correção' : 'Após a finalização'}</dt>
              <dd>
                <Amount value={preview.after.invoices} />
              </dd>
            </div>
          </dl>
        </section>
        <dl className="movement-review-details">
          <div>
            <dt>Data efetiva</dt>
            <dd>{day(operation.date)}</dd>
          </div>
          {correctingCost ? (
            <div>
              <dt>Motivo</dt>
              <dd>{operation.description}</dd>
            </div>
          ) : (
            <div>
              <dt>Situação após confirmar</dt>
              <dd>Finalizado</dd>
            </div>
          )}
        </dl>
        {preview.lines.slice(correctingCost ? 2 : 1).map((line, index) => (
          <p className="muted" key={line + index}>
            {line}
          </p>
        ))}
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Impacto no caixa e nos demais saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (operation.type === 'editGame' && game) {
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{operation.description}</strong>
            <p className="muted">Sorteio em {day(operation.draw)}</p>
          </div>
        </div>
        <ChangedFields
          title="Alterações do jogo"
          fields={[
            { label: 'Descrição', before: game.description, after: operation.description },
            { label: 'Data do sorteio', before: day(game.draw), after: day(operation.draw) },
            {
              label: 'Valor previsto do jogo',
              before: money(game.forecast ?? 0),
              after: money(operation.forecast ?? game.forecast ?? 0),
            },
            { label: 'Prêmio estimado', before: money(game.prize), after: money(operation.prize) },
          ]}
        />
        <div className="movement-summary">
          <strong>Prêmio estimado por pessoa</strong>
          <Amount value={share({ ...game, prize: operation.prize })} />
        </div>
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Impacto no caixa e nos demais saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  if (operation.type === 'createGame') {
    return (
      <div className="stack">
        <div className="movement-summary">
          <div>
            <strong>{operation.description}</strong>
            <p className="muted">Sorteio em {day(operation.draw)}</p>
          </div>
        </div>
        <section className="movement-balances" aria-label="Valores do jogo">
          <dl>
            <div>
              <dt>Valor previsto do jogo</dt>
              <dd>
                <Amount value={operation.forecast ?? 0} />
              </dd>
            </div>
            <div>
              <dt>Prêmio estimado</dt>
              <dd>
                <Amount value={operation.prize} />
              </dd>
            </div>
            <div>
              <dt>Contribuição individual</dt>
              <dd>
                <Amount value={operation.amount} />
              </dd>
            </div>
            <div>
              <dt>Cobrança total</dt>
              <dd>
                <Amount value={preview.before.contribution - preview.after.contribution} />
              </dd>
            </div>
          </dl>
        </section>
        {preview.lines.slice(1).map((line, index) => (
          <p className="muted" key={line + index}>
            {line}
          </p>
        ))}
        {preview.warning && (
          <p role="alert" className="warning">
            {preview.warning}
          </p>
        )}
        <details className="movement-effects">
          <summary>Impacto no caixa e nos demais saldos</summary>
          {financialEffects}
        </details>
      </div>
    );
  }

  return (
    <div className="stack">
      {reviewed && movement ? (
        <>
          <div className="movement-summary">
            <div>
              <strong>
                {individual?.name ??
                  (collective || reversingCollective ? 'Crédito coletivo' : 'Caixa do bolão')}
              </strong>
              <p className="muted">
                {reversingCollective
                  ? 'Estorno integral'
                  : reversingEntry
                    ? 'Efeito do estorno no saldo'
                    : collective
                      ? 'Valor total creditado'
                      : 'kind' in movement
                        ? movement.kind
                        : undefined}
              </p>
            </div>
            <strong className={'amount' + (change < 0 ? ' negative' : '')}>
              {change >= 0 ? '+' : ''}
              {money(change)}
            </strong>
          </div>
          {(collective || reversingCollective) &&
            preview.lines.slice(1).map((line, index) => <p key={line + index}>{line}</p>)}
          <section className="movement-balances" aria-labelledby="movement-balance-heading">
            <h3 id="movement-balance-heading">{balanceTitle}</h3>
            <dl>
              <div>
                <dt>Saldo atual</dt>
                <dd>
                  <Amount value={mainBalance.before} />
                </dd>
              </div>
              <div>
                <dt>
                  {reversingEntry
                    ? 'Saldo após o estorno'
                    : collective
                      ? 'Saldo após o crédito'
                      : 'Saldo após o lançamento'}
                </dt>
                <dd>
                  <Amount value={mainBalance.after} />
                </dd>
              </div>
            </dl>
          </section>
          <dl className="movement-review-details">
            {reversingEntry && reversedEntry && (
              <div>
                <dt>{reversingCollective ? 'Crédito original' : 'Lançamento original'}</dt>
                <dd>
                  {reversedEntry.description} · {day(reversedEntry.date)}
                </dd>
              </div>
            )}
            <div>
              <dt>{reversingEntry ? 'Motivo' : 'Descrição'}</dt>
              <dd>{movement.description}</dd>
            </div>
            <div>
              <dt>Data efetiva</dt>
              <dd>{day(movement.date)}</dd>
            </div>
          </dl>
        </>
      ) : (
        preview.lines.map((line, index) => <p key={line + index}>{line}</p>)
      )}
      {preview.warning && (
        <p role="alert" className="warning">
          {preview.warning}
        </p>
      )}
      {reviewed ? (
        <details className="movement-effects">
          <summary>
            {individual ? 'Impacto no caixa e nos demais saldos' : 'Impacto nos demais saldos'}
          </summary>
          {financialEffects}
        </details>
      ) : (
        financialEffects
      )}
    </div>
  );
}

export function Ledger({
  entries,
  total,
  onReverse,
  canReverse,
  ledgerContext,
}: {
  entries: Entry[];
  total?: number;
  onReverse?: (entry: Entry) => void;
  ledgerContext?: LedgerContext;
  canReverse?: (entry: Entry) => boolean;
}) {
  const [kind, setKind] = useState('');
  const [dates, setDates] = useState(defaultConsultationPeriod);
  const { from, to } = dates;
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
    <section className="stack record-list ledger">
      <div className="section-heading record-toolbar">
        <h2>Extrato</h2>
        {total !== undefined && (
          <span className="ledger-balance">
            Saldo atual <Amount value={total} />
          </span>
        )}
      </div>
      <PeriodFilters dates={dates} onChange={setDates}>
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
      </PeriodFilters>
      {rows.length ? (
        <ul className="rows ledger-entries">
          {rows.map((entry) => {
            const context = ledgerContext?.(entry);
            return (
              <li key={entry.id} className="row">
                <div className={context ? 'ledger-entry-main' : undefined}>
                  <strong>{entry.description}</strong>
                  <p className="muted">
                    {context?.context.length ? (
                      <>
                        <b>{context.context.join(' · ')}</b> ·{' '}
                      </>
                    ) : null}
                    {entry.kind} · {day(entry.date)}
                  </p>
                  {context ? (
                    <LedgerReferences entry={entry} context={context} />
                  ) : (
                    <details>
                      <summary>Registro e referências</summary>
                      <p>
                        {entry.id} · {time(entry.recorded)}
                      </p>
                      {entry.gameIds?.length && (
                        <ul>
                          {entry.gameIds.map((id) => (
                            <li key={id}>
                              <a href={'#/jogos/' + id}>{id}</a>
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
                  )}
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
            );
          })}
        </ul>
      ) : (
        <Empty>Nenhum lançamento encontrado.</Empty>
      )}
    </section>
  );
}

function LedgerReferences({
  entry,
  context,
}: {
  entry: Entry;
  context: ReturnType<LedgerContext>;
}) {
  const [open, setOpen] = useState(false);
  const [showBeneficiaries, setShowBeneficiaries] = useState(false);
  const { origin, beneficiaries, names, relatedGames, personId } = context;
  const references = [
    ['Lançamento', entry.id],
    ['Operação', entry.operationId],
    [origin ? 'Lançamento original' : 'Lançamento vinculado', entry.originalId],
    ['Participante', personId],
    ['Crédito coletivo', entry.collectiveId],
    ['Jogos', relatedGames.map(({ id }) => id).join(', ')],
  ];
  return (
    <details
      onToggle={(event) => {
        if (event.target !== event.currentTarget) return;
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setShowBeneficiaries(false);
      }}
    >
      <summary>Registro e referências</summary>
      {open && (
        <>
          <p>Registrado em {time(entry.recorded)}</p>
          {origin && (
            <p>
              Lançamento original · {origin.description} · {day(origin.date)} ·{' '}
              {money(origin.value)}
            </p>
          )}
          {relatedGames.some(({ name }) => name) && (
            <ul>
              {relatedGames
                .filter(({ name }) => name)
                .map(({ id, name }) => (
                  <li key={id}>
                    <a
                      href={'#/jogos/' + id}
                      aria-label={
                        relatedGames.length === 1 ? `Abrir jogo vinculado: ${name}` : undefined
                      }
                    >
                      {relatedGames.length === 1 ? 'Abrir jogo vinculado' : name}
                    </a>
                  </li>
                ))}
            </ul>
          )}
          {beneficiaries?.size ? (
            <details onToggle={(event) => setShowBeneficiaries(event.currentTarget.open)}>
              <summary>Beneficiários originais</summary>
              {showBeneficiaries && (
                <ul>
                  {[...beneficiaries].map((id) => (
                    <li key={id}>{names.get(id) ?? 'Cadastro indisponível'}</li>
                  ))}
                </ul>
              )}
            </details>
          ) : null}
          {context.missing && <p>Uma ou mais referências estão indisponíveis.</p>}
          <details>
            <summary>Identificadores técnicos</summary>
            <dl>
              {references
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </details>
        </>
      )}
    </details>
  );
}
