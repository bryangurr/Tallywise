// This small interface is implemented by Expo SQLite and Node's real SQLite in tests.
export interface SqlConnection {
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string, ...params: string[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: string[]): Promise<T[]>;
  runAsync(sql: string, ...params: string[]): Promise<unknown>;
}
export interface SqlDatabase extends SqlConnection {
  withExclusiveTransactionAsync(task: (transaction: SqlConnection) => Promise<void>): Promise<void>;
}
export interface Store {
  get<T>(key: string): Promise<T | null>;
  list<T>(prefix: string): Promise<T[]>;
  set(entries: { key: string; value: unknown }[]): Promise<void>;
  remove(key: string, ...moreKeys: string[]): Promise<void>;
}

export class SqliteStore implements Store {
  private writes: Promise<void> = Promise.resolve();

  constructor(private database: SqlDatabase) {}

  private serializeWrite(task: () => Promise<void>) {
    const next = this.writes.then(task, task);
    this.writes = next.catch(() => {});
    return next;
  }

  async initialize() {
    await this.database.execAsync(
      'PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS tallywise_records (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
    );
  }
  async get<T>(key: string): Promise<T | null> {
    const row = await this.database.getFirstAsync<{ value: string }>(
      'SELECT value FROM tallywise_records WHERE key = ?',
      key,
    );
    return row ? (JSON.parse(row.value) as T) : null;
  }
  async list<T>(prefix: string): Promise<T[]> {
    const rows = await this.database.getAllAsync<{ value: string }>(
      'SELECT value FROM tallywise_records WHERE key LIKE ? ORDER BY key',
      prefix + '%',
    );
    return rows.map((row) => JSON.parse(row.value) as T);
  }
  async set(entries: { key: string; value: unknown }[]) {
    await this.serializeWrite(() =>
      this.database.withExclusiveTransactionAsync(async (transaction) => {
        for (const entry of entries)
          await transaction.runAsync(
            'INSERT INTO tallywise_records (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            entry.key,
            JSON.stringify(entry.value),
          );
      }),
    );
  }
  async remove(key: string, ...moreKeys: string[]) {
    await this.serializeWrite(() =>
      this.database.withExclusiveTransactionAsync(async (transaction) => {
        for (const recordKey of [key, ...moreKeys])
          await transaction.runAsync('DELETE FROM tallywise_records WHERE key = ?', recordKey);
      }),
    );
  }
}
