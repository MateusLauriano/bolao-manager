import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

export interface SqliteConnection {
  database: BetterSQLite3Database;
  close(): void;
}

export function createInMemorySqliteConnection(): SqliteConnection {
  const client = new Database(':memory:');
  client.pragma('foreign_keys = ON');
  client.pragma('busy_timeout = 5000');

  return {
    database: drizzle(client),
    close: () => client.close(),
  };
}
