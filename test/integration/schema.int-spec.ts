import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';

describe('Schema built by the migrations', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
  });

  afterEach(() => settle());

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  it('has no pending migration after the global setup ran them all', async () => {
    expect(await ctx.dataSource.showMigrations()).toBe(false);
  });

  it('has a table for every entity, with every mapped column', async () => {
    const missing: string[] = [];
    for (const meta of ctx.dataSource.entityMetadatas) {
      const columns = await ctx.dataSource.query<{ name: string }[]>(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [meta.tableName],
      );
      if (!columns.length) {
        missing.push(`table ${meta.tableName}`);
        continue;
      }
      const present = new Set(columns.map((column) => column.name));
      for (const column of meta.columns) {
        if (!present.has(column.databaseName)) {
          missing.push(`${meta.tableName}.${column.databaseName}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('has the hand-written integrity constraints the services rely on', async () => {
    const rows = await ctx.dataSource.query<
      { table_name: string; name: string }[]
    >(
      `SELECT TABLE_NAME AS table_name, INDEX_NAME AS name FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0
       GROUP BY TABLE_NAME, INDEX_NAME`,
    );
    const unique = rows.map((row) => `${row.table_name}.${row.name}`);
    expect(unique).toEqual(
      expect.arrayContaining([
        'attendance_records.uq_attendance_user_date',
        'payroll_records.uq_payroll_user_month',
        'refresh_tokens.uq_refresh_token_hash',
        'users.uq_users_chat_user_id',
      ]),
    );

    const foreignKeys = await ctx.dataSource.query<{ name: string }[]>(
      `SELECT CONSTRAINT_NAME AS name FROM information_schema.REFERENTIAL_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE()`,
    );
    expect(foreignKeys.map((fk) => fk.name)).toEqual(
      expect.arrayContaining(['fk_refresh_user', 'fk_profiles_reports_to']),
    );
  });

  // TODO: known gap. Several constraints exist only in hand-written migrations
  // and are not declared on the entities (attendance and payroll unique keys,
  // refresh token hash and FK, reports_to FK and index, report indexes). The
  // next `npm run migration:generate` would emit DROP statements for them.
  // See docs/TESTING.md, "Known bugs and gaps".
  it.failing('needs no schema change to match the entities', async () => {
    const sql = await ctx.dataSource.driver.createSchemaBuilder().log();
    expect(sql.upQueries.map((query) => query.query)).toEqual([]);
  });
});
