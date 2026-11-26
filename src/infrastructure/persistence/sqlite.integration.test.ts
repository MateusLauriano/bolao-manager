import { afterEach, describe, expect, it } from 'vitest';
import type { SqliteConnection } from './sqlite.js';
import { createInMemorySqliteConnection } from './sqlite.js';

describe('createInMemorySqliteConnection', () => {
  let connection: SqliteConnection | undefined;

  afterEach(() => {
    connection?.close();
  });

  it('creates a disposable Drizzle connection backed by SQLite memory', () => {
    connection = createInMemorySqliteConnection();

    expect(connection.database).toBeDefined();
  });
});
