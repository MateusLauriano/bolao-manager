import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { isIPv4 } from 'node:net';
import { resolve } from 'node:path';
import { defaultConsultationPeriod } from '../src/client/consultation-period.js';
import { buildServer } from '../src/server/app.js';
import { provisionTestPool } from '../test/fixtures.js';
import { seedParticipantArea } from '../test/participant-area.js';
import { simulatedMailer } from '../test/participant-mail.js';
import { isolatedPostgres } from '../test/postgres.js';

const url = new URL(process.env.PARTICIPANT_PREVIEW_ORIGIN ?? 'http://127.0.0.1:5173');
const host = url.hostname;
const [first, second] = host.split('.').map(Number);
const privateHost =
  isIPv4(host) &&
  (first === 127 ||
    first === 10 ||
    (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31));
if (
  process.env.NODE_ENV === 'production' ||
  url.protocol !== 'http:' ||
  !privateHost ||
  url.href !== url.origin + '/'
) {
  throw new Error('Use uma origem HTTP em IPv4 local e um ambiente de teste.');
}

const database = await isolatedPostgres();
try {
  const poolId = await provisionTestPool(database.db, 'previa-participante');
  const fixture = await seedParticipantArea(database.db, poolId, defaultConsultationPeriod().to);
  const simulated = simulatedMailer();
  const server = buildServer({
    db: database.db,
    origin: url.origin,
    secure: false,
    participantAuth: {
      poolId,
      secret: randomBytes(32),
      mailer: {
        async send(message) {
          await simulated.mailer.send(message);
          console.log(`Código fictício para ${message.to} → ${simulated.code(message.to)}`);
        },
      },
    },
  });
  try {
    await server.listen({ host: '127.0.0.1', port: 0 });
    const address = server.server.address();
    if (!address || typeof address === 'string') throw new Error('Backend local indisponível.');
    const vite = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js')], {
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_HOST: host,
        VITE_PORT: url.port || '80',
        VITE_DEMO: '0',
        PORT: String(address.port),
      },
    });
    for (const signal of ['SIGINT', 'SIGTERM'] as const)
      process.once(signal, () => {
        vite.kill(signal);
      });
    console.log(`Prévia fictícia em ${url.origin}`);
    console.log([fixture.person.email, fixture.other.email, fixture.empty.email].join(' | '));
    const [exit] = await once(vite, 'exit');
    process.exitCode = exit ?? 0;
  } finally {
    await server.close();
  }
} finally {
  await database.close();
}
