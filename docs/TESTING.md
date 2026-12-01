# 🧪 Testing — NexusHR Backend

This file explains the whole testing setup: four layers (Unit · Integration · E2E · Load),
how to run each layer, how the environment is isolated from the development database, the data building tools,
the conventions followed, the coverage numbers, the load test results, and the bugs the tests found.

---

## 📊 At a glance

| Layer | Tool | Folder | Suites | Tests | Approximate time | Command |
|---|---|---|---:|---:|---|---|
| Unit | Jest + ts-jest | `src/**/*.spec.ts` | 67 | 887 | ~25 s | `npm test` |
| Integration (real MySQL) | Jest + Nest TestingModule | `test/integration` | 8 | 91 | ~70 s | `npm run test:integration` |
| E2E (full HTTP) | Jest + supertest | `test/e2e` | 14 | 608 | ~100 s | `npm run test:e2e` |
| Load | autocannon | `load/` | 10 scenarios × 4 levels | — | ~20 min | `npm run test:load` |

- `npm run test:all` runs the first three layers one after the other.
- `npm run test:cov` runs the Unit layer with a coverage report in `coverage/`.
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
npm run test:cov              # Unit + coverage report
npm run test:integration      # drops hrms_test, rebuilds it from every migration, then tests
npm run test:e2e              # the whole application over HTTP
npm run test:all              # all three

# 4. Load test (builds dist, then runs node dist/main.js)
npm run test:load:seed        # ~200 users and related data in hrms_test
npm run test:load             # every scenario at 10/50/100/200 concurrent users
npm run test:load -- --levels=10,50 --duration=10 --warmup=3 --scenarios=login,mixed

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
src/**/*.spec.ts               Unit
test/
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
├── e2e/                       *.e2e-spec.ts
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
  (for example `users.rules.spec.ts` next to the original `users.service.spec.ts`).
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

`npm run test:cov`, line numbers:

| Scope | Before | After |
|---|---:|---:|
| `src/modules` + `src/common` | 19.29% (756 / 3919) | **95.08%** (3726 / 3919) |
| All of `src` (including migrations, main and seed) | 17.83% | 88.66% |
| Statements / Branches / Functions (all of `src`) | 18% / 18% / 16% | 89% / 83% / 68% |

What remains uncovered in the Unit layer is the bodies of the controller methods (one delegation line per route)
and the module files: these are actually tested in E2E (every route is called in the permission matrix).
Functions are lower because the DTO and entity decorators count as functions that are never called.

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
  controller and compares it with `test/support/route-policy.ts` (99 routes); any new route without a permission
  decision fails the test.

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
- **Permission matrix:** 99 routes × (anonymous, employee, manager, HR) = 396 cases from one table:
  401 / 403 / allowed, and no 500 on any allowed request.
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
- **Rate limiting (the only file with the throttler enabled):** 5 login attempts/minute then 429 in the
  unified error shape with `Retry-After`, 10 refreshes/minute, 3 job applications/hour, 120 requests/minute by default.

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
are lower than in an environment where each runs on its own machine.

The full run: 20 s of measurement after a 5 s warm-up for each level. The `checkin-checkout` and `mixed` scenarios
were measured again after fixing two bugs in the measuring tool itself (`--merge`); the rest come from the full run.
The full table (p50/p99/max/status codes for every case): [`load/results/summary.md`](../load/results/summary.md).

**p95 in milliseconds by number of concurrent users**

| Scenario | 10 | 50 | 100 | 200 |
|---|---:|---:|---:|---:|
| `login` | 556 | 2,646 | **5,455** | **9,949** |
| `auth-me` | 46 | 177 | 329 | 565 |
| `attendance-list` | 83 | 435 | 700 | 1,386 |
| `checkin-checkout` | 73 | 264 | 592 | 884 |
| `requests-list` | 70 | 344 | 705 | 1,532 |
| `requests-create` | 134 | 553 | 1,147 | 2,553 |
| `notifications` | 49 | 212 | 417 | 656 |
| `dashboard` | 72 | 353 | 644 | 1,242 |
| `payroll-me` | 46 | 219 | 394 | 617 |
| `mixed` | 62 | 274 | 527 | 965 |

**Requests/second (and the error rate, if any)**

| Scenario | 10 | 50 | 100 | 200 |
|---|---:|---:|---:|---:|
| `login` | 27.8 | 25.9 | 33 | 4.4 (73.1% timeout) |
| `auth-me` | 415.7 | 460.5 | 478.2 | 476.4 |
| `attendance-list` | 200.2 | 184.4 | 192.8 | 176.2 |
| `checkin-checkout` | 217.4 | 255 | 241.1 | 272.3 |
| `requests-list` | 240.7 | 227.5 | 234.4 | 232.3 |
| `requests-create` | 107.5 | 111.2 | 110 | 98.6 |
| `notifications` | 365.9 | 368 | 356.5 | 468.4 |
| `dashboard` | 208.5 | 195.9 | 197.2 | 191.2 |
| `payroll-me` | 407.4 | 394.3 | 397.5 | 415.2 |
| `mixed` | 370.7 | 414.4 | 354.5 | 371.8 |

There is no 5xx response in any run; the only errors are the 10 second timeouts in `login` at 200 users.

### Comparison with the non-functional requirements

The targets in the project report: **50 to 150 concurrent users**, and the main pages within
**2 to 4 seconds**. No availability target is given as a number, so **99%** was used as a working limit, to be reviewed with the report.
The verdict here is on p95 (95% of the requests are faster than it), which is stricter than the average.

| Item | 50 users | 100 users | 150 (inferred) | 200 (above the target) |
|---|---|---|---|---|
| Main pages (lists, notifications, payroll, dashboard, realistic mix) | ✅ under 0.5 s | ✅ under 0.75 s | ✅ between the 100 and 200 values | ✅ under 1.6 s |
| Login | ✅ 2.6 s (within 2–4) | ❌ 5.5 s | ❌ | ❌ 73% timed out |
| Write operations (new request, check-in/check-out) | ✅ | ✅ | ✅ | ✅ (new request 2.6 s) |
| Availability (≥ 99%) | ✅ 100% | ✅ 100% | ✅ | ✅ except login 26.9% |

**Conclusion:**
- ✅ **Met** for every main page within 50–150 users, and up to 200, with a wide margin (under the
  lower bound of 2 s). 150 was not measured directly because the required levels are 10/50/100/200, but it lies between
  two values that are both within the target.
- ❌ **Not met: concurrent login above ~50 users.** bcrypt at cost 10 runs in
  libuv's thread pool (4 threads by default), so it saturates at ~30 logins/second however much
  demand grows. The "every employee logs in at 8 in the morning" scenario (100+ logins at the same moment) goes over 4 seconds.
  Login happens once per session (refresh does not use bcrypt), but the morning peak is realistic.
  Possible solutions that were not applied (out of the task's scope): raising `UV_THREADPOOL_SIZE`, running several instances
  (cluster/PM2), or measuring the effect of a lower cost.
- **Capacity note:** the number of requests/second stays roughly flat (~200–480) however many users there are, so the
  response time grows linearly with concurrency. The likely cause is a single Node instance with TypeORM's default pool of 10
  MySQL connections, plus sharing the machine with the load generator. This was not measured in isolation.

---

## 🐞 Bugs and gaps found

None of them was fixed; each one is pinned by an `it.failing` test (or a test that documents the current behavior).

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
