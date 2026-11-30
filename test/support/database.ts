import { join } from 'path';
import { DataSource } from 'typeorm';
import { createConnection } from 'mysql2/promise';
import { register as registerTsNode } from 'ts-node';
import { assertTestDatabase, dbSettings, ROOT_DIR } from './test-env';

/**
 * Drops and recreates the test database, then runs every migration from the
 * first one. This doubles as a check that the migrations build the schema.
 */
export async function recreateDatabaseWithMigrations(): Promise<number> {
  const settings = dbSettings();
  assertTestDatabase(settings.database);

  const admin = await createConnection({
    host: settings.host,
    port: settings.port,
    user: settings.username,
    password: settings.password,
  });
  try {
    await admin.query(`DROP DATABASE IF EXISTS \`${settings.database}\``);
    await admin.query(
      `CREATE DATABASE \`${settings.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await admin.end();
  }

  // TypeORM requires the migration files itself, outside Jest's transform.
  registerTsNode({
    transpileOnly: true,
    project: join(ROOT_DIR, 'tsconfig.json'),
  });

  const dataSource = new DataSource({
    type: 'mysql',
    ...settings,
    timezone: 'Z',
    migrations: [join(ROOT_DIR, 'src/database/migrations/*.ts')],
    migrationsTransactionMode: 'each',
    logging: ['error'],
  });
  await dataSource.initialize();
  try {
    const applied = await dataSource.runMigrations();
    return applied.length;
  } finally {
    await dataSource.destroy();
  }
}

let cachedTables: string[] | null = null;

/** Empties every table except the migrations log. Fast enough per test. */
export async function cleanDatabase(dataSource: DataSource): Promise<void> {
  assertTestDatabase(dataSource.options.database as string);

  if (!cachedTables) {
    const rows = await dataSource.query<{ name: string }[]>(
      `SELECT TABLE_NAME AS name FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> 'migrations'`,
    );
    cachedTables = rows.map((row) => row.name);
  }

  const runner = dataSource.createQueryRunner();
  await runner.connect();
  try {
    await runner.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of cachedTables) {
      await runner.query(`DELETE FROM \`${table}\``);
    }
  } finally {
    await runner.query('SET FOREIGN_KEY_CHECKS = 1');
    await runner.release();
  }
}
