import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export function openPostgres(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
  return { pool, db: drizzle(pool, { schema }) };
}

export type Database = ReturnType<typeof openPostgres>['db'];
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
