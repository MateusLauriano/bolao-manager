import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { gamesQuery, statementQuery } from '../contracts/participant-area.js';
import {
  readParticipantGames,
  readParticipantHome,
  readParticipantStatement,
} from '../infrastructure/persistence/participant-area.js';
import type { Database, Transaction } from '../infrastructure/persistence/postgres.js';
import {
  participantContext,
  readParticipantSession,
} from '../infrastructure/security/participant-access.js';
import { readToken } from './auth.js';

export function registerParticipantArea(
  server: FastifyInstance,
  db: Database,
  poolId: string,
  cookieName: string,
) {
  type Scope = NonNullable<Awaited<ReturnType<typeof readParticipantSession>>>;
  const emptyQuery = z.strictObject({});
  function get<Q extends z.ZodType>(
    path: string,
    schema: Q,
    read: (tx: Transaction, scope: Scope, query: z.output<Q>) => Promise<object> | object,
  ) {
    server.get('/api/participant/' + path, async (request: FastifyRequest, reply) => {
      const token = readToken(request, cookieName);
      const context = request.headers['x-participant-context'];
      const unauthenticated = { code: 'unauthenticated' };
      if (!token || (context !== undefined && context !== participantContext(token))) {
        return reply.code(401).send(unauthenticated);
      }
      const result = await db.transaction(
        async (tx) => {
          const scope = await readParticipantSession(tx, poolId, token);
          if (!scope) return;
          const parsed = schema.safeParse(request.query);
          if (!parsed.success) return { invalid: true as const };
          return { data: await read(tx, scope, parsed.data) };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      );
      if (!result) return reply.code(401).send(unauthenticated);
      if ('invalid' in result) return reply.code(400).send({ code: 'validation' });
      return result.data;
    });
  }

  get('home', emptyQuery, (tx, scope) => readParticipantHome(tx, scope, new Date()));
  get('statement', statementQuery, readParticipantStatement);
  get('games', gamesQuery, (tx, scope, query) =>
    readParticipantGames(tx, scope, query, new Date()),
  );
  get('profile', emptyQuery, (_tx, { name, email }) => ({ name, email: email?.trim() ?? '' }));
}
