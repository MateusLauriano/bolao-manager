import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server/app.js';
import { openPostgres } from '../src/infrastructure/persistence/postgres.js';
import { localDay } from '../src/domain/bolao.js';
import type { Operation, Preview, Snapshot } from '../src/contracts/bolao.js';

const pointer = '.bolao-validation';
const lock = '.bolao-validation.lock';
const login = 'admin-ficticio';
const role = 'bolao_validation';
const pgBin = process.env.BOLAO_PG_BIN ?? '/opt/homebrew/opt/postgresql@17/bin';
const baseEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('PG')),
);
const origin = parseOrigin(process.argv[3] ?? 'http://localhost:5174');
const mode = process.argv[2] ?? 'up';

function parseOrigin(input: string) {
  const url = new URL(input);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  const privateIp = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname);
  const assigned = Object.values(networkInterfaces())
    .flat()
    .some((info) => info?.address === url.hostname);
  if (
    url.origin !== input ||
    url.protocol !== 'http:' ||
    url.port !== '5174' ||
    (!local && !(privateIp && assigned))
  ) {
    throw new Error('Use http://localhost:5174 ou http://IP-PRIVADO-DO-MAC:5174.');
  }
  return url;
}

function run(
  bin: string,
  args: string[],
  options: { input?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const result = spawnSync(bin, args, {
    env: options.env ?? baseEnv,
    input: options.input,
    encoding: 'utf8',
    stdio: [options.input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
  if (result.error || result.status !== 0)
    throw new Error(`Falha ao executar ${bin}.`, { cause: result.error });
}

function pg(command: string, ...args: string[]) {
  run(join(pgBin, command), args);
}

function ownedCluster(dir: string) {
  if (!/^\/private\/tmp\/bolao-validacao\.[A-Za-z0-9]{6}$/.test(dir)) return false;
  try {
    const stat = lstatSync(dir);
    const marker = lstatSync(join(dir, 'validation-only'));
    const data = lstatSync(join(dir, 'data'));
    return (
      stat.isDirectory() &&
      stat.uid === process.getuid?.() &&
      (stat.mode & 0o077) === 0 &&
      marker.isFile() &&
      data.isDirectory() &&
      data.uid === stat.uid &&
      readFileSync(join(dir, 'validation-only'), 'utf8') === dir
    );
  } catch {
    return false;
  }
}

function start(dir: string) {
  pg(
    'pg_ctl',
    '-D',
    join(dir, 'data'),
    '-l',
    join(dir, 'postgres.log'),
    '-o',
    `-h '' -k ${dir}`,
    '-w',
    'start',
  );
}

function stop(dir: string) {
  pg('pg_ctl', '-D', join(dir, 'data'), '-m', 'fast', '-w', 'stop');
}

function appEnv(dir: string) {
  const url = new URL(`postgresql://${role}@localhost/bolao_validacao`);
  url.searchParams.set('host', dir);
  return {
    ...baseEnv,
    NODE_ENV: 'development',
    DATABASE_URL: url.toString(),
    MIGRATION_DATABASE_URL: url.toString(),
    APP_ORIGIN: origin.origin,
    VITE_DEMO: '0',
    VITE_HOST: origin.hostname === 'localhost' ? '127.0.0.1' : origin.hostname,
    VITE_PORT: '5174',
    HOST: '127.0.0.1',
    PORT: '43004',
    ADMIN_LOGIN: login,
    POOL_NAME: 'Bolão Fictício',
  };
}

async function seed(databaseUrl: string, password: string) {
  const { db, pool } = openPostgres(databaseUrl);
  const app = buildServer({ db, origin: origin.origin, secure: false });
  try {
    const session = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: origin.origin },
      payload: { login, password },
    });
    if (session.statusCode !== 204) throw new Error('Falha ao autenticar no banco de validação.');
    const cookie = String(session.headers['set-cookie']).split(';')[0];
    const date = localDay(new Date());
    const headers = { origin: origin.origin, cookie };
    async function execute(operation: Operation) {
      const preview = await app.inject({
        method: 'POST',
        url: '/api/bolao/preview',
        headers,
        payload: operation,
      });
      if (preview.statusCode !== 200) throw new Error(`Falha na prévia de ${operation.type}.`);
      const review = preview.json<Preview>();
      const confirm = await app.inject({
        method: 'POST',
        url: '/api/bolao/confirm',
        headers: { ...headers, 'idempotency-key': review.idempotencyKey },
        payload: { token: review.token, operation: review.operation },
      });
      if (confirm.statusCode !== 200) throw new Error(`Falha ao confirmar ${operation.type}.`);
      return confirm.json<{ id: string }>().id;
    }

    const participant = (name: string) => execute({ type: 'createPerson', name });
    const game = (description: string) =>
      execute({ type: 'createGame', description, draw: date, prize: 3_400_000_000, amount: 450 });
    const credit = await participant('Ágata Fictícia');
    await participant('Bruno Fictício');
    await execute({
      type: 'bank',
      kind: 'Entrada bancária',
      amount: 25000,
      date,
      description: 'Caixa para validação',
    });
    await execute({
      type: 'individual',
      id: credit,
      kind: 'Recebimento',
      amount: 5000,
      date,
      description: 'Recebimento fictício',
    });
    await game('Sorteio fictício A');
    await game('Sorteio fictício B');
    const completed = await game('Sorteio fictício finalizado');
    await execute({ type: 'finishGame', id: completed, amount: 2100, date });
    await execute({
      type: 'correctGameCost',
      id: completed,
      amount: 2300,
      date,
      description: 'Correção fictícia de custo',
    });
    const settled = await game('Sorteio fictício baixado');
    await execute({ type: 'finishGame', id: settled, amount: 1750, date });
    const payment = await execute({
      type: 'settleGames',
      ids: [settled],
      date,
      description: 'Pagamento fictício',
    });
    const snapshot = await app.inject({ url: '/api/bolao', headers });
    const bank = snapshot.json<Snapshot>().entries.find((entry) => entry.operationId === payment);
    if (!bank) throw new Error('Baixa fictícia ausente no extrato.');
    await execute({
      type: 'reverseSettlement',
      id: bank.id,
      date,
      description: 'Estorno fictício',
    });
    await execute({
      type: 'settleGames',
      ids: [settled],
      date,
      description: 'Novo pagamento fictício',
    });
    const cancelled = await game('Sorteio fictício cancelado');
    await execute({ type: 'cancelGame', id: cancelled });
    await participant('Camila Fictícia');
    const inactive = await participant('Davi Fictício');
    await execute({ type: 'setActive', id: inactive, active: false });
    await execute({ type: 'pix', pix: 'validacao@example.test' });
  } finally {
    await app.close();
    await pool.end();
  }
}

async function createCluster() {
  const dir = mkdtempSync('/private/tmp/bolao-validacao.');
  const password = randomBytes(18).toString('base64url');
  let running = false;
  try {
    pg(
      'initdb',
      '-D',
      join(dir, 'data'),
      '-U',
      role,
      '--encoding=UTF8',
      '--auth-local=trust',
      '--auth-host=scram-sha-256',
    );
    writeFileSync(join(dir, 'validation-only'), dir, { flag: 'wx', mode: 0o600 });
    start(dir);
    running = true;
    pg('createdb', '-h', dir, '-U', role, '--maintenance-db=postgres', 'bolao_validacao');
    const env = appEnv(dir);
    run(process.execPath, ['--import', 'tsx', 'src/infrastructure/persistence/migrate.ts'], {
      env,
    });
    run(process.execPath, ['--import', 'tsx', 'src/infrastructure/security/provision.ts'], {
      env,
      input: password + '\n',
    });
    await seed(env.DATABASE_URL, password);
    writeFileSync(join(lock, 'next'), dir, { flag: 'wx', mode: 0o600 });
    renameSync(join(lock, 'next'), pointer);
    console.log(`\nLogin fictício: ${login}\nSenha gerada: ${password}\n`);
    return dir;
  } catch (error) {
    if (running) stop(dir);
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  if (mode !== 'up' && mode !== 'reset') throw new Error('Use up ou reset.');
  if (process.env.NODE_ENV === 'production')
    throw new Error('A validação exige modo de desenvolvimento.');
  mkdirSync(lock, { mode: 0o700 });
  try {
    const existing = existsSync(pointer) ? readFileSync(pointer, 'utf8') : undefined;
    if (existing && !ownedCluster(existing))
      throw new Error('Cluster de validação inválido. Confira o README.');
    if (existing && existsSync(join(existing, 'data', 'postmaster.pid'))) {
      throw new Error(
        'O PostgreSQL de validação ainda está em execução. Encerre a sessão anterior.',
      );
    }
    const fresh = !existing || mode === 'reset';
    const dir = fresh ? await createCluster() : existing;
    if (!fresh) start(dir);
    try {
      if (fresh && existing) rmSync(existing, { recursive: true });
      console.log(`Abra ${origin.origin} e entre como ${login}.\n`);
      const child = spawn('npm', ['run', 'dev'], { env: appEnv(dir), stdio: 'inherit' });
      const interrupt = () => {
        child.kill('SIGINT');
      };
      const terminate = () => {
        child.kill('SIGTERM');
      };
      process.on('SIGINT', interrupt);
      process.on('SIGTERM', terminate);
      try {
        await new Promise<void>((resolve, reject) => {
          child.once('error', reject);
          child.once('exit', (code) => {
            if (code && code !== 130 && code !== 143)
              reject(new Error('O servidor local foi interrompido.'));
            else resolve();
          });
        });
      } finally {
        process.off('SIGINT', interrupt);
        process.off('SIGTERM', terminate);
      }
    } finally {
      stop(dir);
    }
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Falha na preparação da validação.');
  process.exitCode = 1;
});
