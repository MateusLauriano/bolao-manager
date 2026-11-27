import { z } from 'zod';
import { openPostgres } from '../persistence/postgres.js';
import { administrators, memberships, pools } from '../persistence/schema.js';
import { hashPassword } from './password.js';

const config = z
  .object({
    DATABASE_URL: z.string().min(1),
    ADMIN_LOGIN: z.string().trim().toLowerCase().min(1).max(100),
    POOL_NAME: z.string().trim().min(2).max(100),
  })
  .safeParse(process.env);

let input = '';
// Read from a pipe or a redirected local secret file, rather than from command arguments.
if (!process.stdin.isTTY && config.success) {
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 258) break;
  }
}
const password = input.replace(/\r?\n$/, '');
if (!config.success || password.length < 12 || password.length > 256 || /[\r\n]/.test(password)) {
  console.error(
    'Configure DATABASE_URL, ADMIN_LOGIN e POOL_NAME e informe a senha de 12–256 caracteres via stdin.',
  );
  process.exit(1);
}

const { db, pool } = openPostgres(config.data.DATABASE_URL);
try {
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const [admin] = await tx
      .insert(administrators)
      .values({
        login: config.data.ADMIN_LOGIN,
        passwordHash,
      })
      .returning({ id: administrators.id });
    const [pool] = await tx
      .insert(pools)
      .values({ name: config.data.POOL_NAME })
      .returning({ id: pools.id });
    await tx.insert(memberships).values({ administratorId: admin.id, poolId: pool.id });
  });
  console.log('Administrador e bolão provisionados.');
} catch {
  console.error(
    'Falha no provisionamento. Verifique a conexão, as migrações e se o login já existe.',
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
