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
import { Amount, Empty, Effects, EffectiveDate, Field, Modal, Period, Select } from './components';
import { byName, day, money, peopleWithBalance, today } from './format';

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

const value = (data: FormData, field: string) => String(data.get(field) ?? '');
function cents(data: FormData, field = 'amount') {
  const input = value(data, field).trim();
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(input))
    throw new Error('Informe o valor em reais com até duas casas decimais.');
  const [whole, decimal = ''] = input.split(/[,.]/);
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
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
  const payment = (
    <>
      <Field label="Valor (R$)" name="amount" />
      <Field label="Descrição" name="description" />
      <EffectiveDate />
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
        operation: () => ({
          type: 'setActive',
          id: action.person.id,
          active: !action.person.active,
        }),
      };
    case 'individual':
      return {
        title: `Movimentação · ${action.person.name}`,
        fields: (
          <>
            <Select label="Tipo" name="kind" values={individualKinds} />
            {payment}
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
            <p>
              {action.game.description} · Custo vigente {money(action.game.obligation!.current)}
            </p>
            <Field label="Novo custo real (R$)" name="amount" />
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
            <p>
              {action.entry.description} · {money(-action.entry.value)}
            </p>
            <Field label="Motivo" name="description" />
            <EffectiveDate />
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
            <Field label="Valor por participante (R$)" name="amount" />
            <Field label="Descrição" name="description" />
            <EffectiveDate />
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
            <p>
              {action.entry.description} · limite {money(action.limit)}
            </p>
            {action.type === 'reverse' && (
              <Field
                label="Valor (R$)"
                name="amount"
                value={(action.limit / 100).toFixed(2).replace('.', ',')}
              />
            )}
            <Field label="Motivo" name="description" />
            <EffectiveDate />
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
            <Field label="Descrição" name="description" value={game?.description} />
            <Field label="Data do sorteio" name="draw" type="date" value={game?.draw ?? today()} />
            <Field
              label="Prêmio estimado (R$)"
              name="prize"
              value={game && (game.prize / 100).toFixed(2).replace('.', ',')}
            />
            {!game && <Field label="Contribuição individual (R$)" name="amount" />}
          </>
        ),
        operation: (data) => {
          const common = {
            description: value(data, 'description'),
            draw: value(data, 'draw'),
            prize: cents(data, 'prize'),
          };
          return game
            ? { type: 'editGame', id: game.id, ...common }
            : { type: 'createGame', amount: cents(data), ...common };
        },
      };
    }
    case 'finishGame':
      return {
        title: 'Finalizar jogo',
        fields: (
          <>
            <p>{action.game.description}</p>
            <Field label="Custo real (R$)" name="amount" />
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
        fields: <p>{action.game.description}</p>,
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
        fields: <p>Restaurar o cenário inicial e descartar as alterações desta sessão?</p>,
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
  const [bankKind, setBankKind] = useState<string>(bankKinds[0]);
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
      title={picking ? 'Selecionar participante' : (form?.title ?? 'Lançamento individual')}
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
            <div className="stack" hidden={Boolean(preview)}>
              {form.fields}
            </div>
            {preview && <Effects preview={preview} />}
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
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const pending = games.filter((game) => game.status === 'Finalizado' && game.obligation);
  const visible = pending.filter(
    (game) => (!from || game.closed! >= from) && (!to || game.closed! <= to),
  );
  const chosen = pending.filter((game) => selected.includes(game.id));
  const total = chosen.reduce((value, game) => value + BigInt(game.obligation!.current), 0n);
  return (
    <div className="stack">
      <div className="filters">
        <Period from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>
      {visible.length ? (
        <>
          <button
            type="button"
            className="quiet"
            onClick={() => setSelected([...new Set([...selected, ...visible.map(({ id }) => id)])])}
          >
            Selecionar todos do período
          </button>
          <ul className="rows">
            {visible.map((game) => (
              <li key={game.id} className="row">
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
                    {game.description} · {day(game.closed!)} · {money(game.obligation!.current)}
                  </span>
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
      <p aria-live="polite">
        {chosen.length} jogo(s) selecionado(s) · {money(Number(total))}
      </p>
      {chosen.length > 0 && (
        <button type="button" className="quiet" onClick={() => setSelected([])}>
          Limpar seleção
        </button>
      )}
    </div>
  );
}
