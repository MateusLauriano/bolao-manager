import { randomUUID } from 'node:crypto';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { openPostgres } from '../src/infrastructure/persistence/postgres.js';

export async function isolatedPostgres() {
  const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://localhost:5432/postgres');
  if (
    !process.env.TEST_DATABASE_URL ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/postgres' ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Configure TEST_DATABASE_URL para o banco postgres de uma instância descartável local.',
    );
  }
  const name = `bolao_test_${randomUUID().replaceAll('-', '')}`;
  const control = openPostgres(url.toString());
  let connection: ReturnType<typeof openPostgres> | undefined;
  let created = false;
  async function close() {
    try {
      await connection?.pool.end();
      if (created) await control.pool.query(`DROP DATABASE "${name}"`);
    } finally {
      await control.pool.end();
    }
  }
  try {
    await control.pool.query(`CREATE DATABASE "${name}"`);
    created = true;
    url.pathname = `/${name}`;
    connection = openPostgres(url.toString());
    await migrate(connection.db, { migrationsFolder: './drizzle' });
    return { ...connection, close };
  } catch (error) {
    await close();
    throw error;
  }
}
