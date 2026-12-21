# 🧪 Testing — NexusHR Backend

This file explains the whole testing setup: four layers (Unit · Integration · E2E · Load),
how to run each layer, how the environment is isolated from the development database, the data building tools,
the conventions followed, the coverage numbers, the load test results, and the bugs the tests found.
The last section, [Reproducing the results](#-reproducing-the-results), lists the commands, versions and machine
behind every number in this file.

Related documents: [`TRACEABILITY.md`](TRACEABILITY.md) (use cases and requirements → tests) and
[`SECURITY_TESTING.md`](SECURITY_TESTING.md) (security tests mapped to the OWASP Top 10).

---

## 📊 At a glance

| Layer | Tool | Folder | Suites | Tests | Approximate time | Command |
|---|---|---|---:|---:|---|---|
| Unit | Jest + ts-jest | `src/**/*.spec.ts`, `test/unit/*.spec.ts` | 88 | 1247 | ~12 s | `npm test` |
| Integration (real MySQL) | Jest + Nest TestingModule | `test/integration` | 8 | 96 | ~57 s | `npm run test:integration` |
| E2E (full HTTP) | Jest + supertest | `test/e2e` | 17 | 742 | ~54 s | `npm run test:e2e` |
| **Unit + Integration + E2E** | | | **113** | **2085** | ~2 min | `npm run test:all` |
| Load | autocannon | `load/` | 10 scenarios × 4 levels | — | ~20 min | `npm run test:load` |
| Stress | autocannon | `load/` | 7 scenarios × 500 users | — | ~4 min | `npm run test:stress` |

The Unit, Integration and E2E suite and test numbers come from the run of 21 December 2026 (the coverage figures in 📈 from
the run of 19 December 2026), the load and stress numbers from the run of 18 December 2026, both described in [Reproducing the results](#-reproducing-the-results).
The times are Jest's own `Time` with a warm ts-jest cache; the very first run on a fresh clone also compiles
every file and takes longer (about 3 minutes for the Unit layer).
No test is `it.failing`: the four security findings (issues 22 to 25 in the 🐞 section) are fixed and their tests are normal tests.

- `npm run test:all` runs the first three layers one after the other.
- `npm run test:cov` runs the Unit layer with a coverage report in `coverage/` (every file of `src`).
- `npm run test:cov:logic` runs the same tests and measures only the files that hold logic (`coverage/logic/`); see 📈.
- `npm run coverage:folders` prints the per-folder table of the last coverage run.
- Tests marked `it.failing` stand for **real, documented bugs** (see the 🐞 section); they pass
  as long as the bug exists, and fail on their own the day the bug is fixed, so the test is turned into a normal `it`.

---

## 🚀 Running

### Requirements
- Node.js **24.9 or newer** (the reason is in the 🔧 section below)
- Docker (for the MySQL container used by the tests)

### Steps

```bash
# 1. Start the test MySQL (a separate container on port 3307, data in tmpfs)
npm run test:db:up            # = docker compose -f docker-compose.test.yml up -d --wait

# 2. The environment file (once): .env.test is excluded from git
cp .env.test.example .env.test

# 3. The layers
npm test                      # Unit (no database needed)
npm run test:cov              # Unit + coverage report (all of src)
npm run test:cov:logic        # Unit + coverage of the logic files only
npm run coverage:folders      # per-folder table from coverage/ (add "-- coverage/logic" for the other one)
npm run test:integration      # drops hrms_test, rebuilds it from every migration, then tests
npm run test:e2e              # the whole application over HTTP
npm run test:all              # all three

# 4. Load test (builds dist, then runs node dist/main.js)
npm run test:load:seed        # ~200 users and related data in hrms_test
npm run test:load             # every scenario at 10/50/100/200 concurrent users
npm run test:load -- --levels=10,50 --duration=10 --warmup=3 --scenarios=login,mixed

# 5. Stress test (500 users)
npm run test:stress:seed      # 650 users, 40000 pool accounts
npm run test:stress           # writes load/results/stress-500.md|json

# Stop the container (the data is erased because it lives in tmpfs)
npm run test:db:down
```

> ⚠️ Do not run `test:integration` or `test:e2e` during a load test: both rebuild
> `hrms_test` from scratch.

---

## 🛡️ Environment isolation

| Rule | How it is guaranteed |
|---|---|
| The development database is never touched | A separate container `hrms_mysql_test` on port **3307**, with a database named `hrms_test` |
| Any database whose name does not end in `_test` is refused | `test/support/test-env.ts` → `assertTestDatabase()` is called before any drop or build |
| The `.env` file is never read | `ConfigModule` reads `.env.test` when `NODE_ENV=test` (Jest sets it automatically) |
| No network for Rocket.Chat | `RocketChatService` is replaced by `FakeRocketChat` (in memory) in every integration and E2E test, and `ROCKETCHAT_URL` is empty in `.env.test`, so it stays disabled even in the load test |
| No SMTP | `MAIL_TRANSPORT=json` → nodemailer builds the message from the real Handlebars templates (strict) without sending it; the tests check that every template builds without an error |
| No WebSocket in the integration tests | `NotificationsGateway` is replaced by `RecordingGateway`, which records the pushes |
| CV files | The recruitment test deletes only the files it uploaded itself from `uploads/` |

### Testability hooks added to the code

Production behavior did not change; the default values keep everything as it was.

| Hook | File | Behavior |
|---|---|---|
| `envFilePath` based on `NODE_ENV` | `src/app.module.ts` | `NODE_ENV=test` → reads `.env.test` instead of `.env` |
| `THROTTLE_DISABLED=true` | `src/app.module.ts` (`skipIf` in `ThrottlerModule`) | Disables rate limiting; used in the load test and most E2E files. The `rate-limit.e2e-spec.ts` test runs it with `false` |
| `MAIL_TRANSPORT=json` | `src/modules/mail/mail.module.ts` | JSON transport instead of SMTP |
| `configureApp()` | `src/app.setup.ts` (called by `main.ts`) | The same helmet, CORS, ValidationPipe, filter and interceptor in production and in E2E |

---

## 🗂️ File layout

```
docker-compose.test.yml        MySQL 8 for the tests (3307, tmpfs)
.env.test.example              environment values for the tests (copied to .env.test)
src/**/*.spec.ts               Unit (next to the code)
test/
├── unit/                      Unit tests kept out of src (same Jest config, see "roots")
├── tools/
│   └── coverage-by-folder.js  per-folder coverage table (npm run coverage:folders)
├── jest-cov-logic.config.js   coverage of the logic files only (npm run test:cov:logic)
├── support/
│   ├── test-env.ts            loads .env.test + the _test guard
│   ├── database.ts            rebuilds the database from the migrations + empties the tables
│   ├── global-setup.ts        runs once before Integration/E2E
│   ├── app-factory.ts         boots AppModule (with/without HTTP), captures mail, RecordingGateway
│   ├── fake-rocket-chat.ts    in-memory Rocket.Chat (accounts, passwords, channels, call log)
│   ├── factories.ts           factories to build data + the shared org chart (Org)
│   ├── route-policy.ts        the permission table for every route (one source for Unit and E2E)
│   ├── e2e.ts                 supertest helper (login, tokens, data(), message())
│   └── unit.ts                Unit stubs (repository, query builder, ExecutionContext)
├── integration/               *.int-spec.ts + jest-integration.json
├── e2e/                       *.e2e-spec.ts (security.e2e-spec.ts: the security suite)
└── jest-e2e.json
load/
├── config.ts                  the parameters (levels, duration, warm-up, ...)
├── seed.ts                    load data (~200 users)
├── scenarios.ts               the ten scenarios
├── run.ts                     the runner + p50/p95/p99 + the reports
└── results/                   summary.md / summary.csv / summary.json (raw/ is excluded from git)
```

---

## 🧱 Data building tools (seed factories)

`test/support/factories.ts`: every function writes directly to `hrms_test` and returns the saved rows.
Every account's password is `Passw0rd!` (bcrypt cost 4 to speed up the tests).

| Function | What it builds |
|---|---|
| `org()` | The shared structure below (two departments, 7 people) |
| `user({ role, departmentId, reportsTo, status, profile, ... })` | A user + an `employee_profile` (optional) |
| `department(name, managerId)` | A department |
| `leaveType({ payment, defaultDays, serviceTiers })` / `leaveBalance({...})` | A leave type / a yearly balance |
| `leaveRequest({...})` / `simpleRequest({...})` | A leave request / a plain request |
| `approvedLoan({ amount, months })` | An approved loan with the real installment schedule |
| `attendance({...})` | An attendance record |
| `task({ assignees: [{ userId, completion }] })` | A task with its assignments |
| `payroll({...})` | A payslip |
| `category()` / `plan({ criteria, status })` / `review({...})` | A criteria category / a review plan with its criteria / a review |
| `application({ status, submittedAt })` | A job application |
| `notification({...})` | A notification |

```
hr (HR, the root)
├── manager        manager of the Engineering department
│   ├── employee       (Engineering)
│   └── employee2      (Engineering)
└── otherManager   manager of the Sales department
    ├── outsider       (Sales)
    └── sameDeptPeer   (Engineering, but reports to otherManager)
```

`sameDeptPeer` is there on purpose: it exposes every place that confuses "the department" with "the reporting line" when computing permissions.

---

## ✍️ Conventions

- **Behavior, not calls:** no test only checks that a mock was called. Events are checked
  through a real `EventEmitter2`, rows through a stub that keeps the values, and JWT and bcrypt are real.
- **Unit:** a `*.spec.ts` file next to the code. New file names do not clash with existing ones
  (for example `users.rules.spec.ts` next to the original `users.service.spec.ts`). Tests added without
  touching `src/` go to `test/unit/`; the `roots` of the Jest config in `package.json` include that folder,
  so `npm test` and both coverage runs pick them up.
- **Integration:** each file boots the whole `AppModule` on `hrms_test`, and empties the tables before each
  test (`cleanDatabase`). All the migrations run from scratch once before the suite.
- **E2E:** each file boots a whole application with the same pipeline as production (`configureApp`), and builds its data
  in `beforeAll`. The tests inside one file form a sequential flow.
- **Events that are not awaited:** the services emit events without `await`, so the tests call
  `settle()` before checking notifications or mail, and before closing the application.
- **Time:** the attendance tests fake only `Date` (`jest.useFakeTimers` with `doNotFake` for every
  timer), and log in again after moving the clock, because the token is valid for 15 minutes.
- **Bugs found:** `it.failing` + a `TODO: known bug` comment that explains the cause, and sometimes a companion
  test that documents the current behavior (for example "returns 500 today"). No bug was fixed in the code.
- **Style:** the same ESLint/Prettier as the project, with `noImplicitAny` enabled; `tsc --noEmit` also checks
  the test and load files.

---

## 📈 Coverage (Unit)

Two numbers are reported, from the **same 1092 tests**; only the set of measured files differs.

| Run | Command | Measured files | Statements | Branches | Functions | Lines |
|---|---|---|---:|---:|---:|---:|
| Current config | `npm run test:cov` | every `.ts` file of `src` (`collectCoverageFrom: **/*.(t\|j)s`) | 91.11% | 82.58% | **71.55%** (546/763) | 90.72% |
| Logic only | `npm run test:cov:logic` | the same, minus the exclusion list below | 95.82% | 84.76% | **82.08%** (527/642) | 95.68% |
| History: first version of the suite | `npm run test:cov` | every file | 89% | 83% | 68% | 88.66% |
| History: before this update | `npm run test:cov` | every file | 90.49% | 82.23% | 69.73% (530/760) | 90.11% |
| History: before the security fixes (18 December) | `npm run test:cov` | every file | 91.08% | 82.47% | 71.45% (543/760) | 90.70% |
| History: before the security fixes (18 December) | `npm run test:cov:logic` | logic only | 95.81% | 84.65% | 82.00% (524/639) | 95.66% |

### Why two numbers

`collectCoverageFrom` in `package.json` measures every file of `src`, including files that only hold
decorators or bootstrap code. Their "functions" are callbacks such as `@ManyToOne(() => UserEntity)`,
`@Type(() => Number)` or a migration's `up()`, which no unit test calls, so they lower the function percentage
without saying anything about the tested logic. The current config is **not changed**; `test:cov:logic`
(`test/jest-cov-logic.config.js`) reuses it and only adds `coveragePathIgnorePatterns`:

| Excluded | Pattern | Why | Where it is tested instead |
|---|---|---|---|
| DTOs | `/dto/`, `.dto.ts` | class-validator, class-transformer and Swagger decorators | `dto-validation.spec`, `org-list-query.dto.spec`, and every 400 in E2E |
| Entities | `.entity.ts` | TypeORM column and relation decorators | `schema.int` (every entity has its table and columns, no pending schema change) |
| Migrations | `/database/migrations/` | schema history | `schema.int` (all 29 apply from scratch before every Integration and E2E run) |
| Seeds and data source | `/database/seeds/`, `/database/data-source.ts` | development seed data, TypeORM CLI settings | not tested (manual tools) |
| Modules | `.module.ts` | Nest wiring (imports, providers) | every Integration and E2E file boots the whole `AppModule` |
| Bootstrap | `main.ts` | `NestFactory.create` + `listen` | the load test starts `node dist/main.js`; the pipeline itself (`app.setup.ts`) stays measured |

Controllers stay in both runs: they are not decorator-only, even if most handlers are one line.

### Per folder (current config, `npm run test:cov` then `npm run coverage:folders`)

| Folder | Lines | Branches | Functions |
|---|---:|---:|---:|
| `src (root files)` | 75.68% (56/74) | 50.00% (6/12) | 33.33% (3/9) |
| `src/common` | 99.60% (252/253) | 95.52% (128/134) | 100.00% (45/45) |
| `src/database` | 0.00% (0/4) | 100.00% (0/0) | 100.00% (0/0) |
| `src/database/migrations` | 0.00% (0/223) | 100.00% (0/0) | 0.00% (0/58) |
| `src/database/seeds` | 0.00% (0/32) | 0.00% (0/4) | 0.00% (0/3) |
| `src/modules/activity-logs` | 95.16% (59/62) | 75.00% (24/32) | 50.00% (3/6) |
| `src/modules/attendance` | 91.73% (122/133) | 77.50% (62/80) | 60.00% (12/20) |
| `src/modules/auth` | 96.05% (170/177) | 83.70% (77/92) | 68.18% (15/22) |
| `src/modules/departments` | 91.49% (86/94) | 82.50% (33/40) | 50.00% (7/14) |
| `src/modules/employees` | 93.75% (150/160) | 83.17% (84/101) | 47.37% (9/19) |
| `src/modules/leave-balances` | 97.66% (209/214) | 82.29% (79/96) | 83.33% (25/30) |
| `src/modules/leave-types` | 93.68% (89/95) | 78.00% (39/50) | 50.00% (6/12) |
| `src/modules/loan-repayments` | 96.58% (113/117) | 81.82% (36/44) | 77.78% (14/18) |
| `src/modules/mail` | 94.12% (16/17) | 50.00% (4/8) | 66.67% (2/3) |
| `src/modules/notifications` | 97.52% (394/404) | 75.29% (195/259) | 89.19% (66/74) |
| `src/modules/org-chart` | 96.02% (193/201) | 85.71% (72/84) | 83.33% (30/36) |
| `src/modules/payroll` | 95.95% (237/247) | 81.82% (99/121) | 71.88% (23/32) |
| `src/modules/performance` | 93.67% (592/632) | 82.69% (277/335) | 63.64% (63/99) |
| `src/modules/recruitment` | 97.76% (262/268) | 82.84% (111/134) | 84.21% (32/38) |
| `src/modules/reports` | 97.46% (537/551) | 85.66% (227/265) | 91.11% (82/90) |
| `src/modules/requests` | 96.67% (290/300) | 86.56% (161/186) | 75.00% (27/36) |
| `src/modules/rocketchat` | 97.56% (280/287) | 83.49% (182/218) | 100.00% (46/46) |
| `src/modules/tasks` | 95.04% (230/242) | 83.72% (144/172) | 71.79% (28/39) |
| `src/modules/users` | 95.07% (135/142) | 78.79% (52/66) | 57.14% (8/14) |
| **Total** | **90.73% (4472/4929)** | **82.59% (2092/2533)** | **71.56% (546/763)** |

### Per folder (logic only, `npm run test:cov:logic` then `npm run coverage:folders -- coverage/logic`)

| Folder | Lines | Branches | Functions |
|---|---:|---:|---:|
| `src (root files)` | 90.00% (27/30) | 83.33% (5/6) | 50.00% (3/6) |
| `src/common` | 99.58% (236/237) | 95.52% (128/134) | 100.00% (43/43) |
| `src/modules/activity-logs` | 93.10% (27/29) | 75.00% (9/12) | 60.00% (3/5) |
| `src/modules/attendance` | 91.84% (90/98) | 80.65% (50/62) | 70.59% (12/17) |
| `src/modules/auth` | 96.15% (125/130) | 85.00% (68/80) | 75.00% (15/20) |
| `src/modules/departments` | 89.06% (57/64) | 83.33% (30/36) | 53.85% (7/13) |
| `src/modules/employees` | 92.31% (84/91) | 85.71% (66/77) | 56.25% (9/16) |
| `src/modules/leave-balances` | 97.89% (139/142) | 84.72% (61/72) | 88.89% (24/27) |
| `src/modules/leave-types` | 90.00% (54/60) | 80.00% (24/30) | 50.00% (6/12) |
| `src/modules/loan-repayments` | 97.33% (73/75) | 87.50% (21/24) | 87.50% (14/16) |
| `src/modules/mail` | 100.00% (9/9) | 66.67% (4/6) | 100.00% (2/2) |
| `src/modules/notifications` | 97.31% (326/335) | 75.11% (175/233) | 90.28% (65/72) |
| `src/modules/org-chart` | 94.70% (143/151) | 85.71% (72/84) | 80.00% (24/30) |
| `src/modules/payroll` | 95.16% (177/186) | 83.17% (84/101) | 74.19% (23/31) |
| `src/modules/performance` | 93.11% (392/421) | 86.81% (204/235) | 74.39% (61/82) |
| `src/modules/recruitment` | 97.18% (207/213) | 84.21% (96/114) | 84.21% (32/38) |
| `src/modules/reports` | 96.78% (421/435) | 85.82% (224/261) | 91.01% (81/89) |
| `src/modules/requests` | 96.76% (209/216) | 90.58% (125/138) | 77.78% (21/27) |
| `src/modules/rocketchat` | 97.51% (274/281) | 83.49% (182/218) | 100.00% (46/46) |
| `src/modules/tasks` | 94.58% (157/166) | 88.39% (99/112) | 77.78% (28/36) |
| `src/modules/users` | 91.67% (77/84) | 80.43% (37/46) | 57.14% (8/14) |
| **Total** | **95.68% (3304/3453)** | **84.77% (1764/2081)** | **82.09% (527/642)** |

### Lowest function coverage

With the current config, 69 files have no function covered at all: 29 migrations, 18 controllers (`app.controller.ts`
included), 16 entities, 3 module files, the seed, `main.ts` and `app.service.ts`. With the logic config,
every one of the 115 functions that is still not called is a **controller handler** (plus `AppService.getHello`):

| File | Functions | Lines |
|---|---:|---:|
| `src/modules/payroll/payroll.controller.ts` | 0% (0/8) | 73.33% |
| `src/modules/performance/plans/plans.controller.ts` | 0% (0/8) | 73.33% |
| `src/modules/reports/reports.controller.ts` | 0% (0/8) | 68.18% |
| `src/modules/tasks/tasks.controller.ts` | 0% (0/8) | 74.19% |
| `src/modules/employees/employees.controller.ts` | 0% (0/7) | 73.07% |
| `src/modules/notifications/notifications.controller.ts` | 0% (0/7) | 70.83% |
| `src/modules/performance/reviews/reviews.controller.ts` | 0% (0/7) | 72% |
| `src/modules/departments/departments.controller.ts` | 0% (0/6) | 75% |
| `src/modules/leave-types/leave-types.controller.ts` | 0% (0/6) | 76% |
| `src/modules/org-chart/org-chart.controller.ts` | 0% (0/6) | 75% |
| `src/modules/performance/categories/categories.controller.ts` | 0% (0/6) | 76% |
| `src/modules/requests/requests.controller.ts` | 0% (0/6) | 76.92% |
| `src/modules/users/users.controller.ts` | 0% (0/6) | 77.77% |
| `src/modules/attendance/attendance.controller.ts` | 0% (0/5) | 76.19% |
| `src/modules/auth/auth.controller.ts` | 0% (0/5) | 76.19% |
| `src/app.controller.ts` | 0% (0/2) | 75% |
| `src/modules/activity-logs/activity-logs.controller.ts` | 0% (0/2) | 85.71% |
| `src/modules/loan-repayments/loan-repayments.controller.ts` | 0% (0/2) | 84.61% |
| `src/app.service.ts` | 0% (0/1) | 66.66% |
| `src/modules/recruitment/recruitment.controller.ts` | 50% (6/12) | 92.06% |
| `src/modules/leave-balances/leave-balances.controller.ts` | 50% (3/6) | 88.88% |

A handler is one line that passes the request to a service (`return this.payrollService.findAll(dto)`); the
logic is in the service, which is unit tested. A unit test that only checks that the handler calls a mocked
service would add percentage without testing anything, so none was written. The handlers are exercised over HTTP
instead: an E2E run with coverage (`npm run test:e2e -- --coverage --collectCoverageFrom='src/**/*.ts'`)
calls **122 of the 123 controller functions** (99.2%), through the RBAC matrix and the flow tests.

### Added in this update (`test/unit/`)

Only functions with real logic that no unit test reached:

| File | What it checks |
|---|---|
| `recruitment-upload.spec.ts` | The multer rules of `POST /recruitment/apply`, read from the interceptor Nest builds: PDF type **and** extension (any case), a double extension refused, the stored name is a fresh UUID that keeps nothing of the client name (no traversal), the 5 MB limit |
| `paginated-lists.spec.ts` | `findAll` of payroll and plans and the leave balance lists against an in-memory table: order, page contents, totals, a page past the end, the year filter, and the decimal strings turned into numbers with `available_days` |
| `rocketchat-login-replies.spec.ts` | `RocketChatService.login` against a real local HTTP server that answers an HTML 502, a 401 without JSON, an empty or truncated body, a 200 without a token |
| `report-scope.decorator.spec.ts` | `@CurrentScope()` hands over the scope set by `ReportScopeGuard` and never one built from the query or the body |
| `app-setup.spec.ts` | `configureApp()` on a small app: `CORS_ORIGINS` is split and trimmed, empty entries are not "any origin", unlisted origins and preflights get no grant, the default origin, the helmet headers, the wrapper, the whitelist |
| `org-list-query.dto.spec.ts` | The query of `GET /org-chart/list`: strings become numbers, invalid or injected values and unknown parameters are refused |

### The main things the Unit layer covers
- **Leave:** day counting (inclusive of both ends), the balance check on submission and on approval, unpaid
  leave is not deducted, half-paid leave is deducted, the low balance warning (≤ 3), the
  entitlement by years of service (14/21/26) with proration in the hiring year, and the carry-over cap (10).
- **Loans and payroll:** the installment schedule (the last installment absorbs the rounding difference), net = basic +
  bonuses − (installment + unpaid days + half of the half-paid days + absence), absence is not counted before
  hiring or in the future, linking the installment to the payslip.
- **Attendance:** the 08:00 start with a 15 minute grace period (08:15:00 present, 08:15:01 late), no
  duplicate check-in/check-out, check-out without check-in, working hours.
- **Request permissions:** your own request, out of scope, the role from the database and not from the token.
- **Org chart:** the tree, the circle, cycle prevention, a single root.
- **Recruitment:** the state machine, the meeting link, the reminder, the real PDF signature, no path traversal.
- **Reviews:** weights = 100, the weighted percentage, the submission window, the reviewer rules, reopening.
- **Shared framework:** RolesGuard, the ResponseInterceptor, the ActivityLogInterceptor,
  the ExceptionFilter, pagination (limit 100), ReportScopeGuard, Excel/PDF.
- **Tokens:** a unique jti, storing only the hash, rotation, treating reuse as theft, logout,
  cleanup after 30 days, the JwtStrategy cache (30 seconds).
- **Static permission table:** `src/modules/route-policy.spec.ts` reads the metadata of every
  controller and compares it with `test/support/route-policy.ts` (101 routes); any new route without a permission
  decision fails the test.
- **Chatbot:** the tools of each role and what each one keeps of the API answer, the model fallback and the
  memory (`chatbot.service.spec`, `chatbot.tools.spec`, `conversation-memory.spec`, `gemini.client.spec`,
  `name-match.spec`).
- **Chatbot in Rocket.Chat:** `webhook-payload.spec` (the body Rocket.Chat sends, from the fixture in
  `test/support/rocket-chat-webhook.ts`: valid, missing fields, unknown fields, the bot flag), `webhook-guards.spec`
  (the constant-time secret check, the message_id dedupe with its TTL, the sliding 10-a-minute window, the per-user
  lock), `chatbot-webhook.service.spec` (right/wrong/empty secret, its own and bot messages ignored, a repeated
  message_id answered once, the rate limit and the one-question-at-a-time lock, the "still working" notice sent
  once per running question, the minted token carries the database role and lives 2 minutes, busy and generic
  replies, every fixed reply in English and Arabic following the language of the message, nothing private in the
  logs), `reply-language.spec` (Arabic, English, mixed and empty text),
  `chatbot-rocketchat.client.spec` (posts as the chatbot, the 4000 character cap, never throws, disabled without
  settings, the room id from `im.create`, `im.history` empty only on a confirmed empty list),
  `chatbot-direct-room.listener.spec` and `chat-account-ready.spec` (the direct room with the chatbot is opened
  once per user when an account is created or logged in to, never breaking provisioning or login; the welcome
  message is posted only in an empty room, and never when `im.create` or `im.history` fails).

---

## 🧩 Integration tests (real MySQL)

| File | What it proves |
|---|---|
| `schema` | All the migrations (29) apply from scratch, every entity has a table and columns, and the hand-written constraints exist |
| `constraints` | The unique keys (email, daily attendance, yearly balance, monthly payslip, review, chat id), the foreign keys and the `SET NULL`/`CASCADE` behavior, and that creating an employee rolls back entirely when the profile fails |
| `transactions` | Approval + balance deduction are atomic; two concurrent approvals do not exceed the balance (pessimistic lock); of two concurrent reviews of the same request only one succeeds; the loan schedule; payroll consumes and links the installment; the installment rolls back when saving the payslip fails; bulk payroll skips the failed and the inactive |
| `org-and-soft-delete` | The recursive CTE (the tree, the chain, the 10 level limit, filtering), and the effect of the soft delete: login refused, the card hidden, left out of counts, balances, reviews and HR notifications, and the history kept |
| `attendance-pagination` | One record per day even with two concurrent requests, month boundaries, the manager scope, page order and totals |
| `reports` | The seven reports on known data **with exact numbers** (attendance, balances, payroll, reviews, tasks, recruitment, dashboard) |
| `auth-users-logs` | Storing the refresh token hash, its lifetime, rotation, revocation and cleanup, `chat_user_id` and `password` hidden by default and selected explicitly, linking an existing Rocket.Chat account, the activity log |
| `events` | Events arrive as notifications + a live push + mail built from the template + a Rocket.Chat message |

---

## 🌐 E2E scenarios

Every request goes through the same pipeline as production, and every successful response is checked inside the `{ success, data, timestamp }` wrapper.

- **App:** the wrapper, the error shape, the helmet headers, CORS.
- **Auth:** successful/failed login (a single message), an inactive account, input validation, `/auth/me`, no
  token, a forged signature, an expired token, a refresh token used as an access token, a forged role in the token, rotation and
  reuse, logout.
- **Permission matrix:** 101 routes × (anonymous, employee, manager, HR) = 404 cases from one table:
  401 / 403 / allowed, and no 500 on any allowed request. The one exemption is `POST /chatbot/webhook`, public but
  protected by a shared secret: every actor without the secret gets 401 (503 while the secret is not set).
- **Employees:** HR creates an employee (the Rocket.Chat account is created with the same password) → the employee logs in →
  edit and department transfer (the channel follows) → duplicate email 409 → validation errors 400 → soft delete → login refused
  and the chat account disabled → the activity log has only the create, update and delete.
- **Leave:** submit → manager notified → approval by the manager in scope → balance deducted → notification, mail
  and low balance warning → no second review and no delete after processing; a rejection does not deduct; insufficient balance;
  unpaid leave; a manager cannot review their own request or one from outside their line; an employee cannot see a colleague's request.
- **Loans and payroll:** loan request → HR approval → a schedule of 3 installments → payroll generation deducts and links the installment →
  notifications → the employee sees only their payslips → editing the payslip recomputes the net → bulk payroll takes the next installment.
- **Attendance:** check-in before/at/after the grace limit, duplicate check-in, check-out and the hours, duplicate check-out
  and without check-in, a new day, the manager and HR scope, the employee refused.
- **Tasks:** create, assign and notify, visibility, completion rate, status change, editing, a manager from
  outside the team, the completion notification, cancellation, validation.
- **Recruitment:** public application with a PDF, rejection of a non-PDF and of a renamed file, the required fields, the list,
  downloading the CV as the original PDF, forbidden transitions, scheduling the interview (room link, mail, HR
  notification, the same room when rescheduled), the final acceptance, deletion with the file.
- **Reviews:** categories, a plan with wrong weights is not activated, illogical dates, activation and creation of the
  reviews, the manager notification, submitting 4/5 and 5/10 = 68%, no duplicate submission, visibility, reopening
  and submitting again (100%), closing, a deactivated category.
- **Reports:** all seven as JSON, a real Excel file read back, PDF (skipped when there is no
  Chromium, as in CI), wrong format/range, the manager scope (another department 403, payroll and recruitment 403).
- **Users and passwords:** changing the password (the old one is refused, the chat is synced), a wrong
  current password, the minimum of 8, HR sets someone else's password (403 for others, 404 for unknown or inactive),
  the profile, changing the role.
- **Shared:** unknown fields/parameters 400, non-numeric id 400, the page limit of 100 on 13 lists,
  totals and pages, 404 on 12 resources, the complete notifications flow (list, unread, count, read, all,
  delete, ownership), departments and leave types, the org chart.
- **Security (`security.e2e-spec.ts`):** SQL injection payloads in the login form and in search, filter, paging
  and path parameters; XSS payloads stored and reflected (returned as JSON with `nosniff`, escaped in mail); mass
  assignment of role, status, ids and request status; `alg: none`, guessed secrets and edited tokens; access to the
  payslips, notifications, tasks, requests, attendance and reviews of other users across roles; CORS from
  disallowed origins; no password, hash or stored chat id in any response; oversized bodies; user enumeration.
  The OWASP mapping of every test is in [`SECURITY_TESTING.md`](SECURITY_TESTING.md).
- **Rate limiting (the only file with the throttler enabled):** 5 login attempts/minute then 429 in the
  unified error shape with `Retry-After`, 10 refreshes/minute, 3 job applications/hour, 120 requests/minute by default.
- **Chatbot (`chatbot.e2e-spec.ts`):** a fooled model that asks for every tool about other people: an employee gets
  nothing about anyone else, a manager their own team without salaries, HR everyone; no token 401, an applicant 403.
- **Chatbot in Rocket.Chat (`chatbot-webhook.e2e-spec.ts`):** the same fooled model through `POST /chatbot/webhook`
  with the reply client replaced: wrong or missing secret 401 and no reply, a user token is not enough, empty
  `CHATBOT_WEBHOOK_TOKEN` 503, an unknown or inactive chat user gets the "contact HR" reply and the model is never
  called, employee / manager / HR scopes as above, the reply goes to the same `channel_id` as the chatbot, a repeated
  message_id is answered once, the chatbot's own and bot messages are ignored, and the 200 comes back while the
  model is still thinking.

---

## ⚡ Load test

### Method
- **Server:** the production build (`nest build` then `node dist/main.js`), no watch mode, on
  `hrms_test`, with only `THROTTLE_DISABLED=true` (no other change).
- **Data:** `npm run test:load:seed` builds the database from the migrations and then: 200 users
  (5 HR, 15 managers, 180 employees) in 8 departments with a reporting structure, ~4300 attendance records, 1000 requests, 150 tasks,
  3000 notifications, 600 payslips, a review plan, 60 job applications, and bcrypt passwords at cost 10, as in production.
  In addition, 25000 "pool" accounts without an employee profile, used only by the check-in/check-out scenario (because each
  user can check in once a day); they do not affect any report.
- **Tokens:** signed directly with the server secret with a two hour lifetime, so a long run is not cut off; login
  itself has its own scenario.
- **Measurement:** for each scenario and each level (10, 50, 100, 200 concurrent connections): a 5 s warm-up that is discarded, then
  20 s of measurement. The time of every response is recorded to compute p50/p95/p99/max exactly, plus requests/second, the error rate
  (any response ≥ 400, connection error or timeout after 10 s), availability (1 − (5xx + connection errors) / all),
  the distribution of status codes, and a sample of error bodies.
- **Parameters:** `--levels --duration --warmup --scenarios --timeout --port` or the variables
  `LOAD_LEVELS ...`. The full results go to `load/results/raw/` (excluded from git), and the summary to
  `load/results/summary.md|csv|json`.

### Scenarios
| Name | Request |
|---|---|
| `login` | `POST /auth/login`, rotating over 200 users |
| `auth-me` | `GET /auth/me` |
| `attendance-list` | `GET /attendance?limit=20` (manager with the tree scope + HR) |
| `checkin-checkout` | `POST /attendance/check-in` then `check-out` with a new account in each cycle |
| `requests-list` | `GET /requests?limit=20` (every role) |
| `requests-create` | `POST /requests`, a one-day leave (balance check + approver notifications) |
| `notifications` | `GET /notifications?limit=20` |
| `dashboard` | `GET /reports/dashboard` (manager + HR) |
| `payroll-me` | `GET /payroll/me` |
| `mixed` | A realistic mix (a fixed weighted sequence of 100 requests per connection): notifications 20%, requests 15%, me 10%, org chart 10%, balance 10%, payroll 10%, attendance/team list 8%, tasks 7%, new leave request 5%, dashboard 5% |

### Results

**Machine:** Intel Core i5-13420H (8 cores / 12 threads), 15.6 GB RAM, Windows 11, Node 24.21,
MySQL 8.0.46 in Docker (tmpfs). The load generator, the server and the database are **on the same machine**, so the numbers
are lower than in an environment where each runs on its own machine. Full details in [Reproducing the results](#-reproducing-the-results).

One full run on 18 December 2026 (`npm run test:load`, default thread pool of 4): 20 s of measurement after a 5 s warm-up
for each scenario and level. The full table (p50/p99/max/status codes for every case): [`load/results/summary.md`](../load/results/summary.md).

**p95 in milliseconds by number of concurrent users**

| Scenario | 10 | 50 | 100 | 200 |
|---|---:|---:|---:|---:|
| `login` | 148 | 679 | 1,613 | **4,271** |
| `auth-me` | 10 | 46 | 102 | 252 |
| `attendance-list` | 29 | 125 | 261 | 651 |
| `checkin-checkout` | 42 | 143 | 344 | 716 |
| `requests-list` | 27 | 122 | 238 | 468 |
| `requests-create` | 67 | 223 | 657 | 1,210 |
| `notifications` | 19 | 82 | 136 | 280 |
| `dashboard` | 50 | 186 | 386 | 751 |
| `payroll-me` | 14 | 60 | 128 | 250 |
| `mixed` | 34 | 196 | 323 | 473 |

**Requests/second**

| Scenario | 10 | 50 | 100 | 200 |
|---|---:|---:|---:|---:|
| `login` | 76.9 | 75 | 73 | 67.2 |
| `auth-me` | 1,611.2 | 1,669.8 | 1,473.5 | 1,232.9 |
| `attendance-list` | 493.6 | 547.5 | 535.8 | 468.7 |
| `checkin-checkout` | 383.8 | 468 | 422.5 | 373 |
| `requests-list` | 609.1 | 655.2 | 695.5 | 739.9 |
| `requests-create` | 229 | 272.5 | 210 | 230 |
| `notifications` | 838.8 | 890.9 | 1,103.1 | 978.9 |
| `dashboard` | 328 | 381.4 | 366.3 | 364.8 |
| `payroll-me` | 1,134.4 | 1,259.5 | 1,193.1 | 1,126 |
| `mixed` | 635.4 | 595.8 | 635.7 | 686.9 |

There is no error of any kind (no 4xx, no 5xx, no timeout) in any of the 40 runs: availability is 100% everywhere.

**Login with 4 and 12 libuv threads** (`UV_THREADPOOL_SIZE`; the 12-thread run is `--scenarios=login` on the same data, just before the full run)

| Users | Req/s (4) | p95 ms (4) | Req/s (12) | p95 ms (12) |
|---:|---:|---:|---:|---:|
| 10 | 76.9 | 148 | 155.1 | 76 |
| 50 | 75 | 679 | 180.8 | 363 |
| 100 | 73 | 1,613 | 174.1 | 723 |
| 200 | 67.2 | **4,271** | 166.5 | 1,413 |

**Stress: 500 concurrent users** (`npm run test:stress`, data reseeded before each run; the committed
[`load/results/stress-500.md`](../load/results/stress-500.md) is the 12-thread run)

| Scenario | Req/s (4) | p95 ms (4) | Availability (4) | Req/s (12) | p95 ms (12) | Availability (12) |
|---|---:|---:|---:|---:|---:|---:|
| `login` | 41 | **9,489** | **77.93%** (232 timeouts) | 155 | **4,556** | 100% |
| `auth-me` | 1,277.6 | 563 | 100% | 1,266.5 | 559 | 100% |
| `checkin-checkout` | 402 | 1,672 | 100% | 350 | 1,893 | 100% |
| `requests-list` | 511.5 | 1,593 | 100% | 600.1 | 1,363 | 100% |
| `notifications` | 1,061.2 | 691 | 100% | 1,112.3 | 566 | 100% |
| `dashboard` | 311.9 | 2,035 | 100% | 311 | 1,940 | 100% |
| `mixed` | 715.1 | 1,260 | 100% | 555.7 | 1,689 | 100% |

After both stress runs the server was still running and answered a login with 200 (1,032 ms with 4 threads, 459 ms with 12).
No 5xx response appeared in any load or stress run.

### Comparison with the non-functional requirements

The targets in the project report: **50 to 150 concurrent users**, and the main pages within
**2 to 4 seconds**. No availability target is given as a number, so **99%** was used as a working limit, to be reviewed with the report.
The verdict here is on p95 (95% of the requests are faster than it), which is stricter than the average.

| Item | 50 users | 100 users | 150 (inferred) | 200 (above the target) | 500 (stress) |
|---|---|---|---|---|---|
| Main pages (lists, notifications, payroll, dashboard, realistic mix) | ✅ under 0.2 s | ✅ under 0.4 s | ✅ between the 100 and 200 values | ✅ under 0.8 s | ✅ under 2.1 s |
| Login, 4 threads (default) | ✅ 0.7 s | ✅ 1.6 s | ✅ between 1.6 and 4.3 s | ❌ 4.3 s | ❌ 9.5 s, 22% timed out |
| Login, 12 threads | ✅ 0.4 s | ✅ 0.7 s | ✅ | ✅ 1.4 s | ❌ 4.6 s (no errors) |
| Write operations (new request, check-in/check-out) | ✅ | ✅ | ✅ | ✅ (new request 1.2 s) | ✅ (check-in/out 1.9 s) |
| Availability (≥ 99%) | ✅ 100% | ✅ 100% | ✅ | ✅ 100% | ✅ except login with 4 threads (77.9%) |

**Conclusion:**
- ✅ **Met** for every main page within 50–150 users, and up to 500, with a wide margin (under the
  lower bound of 2 s even at 500 users). 150 was not measured directly because the required levels are 10/50/100/200, but it lies between
  two values that are both within the target.
- ✅ **Login is within the target up to 150 users** with the default settings, and goes just over 4 s at 200.
  bcrypt at cost 10 runs in libuv's thread pool (4 threads by default), so login saturates at ~75 logins/second however much
  demand grows. With `UV_THREADPOOL_SIZE=12` (one thread per logical core of this machine) it reaches ~170 logins/second and
  stays under 1.5 s at 200 users; at 500 users it is just over 4 s but without a single error. The setting is not part of the
  code; it is an environment variable of the deployment.
- **Capacity note:** the number of requests/second stays roughly flat for each scenario however many users there are, so the
  response time grows linearly with concurrency. The likely cause is a single Node instance with TypeORM's default pool of 10
  MySQL connections, plus sharing the machine with the load generator. This was not measured in isolation.
- **Compared with the earlier run** in the project report, every scenario is faster on the same machine (for example login at
  200 users with 4 threads: 4.4 → 67 requests/second, and no more timeouts). The cause was not investigated; only the latest
  numbers are kept here, and the earlier ones should be replaced in the report.

---

## 🐞 Bugs and gaps found

Issues 1 to 21 were found by the first version of the suite and are fixed; each one is still covered by the test that
found it. Issues 22 to 25 were found by the security suite and fixed on 19 December 2026 (branch `fix/security-findings`):
their `it.failing` tests are now normal tests, and each fix has its own unit tests.

| # | Problem | Location | Reproduction | Test |
|---:|---|---|---|---|
| 1 | **FIXED** · Deleting any task that has an assignee returns **500**: the foreign key `assigned_tasks.task_id` has no `ON DELETE CASCADE` and the service deletes only the task row | `src/modules/tasks/tasks.service.ts:209` · `src/database/migrations/1789392954557-CreateTasksTables.ts:11` | A manager creates a task → `DELETE /tasks/:id` → 500 | `tasks.e2e` · `constraints.int` |
| 2 | **FIXED** · **A second payslip for the same month** if another day of the month is sent, and a second loan installment is deducted: the check and the unique constraint compare the full date | `src/modules/payroll/payroll.service.ts:89` · `dto/generate-payroll.dto.ts:10` · `migrations/1793560000000-AddDataIntegrityConstraints.ts:14` | `POST /payroll/generate {salary_month:"2026-02-01"}` then `"2026-02-15"` → 201 twice | `loans-payroll.e2e` · `constraints.int` |
| 3 | **FIXED** · **Manager report scope leak:** the scope = the departments of their team, not their reporting line, so they see department peers who report to another manager (attendance, balances, reviews, tasks, dashboard) | `src/modules/reports/report-scope.guard.ts:56-67` | The Engineering manager asks for `/reports/attendance` → `sameDeptPeer` appears | `reports.e2e` · `reports.int` |
| 4 | **FIXED** · **A manager without a team sees the whole department:** the manager's subtree contains the manager themself, so their department becomes a scope, and the "No employees report to you" branch is never reached by any manager who has a department | `src/modules/reports/report-scope.guard.ts:56-67` | A manager with no reports in Sales → `/reports/attendance` → 200 with Sales data | `reports.e2e` |
| 5 | **FIXED** · **A manager can assign anyone:** no scope check on the assignees when a task is created | `src/modules/tasks/tasks.service.ts:33` | Manager → `POST /tasks` for an employee from another department → 201 | `tasks.e2e` |
| 6 | **FIXED** · **A review with status `pending`** is accepted: the request stays pending but `reviewed_by` is recorded | `src/modules/requests/dto/review-request.dto.ts:5` | `PUT /requests/:id/review {status:"pending"}` → 200 | `leave.e2e` · `requests.service.spec` |
| 7 | **FIXED** · `?year=abc` reaches the query as `NaN` → **500** | `src/modules/leave-balances/leave-balances.controller.ts:36,61` | `GET /leave-balances/me?year=abc` → 500 | `leave.e2e` · `leave-balances.controller.spec` |
| 8 | **FIXED** · Deleting a department in use → **500** instead of 409 | `src/modules/departments/departments.service.ts:69` | `DELETE /departments/:id` for a department with employees → 500 | `cross-cutting.e2e` · `constraints.int` |
| 9 | **FIXED** · A missing `department_id` when creating an employee → **500** instead of 400/404 | `src/modules/employees/employees.service.ts:74` | `POST /employees {..., department_id: 999999}` → 500 | `employees.e2e` · `constraints.int` |
| 10 | **FIXED** · A duplicate or missing assignee → **500** (the composite / foreign key) | `src/modules/tasks/dto/create-task.dto.ts:31` · `tasks.service.ts:46` | `POST /tasks {assigned_user_ids:[7,7]}` or `[999999]` → 500 | `tasks.e2e` |
| 11 | **FIXED** · Deleting a payslip that consumed an installment → **500** (the foreign key `loan_repayments.payroll_id` has no delete rule, and the installment stays "paid") | `src/modules/payroll/payroll.service.ts:304` · `migrations/1790963876381-CreateLoanRepaymentsTable.ts:9` | Generate payroll for an employee with a loan → `DELETE /payroll/:id` → 500 | `loans-payroll.e2e` |
| 12 | **FIXED** · Two concurrent check-ins: the unique constraint blocks the second row but the error comes back as **500** instead of 400 | `src/modules/attendance/attendance.service.ts:33-37` | Two `POST /attendance/check-in` requests at the same moment | `attendance-pagination.int` |
| 13 | **FIXED** · Notifications are ordered without a tie-breaker column (`created_at` only): `createMany` rows share the time, so they repeat/disappear between pages (22 unique out of 25) | `src/modules/notifications/notifications.service.ts:91` | 25 notifications in one insert, then paging with `limit=10` | `attendance-pagination.int` |
| 14 | **FIXED** · The task status label `to-do` is not translated (the key is `todo`), so the raw value shows in the notification | `src/modules/notifications/listeners/tasks.listener.ts:9` | Moving a task back to `to-do` | `listeners.spec` |
| 15 | **FIXED** · The new request notification goes to the **department** manager while only the **reporting line** manager may review: someone who will get a 403 may be notified while the person entitled is not | `src/modules/notifications/recipients.service.ts:48` | `sameDeptPeer` submits a request → the notification goes to `manager`, not to `otherManager` | `events.int` |
| 16 | **FIXED** · A deactivated employee stays in the org chart (the list, the tree, the number of reports) | `src/modules/org-chart/org-chart.service.ts:32,40` | Soft delete, then `GET /org-chart/list?managerId=` | `org-and-soft-delete.int` |
| 17 | **FIXED** · **An employee cannot see their own attendance:** both read routes are manager/HR only, although `canViewEmployeeAttendance` allows the record owner (and a "My attendance" screen exists in the design) | `src/modules/attendance/attendance.controller.ts:34,44` | Employee → `GET /attendance/employee/<their own id>` → 403 | `attendance.e2e` |
| 18 | **FIXED** · The access token of a deactivated account stays valid for up to 30 seconds (the `JwtStrategy` cache) | `src/modules/auth/jwt.strategy.ts:16` | Soft delete, then `GET /auth/me` with the same token → 200 | `employees.e2e` · `jwt.strategy.spec` |
| 19 | **FIXED** · A valid PDF CV with an invalid form stays in `uploads/` forever (multer saves before validation) | `src/modules/recruitment/recruitment.controller.ts:46` | `POST /recruitment/apply` with a PDF and a wrong email → 400 and the file stays | `recruitment.e2e` |
| 20 | **FIXED** · A **cancelled** task past its due date counts as "overdue" in the tasks report and the dashboard | `src/modules/reports/services/tasks-report.service.ts:45` · `dashboard.service.ts:240` | A cancelled task with a past due date and a rate < 100 | `reports.int` |
| 21 | **FIXED** · **Entities drifting from the migrations:** hand-written constraints (attendance and payslip uniqueness, the token hash and its key, `reports_to`, the report indexes) are not declared in the entities; the first `migration:generate` would generate commands to drop them | `src/modules/*/*.entity.ts` | `dataSource.driver.createSchemaBuilder().log()` gives 17 commands | `schema.int` |
| 22 | **FIXED** · **User enumeration through a deactivated account:** the status was checked before the password, so "Account is inactive" came back for any password and told that the email belonged to a former employee. The password is now checked first; only a correct password on an inactive account gets "Account is inactive". The unit test that described the old order was renamed to `auth.tokens.spec` › rejects an inactive account only after the password is correct | `src/modules/auth/auth.service.ts:61` | `POST /auth/login` with the email of a deactivated account and any password → 401 "Account is inactive" (now: "Invalid email or password") | `security.e2e` · `auth.tokens.spec` |
| 23 | **FIXED** · **User enumeration through the response time:** an unknown email returned before `bcrypt.compare`, a known one always paid for the hash (tens of milliseconds at cost 10). Every attempt now runs one comparison; an unknown email is compared against a dummy hash of cost 10 created once | `src/modules/auth/auth.service.ts:46` | Median of 9 logins: unknown email a few ms, known email with a wrong password tens of ms (now: about 76 ms for both) | `security.e2e` · `auth.tokens.spec` |
| 24 | **FIXED** · A correctly signed token for a user that does not exist got **404** "User #id not found" instead of 401: `JwtStrategy.validate` expected `findById` to return null but it throws `NotFoundException`. The strategy now turns that exception into 401 "Account is inactive or does not exist"; `findById` and the cache are unchanged | `src/modules/auth/jwt.strategy.ts:69` | A token with `sub: 999999` signed with `JWT_SECRET` → `GET /auth/me` → 404 (now: 401) | `security.e2e` · `jwt.strategy.spec` |
| 25 | **FIXED** · A JSON body over the 100 kB parser limit got **500** instead of 413: `HttpExceptionFilter` turned body-parser's `PayloadTooLargeError` into a 500 and logged it as a server error. A non-`HttpException` error that carries a numeric 4xx `status` or `statusCode` now keeps it, with the generic status text as the message and a warn log; anything else is still a 500 with an error log | `src/common/filters/http-exception.filter.ts:26,65` | `POST /auth/login` with a 200 kB password → 500 (now: 413 "Payload Too Large") | `security.e2e` · `http-exception.filter.spec` |

### Design notes (not necessarily bugs)
- The attendance report counts `absent` from the records, but absence is never stored (it is derived in payroll),
  so the absence column and the attendance rate in the report do not reflect the real absence.
- `decimal` columns come back as strings (`"2800.00"`), and the payroll generation response is mixed: `basic_salary` and
  `net_salary` are numbers while `bonuses` and `deductions` are strings.
- `GET /payroll/me` returns 404 for an employee without payslips instead of an empty list.
- A leave that crosses New Year is deducted entirely from the starting year's balance, and weekend days count as leave.
- `review_notes` in `ReviewRequestDto` is accepted but not saved.
- Reviews rely on "the department manager" while requests, attendance and tasks rely on "the reporting line".
- The old `test:e2e` script never worked (loading `@nestjs/schedule` as ESM), and the old test
  expected a response without the wrapper. It was fixed in the harness without changing the code.

---

## 🔧 Why Node 24.9+ and `--experimental-vm-modules`

`@nestjs/schedule@12` is an ESM-only package. Jest loads it through `require(esm)` in its own VM,
which needs `vm.SourceTextModule` (available with `--experimental-vm-modules`) and support for
`hasAsyncGraph` (Node ≥ 24.9). So every Jest script goes through
`node --experimental-vm-modules node_modules/jest/bin/jest.js`, and CI uses Node 24.

---

## 🔁 CI

`.github/workflows/ci.yml`:
- **build:** Node 24 → `npm ci` → build → ESLint (`src`, `test`, `load`) → `tsc --noEmit`
  (including the test files) → `npm run test:cov`.
- **database-tests:** a `mysql:8.0` service on 3307 → `npm run test:integration` →
  `npm run test:e2e`. No SMTP, no Rocket.Chat and no Chromium (the PDF test skips itself).
- The load test does not run in CI (it needs a stable machine and a long time, and its results are compared by hand).

---

## 🕳️ What is not covered, and why

- **WebSocket over the network:** the gateway is unit tested (authentication, rooms, sending), and the pushes
  are recorded in the integration tests, but there is no test with a real socket.io client; `scripts/ws-test.js` stays manual.
- **Real Rocket.Chat and real SMTP:** deliberately forbidden; the contract is tested through the fake (and
  `RocketChatService` itself is unit tested with a fake `fetch`).
- **The cron jobs themselves:** the `TokenCleanupService` and `InterviewReminderService` functions are tested
  directly, not the cron scheduling.
- **The original seed file and `scripts/*.js`:** manual development tools, out of scope.
- **PDF in CI:** there is no Chromium there; it is tested locally, and the generated HTML is unit tested.
- **Loads above 200, or spreading the load over several machines:** out of scope for this machine.

---

## 🔬 Reproducing the results

The Unit, Integration and E2E suite and test numbers in this file come from one run on **21 December 2026** (the coverage
figures from the run of **19 December 2026**), and the load and stress
numbers from one run on **18 December 2026** (not repeated after the security fixes, which do not change the work
of a successful login). Both were made in the order below on the machine described here, from a test database started empty.

### Software versions

| Software | Version | Where it is pinned |
|---|---|---|
| Node.js | 24.21.0 (npm 11.19.0) | CI uses Node 24; 24.9 or newer is required (see 🔧) |
| MySQL (test database) | 8.0.46, image `mysql:8.0` (digest `sha256:7dcddc01f13bab2f15cde676d44d01f61fc9f99fe7785e86196dfc07d358ae2b`) | `docker-compose.test.yml` |
| Docker | Docker Desktop 4.80.0, Engine 29.6.1, Compose v5.1.4, WSL 2 backend | — |
| autocannon | 8.0.0 | `package-lock.json` |
| Jest / ts-jest / supertest | 30.5.1 / 29.4.12 / 7.2.2 | `package-lock.json` |
| TypeScript / NestJS | 5.9.3 / 11.2.3 | `package-lock.json` |

### Test machine

| Item | Value |
|---|---|
| CPU | 13th Gen Intel Core i5-13420H, 8 cores / 12 threads |
| Memory | 15.6 GB (the Docker VM sees 12 CPUs and 7.6 GB) |
| OS | Windows 11 Home (build 26300) |
| Layout | The load generator, the API server and MySQL all run on this one machine; MySQL keeps its data in tmpfs |

No other test or build was running during the load and stress runs (the idle development containers `hrms_mysql` and `hrms_phpmyadmin` were up).

### Step by step from a fresh clone

```bash
git clone <repository> && cd backend
npm ci                                  # exact versions from package-lock.json
cp .env.test.example .env.test          # test-only values; .env is never read by the tests

# Clean test database: the container keeps its data in tmpfs, so down + up starts empty
npm run test:db:down
npm run test:db:up                      # mysql:8.0 on port 3307, waits for the health check

# 1. Unit (no database)
npm test                                # 88 suites, 1247 tests
npm run test:cov                        # same tests, coverage of all of src  -> coverage/
npm run coverage:folders                # per-folder table of coverage/
npm run test:cov:logic                  # same tests, logic files only        -> coverage/logic/
npm run coverage:folders -- coverage/logic

# 2. Integration and 3. E2E (each one drops hrms_test and rebuilds it from the 29 migrations first)
npm run test:integration                # 8 suites, 96 tests
npm run test:e2e                        # 17 suites, 742 tests

# Optional: which controller handlers the E2E layer calls
npm run test:e2e -- --coverage --collectCoverageFrom='src/**/*.ts' --coverageDirectory=coverage/e2e

# 4. Load (builds dist, then starts node dist/main.js on port 3999)
npm run test:load:seed
UV_THREADPOOL_SIZE=12 npm run test:load -- --scenarios=login   # login only, 12 threads (comparison)
npm run test:load                                            # every scenario, default 4 threads

# 5. Stress, once with each thread pool size; seed again before each run so both start from the same data
npm run test:stress:seed && npm run test:stress
npm run test:stress:seed && UV_THREADPOOL_SIZE=12 npm run test:stress

npm run test:db:down
```

On Windows, run the commands in Git Bash (or set `UV_THREADPOOL_SIZE` with `$env:UV_THREADPOOL_SIZE=12` in PowerShell).
The full load run rewrites `load/results/summary.*`, so run the login-only comparison **before** it, as above;
every run also keeps its full result in `load/results/raw/`.

### How the data is built

| Layer | Data | Source |
|---|---|---|
| Unit | No database: repository stubs and in-memory tables | `test/support/unit.ts`, inside each spec |
| Integration | The tables are emptied before each test, then each test builds what it needs | `test/support/factories.ts` (passwords bcrypt cost 4) |
| E2E | Each file empties the tables once and builds the shared org chart (7 people, 2 departments) plus its own data in `beforeAll` | `test/support/factories.ts` → `org()` |
| Load | 200 users (5 HR, 15 managers, 180 employees) in 8 departments with a reporting structure, 4312 attendance rows, 1000 requests, 150 tasks, 3000 notifications, 600 payslips, a review plan, 60 applications, and 25000 pool accounts for check-in/check-out; passwords bcrypt cost 10 as in production | `load/seed.ts` (`npm run test:load:seed`) |
| Stress | The same with 650 users (10 HR, 40 managers, 600 employees) and 40000 pool accounts, so every one of the 500 connections has its own user | `load/seed.ts --stress` (`npm run test:stress:seed`) |

Both seeds first rebuild `hrms_test` from the migrations, and refuse any database whose name does not end in `_test`.

### Load parameters

| Parameter | Load | Stress | How to change it |
|---|---|---|---|
| Concurrent connections | 10, 50, 100, 200 (one run per level) | 500 | `--levels=` / `LOAD_LEVELS` |
| Warm-up (discarded) | 5 s per run | 5 s | `--warmup=` / `LOAD_WARMUP` |
| Measured duration | 20 s per run | 20 s | `--duration=` / `LOAD_DURATION` |
| Request timeout (counts as an error) | 10 s | 10 s | `--timeout=` |
| Scenarios | all 10 | `login`, `auth-me`, `requests-list`, `checkin-checkout`, `notifications`, `dashboard`, `mixed` | `--scenarios=` |
| Server | `node dist/main.js`, port 3999, `THROTTLE_DISABLED=true`, nothing else changed | same | `--port=` |
| libuv thread pool | default **4**; login and stress also measured with **12** | 4 and 12 | `UV_THREADPOOL_SIZE` in the environment of `npm run test:load` / `test:stress` (passed on to the server) |

`UV_THREADPOOL_SIZE` matters for login only: bcrypt runs in libuv's thread pool, so with 4 threads at most 4 hashes
are computed at the same time. The other scenarios do not hash and are not affected by it.

### Where each figure comes from

| Figure | Command | Output |
|---|---|---|
| Unit, Integration and E2E suites/tests/time (📊) | `npm test`, `npm run test:integration`, `npm run test:e2e` | the `Test Suites`, `Tests` and `Time` lines at the end of each run |
| Coverage, current config (📈) | `npm run test:cov` + `npm run coverage:folders` | the `All files` row of the text report; `coverage/coverage-final.json` for the per-folder table |
| Coverage, logic only (📈) | `npm run test:cov:logic` + `npm run coverage:folders -- coverage/logic` | the coverage summary printed at the end; `coverage/logic/coverage-final.json` |
| Controller handlers called by E2E (📈) | the optional E2E coverage command above | `coverage/e2e/coverage-final.json` |
| Load p95 and requests/second (⚡) | `npm run test:load` | `load/results/summary.md` (also `.csv`, `.json`) |
| Login with 12 threads (⚡) | `UV_THREADPOOL_SIZE=12 npm run test:load -- --scenarios=login` | the console table and `load/results/raw/run-<time>.json` of that run |
| Stress at 500 users (⚡) | `npm run test:stress` (4 and 12 threads) | `load/results/stress-500.md` / `.json` (the committed file is the 12-thread run); `load/results/raw/stress-<time>.json` for each run |
| Security findings (🐞, `SECURITY_TESTING.md`) | `npm run test:e2e -- security` | the four finding tests (S-28, S-36, S-37, S-38) pass as normal tests now that the findings are fixed |
| Use case coverage (`TRACEABILITY.md`) | all of the above | the test names in the matrix |
