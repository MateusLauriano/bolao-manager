import type { Entry, Snapshot } from '../../contracts/bolao';

const searchable = (value: string) =>
  ' ' +
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim() +
  ' ';

export function indexLedger({ entries, people, games }: Snapshot) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const names = new Map(people.map(({ id, name }) => [id, name]));
  const gameNames = new Map(games.map(({ id, description }) => [id, description]));
  const collectives = new Map<string, Set<string>>();
  const reversedIds = new Set<string>();
  const reversedAmounts = new Map<string, number>();
  for (const { collectiveId, kind, personId, originalId, value } of entries) {
    if (originalId) {
      reversedIds.add(originalId);
      if (kind === 'Estorno') {
        reversedAmounts.set(originalId, (reversedAmounts.get(originalId) ?? 0) + Math.abs(value));
      }
    }
    if (!collectiveId || !personId || kind !== 'Crédito coletivo') continue;
    const beneficiaries = collectives.get(collectiveId) ?? new Set<string>();
    beneficiaries.add(personId);
    collectives.set(collectiveId, beneficiaries);
  }

  function resolve(entry: Entry) {
    const linked = entry.originalId ? byId.get(entry.originalId) : undefined;
    const reversal = entry.kind.startsWith('Estorno');
    const origin = reversal ? linked : undefined;
    const source = origin ?? entry;
    const paired = source.originalId ? byId.get(source.originalId) : undefined;
    const personId = entry.personId ?? source.personId ?? paired?.personId;
    const name = personId ? names.get(personId) : undefined;
    const collectiveId = entry.collectiveId ?? origin?.collectiveId;
    const beneficiaries = collectiveId ? collectives.get(collectiveId) : undefined;
    const gameIds = [...new Set(entry.gameIds ?? origin?.gameIds ?? [])];
    const gameId = entry.gameId ?? origin?.gameId;
    if (gameId && !gameIds.includes(gameId)) gameIds.push(gameId);
    const relatedGames = gameIds.map((id) => ({ id, name: gameNames.get(id) }));
    const count = beneficiaries?.size ?? 0;
    const description = searchable(entry.description);
    const context = [
      origin?.kind,
      name,
      count ? `${count} ${count === 1 ? 'beneficiário' : 'beneficiários'}` : undefined,
      relatedGames.length === 1
        ? relatedGames[0].name
        : relatedGames.length > 1
          ? `${relatedGames.length} jogos`
          : undefined,
    ].filter((label): label is string =>
      Boolean(label && !description.includes(searchable(label))),
    );

    const missing = Boolean(
      ((entry.kind === 'Recebimento' || entry.kind === 'Devolução' || personId) && !name) ||
      (reversal && !origin) ||
      (entry.kind.includes('coletiv') && !count) ||
      ((entry.kind === 'Baixa financeira de jogos' ||
        entry.kind === 'Estorno de baixa financeira') &&
        !relatedGames.length) ||
      relatedGames.some((game) => !game.name),
    );

    return {
      context: [...new Set(context)],
      origin,
      beneficiaries,
      names,
      relatedGames,
      missing,
      personId,
    };
  }

  return {
    resolve,
    hasReversals: (id: string) => reversedIds.has(id),
    remaining: (entry: Entry) => Math.abs(entry.value) - (reversedAmounts.get(entry.id) ?? 0),
  };
}

export type LedgerContext = ReturnType<typeof indexLedger>['resolve'];
