import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { openPostgres } from './postgres.js';

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('Configure MIGRATION_DATABASE_URL ou DATABASE_URL.');

const { db, pool } = openPostgres(url);
try {
  await migrate(db, { migrationsFolder: './drizzle' });
} catch {
  console.error('Falha ao aplicar as migrações PostgreSQL.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
