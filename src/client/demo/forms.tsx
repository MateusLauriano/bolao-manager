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
import { byName, money, peopleWithBalance, today } from './format';

type FormAction =
  | { type: 'createPerson' | 'createGame' | 'bank' | 'collective' | 'reset' }
  | { type: 'editPerson' | 'individual' | 'setActive'; person: Person }
  | { type: 'editGame' | 'finishGame' | 'cancelGame'; game: Game }
  | { type: 'reverse' | 'reverseCollective'; entry: Entry; limit: number }
  | { type: 'pix'; pix: string; demo?: boolean };

export type Action = FormAction | { type: 'chooseIndividual' };

const value = (data: FormData, field: string) => String(data.get(field) ?? '');
function cents(data: FormData, field = 'amount') {
  const input = value(data, field).trim();
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(input))
    throw new Error('Informe o valor em reais com até duas casas decimais.');
  const [whole, decimal = ''] = input.split(/[,.]/);
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}

function definition(action: FormAction): {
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
      return {
        title: 'Lançamento bancário',
        fields: (
          <>
            <Select label="Tipo" name="kind" values={bankKinds} />
            {payment}
          </>
        ),
        operation: (data) => ({
          type: 'bank',
          kind: value(data, 'kind') as (typeof bankKinds)[number],
          ...moneyFields(data),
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
  const form = choosingIndividual
    ? person && definition({ type: 'individual', person })
    : definition(action);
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
