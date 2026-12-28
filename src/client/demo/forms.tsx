import { MoneyField } from './MoneyField';
import { PeriodFilters } from '../PeriodFilters';
import { defaultConsultationPeriod } from '../consultation-period';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  bankKinds,
  individualKinds,
  type WorkspaceSource,
  type Entry,
  type Game,
  type Operation,
  type Person,
  type Preview,
  type Snapshot,
} from '../../contracts/bolao';
import { Amount, Empty, Effects, EffectiveDate, Field, Modal, Select } from './components';
import {
  balances,
  byName,
  day,
  parseMoneyInput,
  peopleWithBalance,
  personBalance,
  today,
} from './format';

type FormAction =
  | { type: 'createPerson' | 'createGame' | 'bank' | 'collective' | 'reset' }
  | { type: 'editPerson' | 'individual' | 'setActive'; person: Person }
  | { type: 'editGame' | 'finishGame' | 'cancelGame'; game: Game }
  | { type: 'reverse' | 'reverseCollective'; entry: Entry; limit: number }
  | { type: 'settleGames' }
  | { type: 'correctGameCost'; game: Game }
  | { type: 'reverseSettlement'; entry: Entry }
  | { type: 'pix'; pix: string; demo?: boolean };

export type Action = FormAction | { type: 'chooseIndividual' };

const settlementLabel = 'Baixa financeira de jogos';
const confirmationTitles: Partial<Record<Action['type'], string>> = {
  createPerson: 'Confirmar cadastro',
  editPerson: 'Confirmar alterações',
  individual: 'Confirmar lançamento',
  chooseIndividual: 'Confirmar lançamento',
  bank: 'Confirmar lançamento',
  collective: 'Confirmar crédito coletivo',
  createGame: 'Confirmar cadastro do jogo',
  editGame: 'Confirmar alterações do jogo',
  finishGame: 'Confirmar finalização',
  cancelGame: 'Confirmar cancelamento do jogo',
  correctGameCost: 'Confirmar correção de custo',
  reverseSettlement: 'Confirmar estorno da baixa',
  reverse: 'Confirmar estorno',
  reverseCollective: 'Confirmar estorno coletivo',
  pix: 'Confirmar alteração do PIX',
};

const value = (data: FormData, field: string) => String(data.get(field) ?? '');
function cents(data: FormData, field = 'amount') {
  const amount = parseMoneyInput(value(data, field));
  if (amount === undefined)
    throw new Error('Informe o valor em reais com até duas casas decimais.');
  return amount;
}

function definition(
  action: FormAction,
  state: Snapshot,
  bankKind: string,
  setBankKind: (kind: string) => void,
): {
  title: string;
  fields?: ReactNode;
  operation?: (data: FormData) => Operation;
} {
  const paymentDetails = (
    <>
      <Field label="Descrição" name="description" />
      <EffectiveDate />
    </>
  );
  const payment = (
    <>
      <MoneyField label="Valor" />
      {paymentDetails}
    </>
  );
  const moneyFields = (data: FormData) => ({
    amount: cents(data),
    description: value(data, 'description'),
    date: value(data, 'date'),
  });
  switch (action.type) {
    case 'createPerson':
    case 'editPerson': {
      const person = action.type === 'editPerson' && 'person' in action ? action.person : undefined;
      return {
        title: person ? 'Editar participante' : 'Novo participante',
        fields: (
          <>
            <Field label="Nome" name="name" value={person?.name} />
            <Field
              label="Telefone (opcional)"
              name="phone"
              type="tel"
              value={person?.phone}
              required={false}
            />
            <Field
              label="E-mail (opcional)"
              name="email"
              type="email"
              value={person?.email}
              required={false}
            />
          </>
        ),
        operation: (data) => {
          const contact = {
            name: value(data, 'name'),
            phone: value(data, 'phone'),
            email: value(data, 'email'),
          };
          return person
            ? { type: 'editPerson', id: person.id, ...contact }
            : { type: 'createPerson', ...contact };
        },
      };
    }
    case 'setActive':
      return {
        title: action.person.active ? 'Inativar participante' : 'Reativar participante',
        fields: (
          <div className="movement-summary">
            <div>
              <strong>{action.person.name}</strong>
              <p className="muted">{action.person.active ? 'Ativo' : 'Inativo'} · Saldo atual</p>
            </div>
            <Amount value={personBalance(state, action.person.id)} />
          </div>
        ),
        operation: () => ({
          type: 'setActive',
          id: action.person.id,
          active: !action.person.active,
        }),
      };
    case 'individual':
      return {
        title: 'Lançamento individual',
        fields: (
          <>
            <MoneyField label="Valor" />
            <Select label="Tipo" name="kind" values={individualKinds} />
            {paymentDetails}
          </>
        ),
        operation: (data) => ({
          type: 'individual',
          id: action.person.id,
          kind: value(data, 'kind') as (typeof individualKinds)[number],
          ...moneyFields(data),
        }),
      };
    case 'bank':
    case 'settleGames': {
      const settling = action.type === 'settleGames' || bankKind === settlementLabel;
      return {
        title: action.type === 'bank' ? 'Lançamento bancário' : settlementLabel,
        fields: (
          <>
            {action.type === 'bank' && (
              <label>
                Tipo
                <select value={bankKind} onChange={(event) => setBankKind(event.target.value)}>
                  {[...bankKinds, settlementLabel].map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
            )}
            {settling ? (
              <>
                <SettlementPicker games={state.games} />
                <Field label="Descrição" name="description" />
                <Field label="Data efetiva do pagamento" name="date" type="date" value={today()} />
              </>
            ) : (
              payment
            )}
          </>
        ),
        operation: (data) =>
          settling
            ? {
                type: 'settleGames',
                ids: data.getAll('gameIds').map(String),
                date: value(data, 'date'),
                description: value(data, 'description'),
              }
            : { type: 'bank', kind: bankKind as (typeof bankKinds)[number], ...moneyFields(data) },
      };
    }
    case 'correctGameCost':
      return {
        title: 'Corrigir custo real',
        fields: (
          <>
            <div className="movement-summary">
              <div>
                <strong>{action.game.description}</strong>
                <p className="muted">Custo vigente</p>
              </div>
              <Amount value={action.game.obligation!.current} />
            </div>
            <MoneyField label="Novo custo real" />
            <Field label="Motivo" name="description" />
            <EffectiveDate />
          </>
        ),
        operation: (data) => ({
          type: 'correctGameCost',
          id: action.game.id,
          ...moneyFields(data),
        }),
      };
    case 'reverseSettlement':
      return {
        title: 'Estornar baixa financeira',
        fields: (
          <>
            <div className="movement-summary">
              <div>
                <strong>{action.entry.description}</strong>
                <p className="muted">Baixa de {day(action.entry.date)}</p>
              </div>
              <Amount value={-action.entry.value} />
            </div>
            <Field label="Motivo" name="description" />
            <EffectiveDate originalDate={action.entry.date} />
          </>
        ),
        operation: (data) => ({
          type: 'reverseSettlement',
          id: action.entry.id,
          date: value(data, 'date'),
          description: value(data, 'description'),
        }),
      };
    case 'collective':
      return {
        title: 'Novo crédito coletivo',
        fields: (
          <>
            <MoneyField label="Valor por participante" />
            {paymentDetails}
          </>
        ),
        operation: (data) => ({ type: 'collective', ...moneyFields(data) }),
      };
    case 'reverse':
    case 'reverseCollective':
      return {
        title: action.type === 'reverse' ? 'Estornar lançamento' : 'Estornar crédito coletivo',
        fields: (
          <>
            <div className="movement-summary">
              <div>
                <strong>{action.entry.description}</strong>
                <p className="muted">
                  {action.type === 'reverse' ? 'Disponível para estorno' : 'Estorno integral'}
                </p>
              </div>
              <Amount value={action.limit} />
            </div>
            {action.type === 'reverse' && <MoneyField label="Valor" initialCents={action.limit} />}
            <Field label="Motivo" name="description" />
            <EffectiveDate originalDate={action.entry.date} />
          </>
        ),
        operation: (data) => {
          const common = {
            id: action.entry.id,
            description: value(data, 'description'),
            date: value(data, 'date'),
          };
          return action.type === 'reverse'
            ? { type: 'reverse', amount: cents(data), ...common }
            : { type: 'reverseCollective', ...common };
        },
      };
    case 'createGame':
    case 'editGame': {
      const game = action.type === 'editGame' && 'game' in action ? action.game : undefined;
      return {
        title: game ? 'Editar jogo' : 'Novo jogo',
        fields: (
          <>
            {game && (
              <div className="movement-summary">
                <div>
                  <strong>{game.description}</strong>
                  <p className="muted">Sorteio em {day(game.draw)}</p>
                </div>
              </div>
            )}
            <Field label="Descrição" name="description" value={game?.description} />
            <Field label="Data do sorteio" name="draw" type="date" value={game?.draw ?? today()} />
            <MoneyField
              label="Valor previsto do jogo"
              name="forecast"
              required={false}
              initialCents={game?.forecast}
            />
            <MoneyField label="Prêmio estimado" name="prize" initialCents={game?.prize} />
            {!game && <MoneyField label="Contribuição individual" />}
          </>
        ),
        operation: (data) => {
          const common = {
            description: value(data, 'description'),
            draw: value(data, 'draw'),
            prize: cents(data, 'prize'),
          };
          const forecast = value(data, 'forecast') ? cents(data, 'forecast') : 0;
          if (!game) return { type: 'createGame', amount: cents(data), ...common, forecast };
          return {
            type: 'editGame',
            id: game.id,
            ...common,
            ...(data.has('forecast') && forecast !== game.forecast ? { forecast } : {}),
          };
        },
      };
    }
    case 'finishGame':
      return {
        title: 'Finalizar jogo',
        fields: (
          <>
            <div className="movement-summary">
              <div>
                <strong>{action.game.description}</strong>
                <p className="muted">Sorteio em {day(action.game.draw)}</p>
              </div>
            </div>
            <MoneyField label="Custo real" />
            <EffectiveDate />
          </>
        ),
        operation: (data) => ({
          type: 'finishGame',
          id: action.game.id,
          amount: cents(data),
          date: value(data, 'date'),
        }),
      };
    case 'cancelGame':
      return {
        title: 'Cancelar jogo',
        fields: (
          <>
            <div className="movement-summary">
              <div>
                <strong>{action.game.description}</strong>
                <p className="muted">Sorteio em {day(action.game.draw)}</p>
              </div>
            </div>
            <p>A contribuição será devolvida ao saldo dos participantes originais do jogo.</p>
          </>
        ),
        operation: () => ({ type: 'cancelGame', id: action.game.id }),
      };
    case 'pix':
      return {
        title: 'Alterar PIX',
        fields: (
          <Field
            label={action.demo ? 'Chave PIX fictícia' : 'Chave PIX'}
            name="pix"
            value={action.pix}
            required={false}
          />
        ),
        operation: (data) => ({ type: 'pix', pix: value(data, 'pix') }),
      };
    case 'reset':
      return {
        title: 'Reiniciar dados',
        fields: (
          <p className="warning">
            As alterações desta sessão de demonstração serão descartadas e os dados fictícios
            voltarão ao estado inicial.
          </p>
        ),
      };
  }
}

export function ActionDialog({
  action,
  state,
  source,
  onClose,
  onSuccess,
}: {
  action: Action;
  state: Snapshot;
  source: WorkspaceSource;
  onClose: () => void;
  onSuccess: (state: Snapshot, message: string) => void;
}) {
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const choosingIndividual = action.type === 'chooseIndividual';
  const [person, setPerson] = useState<Person>();
  const [picking, setPicking] = useState(choosingIndividual);
  const individualPerson = action.type === 'individual' ? action.person : person;
  const [bankKind, setBankKind] = useState<string>(bankKinds[0]);
  const bank = action.type === 'bank';
  const settling = action.type === 'settleGames' || (bank && bankKind === settlementLabel);
  const bankMovement = bank && !settling;
  const collective = action.type === 'collective';
  const confirmationTitle = settling
    ? 'Confirmar baixa financeira'
    : action.type === 'setActive'
      ? action.person.active
        ? 'Confirmar inativação'
        : 'Confirmar reativação'
      : confirmationTitles[action.type];
  const resetting = action.type === 'reset';
  const styledForm = resetting || Boolean(confirmationTitle);
  const newGame = action.type === 'createGame';
  const reviewingGame =
    action.type === 'editGame' ||
    action.type === 'finishGame' ||
    action.type === 'correctGameCost' ||
    action.type === 'cancelGame'
      ? action.game
      : undefined;
  const refundParticipants =
    action.type === 'cancelGame'
      ? action.game.members.map((id) => state.people.find((item) => item.id === id)?.name ?? id)
      : undefined;
  const settlementGameNames =
    action.type === 'reverseSettlement'
      ? action.entry.gameIds?.map(
          (id) => state.games.find((game) => game.id === id)?.description ?? id,
        )
      : undefined;
  const activeCount =
    collective || newGame ? state.people.filter((participant) => participant.active).length : 0;
  const form = choosingIndividual
    ? person && definition({ type: 'individual', person }, state, bankKind, setBankKind)
    : definition(action, state, bankKind, setBankKind);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || picking || pending) return;
    setError('');
    setPending(true);
    try {
      if (!form.operation && source.reset) {
        onSuccess(source.reset(), 'Dados de demonstração reiniciados.');
      } else if (preview) {
        onSuccess(await source.confirm(preview), 'Operação registrada.');
      } else if (form.operation) {
        setPreview(await source.preview(form.operation(new FormData(event.currentTarget))));
      }
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : 'Não foi possível realizar a operação.',
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <Modal
      showClose={Boolean(preview) && !picking}
      className={styledForm ? 'movement-dialog' : undefined}
      title={
        picking
          ? 'Selecionar participante'
          : (preview && confirmationTitle) || form?.title || 'Lançamento individual'
      }
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      {picking && (
        <ParticipantPicker
          state={state}
          onSelect={(selected) => {
            setPerson(selected);
            setPicking(false);
          }}
          onBack={person ? () => setPicking(false) : onClose}
          backLabel={person ? 'Voltar à movimentação' : 'Desistir'}
        />
      )}
      {form && (
        <form className="dialog-form" hidden={picking} onSubmit={submit}>
          <div className="dialog-fields stack">
            {individualPerson && !preview && (
              <div className="movement-summary">
                <div>
                  <strong>{individualPerson.name}</strong>
                  <p className="muted">Saldo atual</p>
                </div>
                <Amount value={personBalance(state, individualPerson.id)} />
              </div>
            )}
            {!preview && bankMovement && (
              <div className="movement-summary">
                <strong>Saldo bancário atual</strong>
                <Amount value={balances(state).bank} />
              </div>
            )}
            {!preview && (collective || newGame) && (
              <div className="movement-summary">
                <strong>Participantes ativos</strong>
                <strong className="amount">{activeCount}</strong>
              </div>
            )}
            <div className="stack" hidden={Boolean(preview)}>
              {form.fields}
            </div>
            {preview && (
              <Effects
                preview={preview}
                game={reviewingGame}
                previousPix={action.type === 'pix' ? action.pix : undefined}
                reviewedPerson={
                  action.type === 'editPerson' || action.type === 'setActive'
                    ? action.person
                    : undefined
                }
                refundParticipants={refundParticipants}
                settlementGameNames={settlementGameNames}
                reversedEntry={
                  action.type === 'reverse' || action.type === 'reverseCollective'
                    ? action.entry
                    : undefined
                }
              />
            )}
            {choosingIndividual && (
              <button
                type="button"
                className="quiet change-participant"
                disabled={pending}
                onClick={() => {
                  setError('');
                  setPreview(undefined);
                  setPicking(true);
                }}
              >
                Alterar participante
              </button>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </div>
          <div className="actions dialog-actions">
            <button
              className="quiet"
              type="button"
              disabled={pending}
              onClick={
                preview
                  ? () => {
                      setPreview(undefined);
                      setError('');
                    }
                  : onClose
              }
            >
              {preview ? 'Voltar' : 'Desistir'}
            </button>
            <button
              key={preview ? 'confirm' : 'preview'}
              className={resetting ? 'danger-action' : undefined}
              type="submit"
              disabled={pending}
              autoFocus={Boolean(preview)}
            >
              {preview || !form.operation ? 'Confirmar' : 'Ver prévia'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const searchableName = (name: string) =>
  name.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

function ParticipantPicker({
  state,
  onSelect,
  onBack,
  backLabel,
}: {
  state: Snapshot;
  onSelect: (person: Person) => void;
  onBack: () => void;
  backLabel: string;
}) {
  const [query, setQuery] = useState('');
  const search = searchableName(query);
  const people = peopleWithBalance(state)
    .filter((person) => person.active && searchableName(person.name).includes(search))
    .sort((a, b) => byName(a.name, b.name));

  return (
    <div className="dialog-form">
      <div className="dialog-fields stack">
        <label>
          Buscar participante ativo
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
        </label>
        {people.length ? (
          <ul className="rows" aria-label="Participantes ativos">
            {people.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  className="quiet participant-option"
                  onClick={() => onSelect(person)}
                >
                  <span>{person.name}</span>
                  <Amount value={person.balance} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nenhum participante ativo encontrado.</Empty>
        )}
      </div>
      <div className="actions dialog-actions">
        <button type="button" className="quiet" onClick={onBack}>
          {backLabel}
        </button>
      </div>
    </div>
  );
}

function SettlementPicker({ games }: { games: Game[] }) {
  const [dates, setDates] = useState(defaultConsultationPeriod);
  const { from, to } = dates;
  const [selected, setSelected] = useState<string[]>([]);
  const pending = games.filter((game) => game.status === 'Finalizado' && game.obligation);
  const visible = pending.filter(
    (game) => (!from || game.closed! >= from) && (!to || game.closed! <= to),
  );
  const chosen = pending.filter((game) => selected.includes(game.id));
  const total = chosen.reduce((value, game) => value + BigInt(game.obligation!.current), 0n);
  return (
    <div className="stack">
      <div className="movement-summary" aria-live="polite">
        <div>
          <strong>Total selecionado</strong>
          <p className="muted">{chosen.length === 1 ? '1 jogo' : `${chosen.length} jogos`}</p>
        </div>
        <Amount value={Number(total)} />
      </div>
      <fieldset className="settlement-filter">
        <legend>Período de finalização</legend>
        <PeriodFilters dates={dates} onChange={setDates} />
      </fieldset>
      {visible.length ? (
        <>
          <button
            type="button"
            className="quiet change-participant"
            onClick={() => setSelected([...new Set([...selected, ...visible.map(({ id }) => id)])])}
          >
            Selecionar todos do período
          </button>
          <ul className="settlement-list" aria-label="Jogos com fatura em aberto">
            {visible.map((game) => (
              <li key={game.id}>
                <label className="settlement-option">
                  <input
                    type="checkbox"
                    checked={selected.includes(game.id)}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? [...selected, game.id]
                          : selected.filter((id) => id !== game.id),
                      )
                    }
                  />
                  <span>
                    {game.description}
                    <span className="settlement-date">Finalizado em {day(game.closed!)}</span>
                  </span>
                  <Amount value={game.obligation!.current} />
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>Nenhum jogo pendente no período.</Empty>
      )}
      {chosen.map(({ id }) => (
        <input key={id} type="hidden" name="gameIds" value={id} />
      ))}
      {chosen.length > 0 && (
        <button type="button" className="quiet" onClick={() => setSelected([])}>
          Limpar seleção
        </button>
      )}
    </div>
  );
}
