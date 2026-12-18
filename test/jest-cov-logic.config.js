/**
 * Unit coverage of the code that holds logic: `npm run test:cov:logic`.
 *
 * Same tests as `npm run test:cov` (the "jest" block of package.json); only
 * the files that are measured differ. The excluded files contain decorators,
 * schema definitions or bootstrap code: their functions (for example
 * `@ManyToOne(() => UserEntity)` or a migration's `up`) are never called by a
 * unit test, so they lower the function percentage without saying anything
 * about the tested logic. Where they are tested instead is listed in
 * docs/TESTING.md ("Coverage (Unit)").
 */
const { join } = require('path');
const base = require('../package.json').jest;

module.exports = {
  ...base,
  rootDir: join(__dirname, '..', 'src'),
  coverageDirectory: join(__dirname, '..', 'coverage', 'logic'),
  coverageReporters: ['json-summary', 'json', 'text-summary', 'lcov'],
  coveragePathIgnorePatterns: [
    '/node_modules/',
    // request/response shapes: class-validator, class-transformer and Swagger decorators
    '/dto/',
    '\\.dto\\.ts$',
    // TypeORM entities: column and relation decorators
    '\\.entity\\.ts$',
    // schema history, run by the Integration layer (schema.int-spec.ts)
    '/database/migrations/',
    // development seed data and the TypeORM CLI data source
    '/database/seeds/',
    '/database/data-source\\.ts$',
    // Nest module wiring and the bootstrap, booted by Integration and E2E
    '\\.module\\.ts$',
    '/main\\.ts$',
  ],
};
