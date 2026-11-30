import { existsSync } from 'fs';
import { join } from 'path';
import { config } from 'dotenv';

export const ROOT_DIR = join(__dirname, '..', '..');

/**
 * Loads .env.test (never .env) into process.env. On CI there is no file and
 * the variables come from the workflow instead. Throws when the target
 * database is not a test database, before anything can touch it.
 */
export function loadTestEnv(): void {
  const file = join(ROOT_DIR, '.env.test');
  if (existsSync(file)) {
    config({ path: file, override: true, quiet: true });
  }
  process.env.NODE_ENV = 'test';
  assertTestDatabase(process.env.DB_NAME);
}

export function assertTestDatabase(name: string | undefined): void {
  if (!name || !name.endsWith('_test')) {
    throw new Error(
      `Refusing to run: DB_NAME is "${name ?? ''}". The automated tests only run ` +
        'against a database whose name ends with _test (see .env.test.example).',
    );
  }
}

/** Connection options in the shape mysql2 expects. */
export function mysqlConfig() {
  const settings = dbSettings();
  return {
    host: settings.host,
    port: settings.port,
    user: settings.username,
    password: settings.password,
    database: settings.database,
  };
}

export function dbSettings() {
  return {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3307),
    username: process.env.DB_USERNAME ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? '',
  };
}
