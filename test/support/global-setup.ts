import { loadTestEnv } from './test-env';
import { recreateDatabaseWithMigrations } from './database';

/** Runs once before the integration or e2e suite: fresh schema from scratch. */
export default async function globalSetup(): Promise<void> {
  loadTestEnv();
  const started = Date.now();
  const count = await recreateDatabaseWithMigrations();
  console.log(
    `\n[test-db] ${process.env.DB_NAME} recreated, ${count} migrations applied in ${Date.now() - started} ms`,
  );
}
