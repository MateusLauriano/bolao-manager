import type { Entry, Game, Person, Snapshot } from '../../contracts/bolao';

const date = '2026-11-16';
const recorded = `${date}T15:00:00Z`;

export function fixtures(): Snapshot {
  const people: Person[] = [
    'Ana Ribeiro',
    'Bruno Lima',
    'Camila Nunes',
    'Diego Reis',
    'Elisa Moura',
    'Fábio Luz',
  ].map((name, index) => ({
    id: `P${index + 1}`,
    name,
    email: '',
    phone: '',
    created: date,
    active: index < 5,
  }));
  const games: Game[] = [
    {
      id: 'J1',
      description: 'Mega-Sena • Concurso 3092',
      draw: '2026-12-01',
      prize: 3_400_000_000,
      contribution: 450,
      members: ['P1', 'P2', 'P3'],
      created: date,
      status: 'Em andamento',
    },
    {
      id: 'J2',
      description: 'Quina • Concurso 6901',
      draw: '2026-11-14',
      prize: 240_000_000,
      contribution: 600,
      members: ['P1', 'P2', 'P3', 'P4'],
      created: '2026-11-12',
      closed: '2026-11-14',
      status: 'Finalizado',
      obligation: {
        original: 2500,
        current: 2500,
        date: '2026-11-14',
        events: [
          {
            id: 'F1',
            kind: 'Custo de jogo',
            date: '2026-11-14',
            description: 'Custo original',
            change: 2500,
          },
        ],
      },
    },
    {
      id: 'J3',
      description: 'Lotofácil • Concurso 3540',
      draw: '2026-11-11',
      prize: 180_000_000,
      contribution: 500,
      members: ['P1', 'P2', 'P3'],
      created: '2026-11-09',
      closed: '2026-11-10',
      status: 'Cancelado',
    },
  ];
  const opening: Entry[] = [
    {
      id: 'L1',
      kind: 'Saldo inicial',
      description: 'Abertura fictícia do caixa',
      value: 42_000,
      date: '2026-11-08',
      recorded,
    },
    ...[12_900, 0, 4_500, 6_600].flatMap((value, index) =>
      value
        ? [
            {
              id: `L${index + 2}`,
              personId: people[index].id,
              kind: 'Saldo inicial',
              description: 'Abertura fictícia',
              value,
              date: '2026-11-08',
              recorded,
            },
          ]
        : [],
    ),
  ];
  const charges: Entry[] = games.flatMap((game) =>
    game.members.flatMap((personId) => [
      {
        id: `${game.id}-${personId}`,
        personId,
        gameId: game.id,
        kind: 'Cobrança de jogo',
        description: game.description,
        value: -game.contribution,
        date: game.created,
        recorded,
      },
      ...(game.status === 'Cancelado'
        ? [
            {
              id: `${game.id}-${personId}-cancelado`,
              personId,
              gameId: game.id,
              originalId: `${game.id}-${personId}`,
              kind: 'Cancelamento de jogo',
              description: game.description,
              value: game.contribution,
              date: game.closed!,
              recorded,
            },
          ]
        : []),
    ]),
  );
  return {
    revision: 0,
    people,
    games,
    pix: 'bolao@example.com',
    entries: [...opening, ...charges],
    history: [
      {
        id: 'H0',
        kind: 'fixture',
        actor: 'Demonstração',
        recorded,
        description: 'Cenário demonstrativo carregado',
        references: [],
        bankChange: 42_000,
        invoicesChange: 2500,
        contributionChange: 20_250,
      },
    ],
  };
}
