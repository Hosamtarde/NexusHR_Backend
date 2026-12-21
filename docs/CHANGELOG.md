# Changelog — HRMS Backend

This file records every change or addition to the code after the first eight modules were merged.
Each unit of work has a section that explains what changed, why, and what was not done.

---

## [main] Unified pagination — 2026-09-28


### Goal
Every endpoint that returns a list returned every row with no limit. The first non-functional requirement
in the document asks for fast performance with many users, which is not possible without pagination.

### New files
| File | Role |
|---|---|
| `common/dto/pagination.dto.ts` | `page` and `limit` with validation: `@Min(1)` and `@Max(100)` |
| `common/interfaces/paginated-result.interface.ts` | The unified response shape, generic |
| `common/helpers/pagination.helper.ts` | A function that builds the response and computes `totalPages` |

### Changed files
Nine endpoints in six modules: Departments · Employees · Attendance (two) ·
Requests · Recruitment · Tasks · Payroll (two).
Each one: `find` → `findAndCount` with `skip`, `take` and `order`.

### Database changes
None.

### Decisions and reasons

**1. `ORDER BY` is mandatory with every pagination.**
Without an explicit order, MySQL does not have to return the rows in the same order in every query, so
rows repeat across pages and others disappear. Every query is ordered on a unique column or a unique combination.
For attendance the combination (`attendance_date`, `user_id`) is used, because it is unique since
the same employee cannot check in twice on the same day.

**2. `@Max(100)` on `limit`.**
Without it any user could send `limit=999999` and bypass the pagination entirely.

**3. Slicing in SQL, not in memory.**
In `TasksService`, the employee path reads from `assigned_tasks` and then extracts the tasks with `map`.
`skip` and `take` are put in the query itself, not after the `map`; otherwise every row is pulled
into memory first and the pagination becomes cosmetic, with no benefit for the database.

### Bug fixed
`AttendanceService.findByEmployee` and `PayrollService.findByEmployee` threw
`404` when `records.length === 0`. With pagination that is wrong: asking for page 5 of an employee
with 3 records gives an empty array while the employee **does** have records. The condition became `total === 0`.

### Testing
Tried on `/departments` with six cases in Postman: the default, page 1, page 2,
`limit=500` (rejected `400`), `page=abc` (rejected `400`), `pagee=2` (rejected `400` thanks to
`forbidNonWhitelisted`). All nine endpoints were tried successfully.

### Note
It has not yet been checked that the rows differ between pages on a large table, because the current database
has few rows. To be checked again when the demo data (seed) is built.

---

## [main] Structured logging — 2026-09-28

**Author:** Mohammed Tarade

### Goal
There was no trace of system events. When a problem happened in payroll or permissions there was no
way to know what happened, when, and who did it.

### Changed files
| File | Change |
|---|---|
| `seed.ts` | `console.log` → `Logger` with levels |
| `auth.service.ts` | Three failed login cases (`warn`) + a successful login (`log`) |
| `employees.service.ts` | Employee created + deactivated + duplicate email |
| `requests.service.ts` | Request reviewed + attempt to review again |
| `payroll.service.ts` | Salary generated + skip counter + summary of the bulk run |

### Database changes
None.

### Decisions and reasons

**1. The user's message differs from the internal log.**
When login fails the user sees `Invalid email or password` in both cases (unknown email
or wrong password), so an attacker cannot find out which emails are registered in the system
(user enumeration). The internal log does tell the two cases apart, because the administrator needs
the detail. Neither the password nor the token is ever logged.

**2. Log after the transaction commits, not inside it.**
In `EmployeesService.create` the log line comes after the transaction returns. If it were inside it
and the commit failed, the log line would stay written and become false: it would say an employee was created who does not exist.
An unreliable log is worse than no log.

### Bug fixed
`PayrollService.generate` had a `catch { continue; }` that swallowed errors silently. Failing
to generate ten payslips out of fifteen returned five payslips as if everything were fine. The `catch` now
logs the employee id and the error message, and a `skipped` counter and a final summary were added.

### Testing
A login with a wrong password and then a correct login were tried, and both lines appeared in the terminal at the
right level (`WARN` then `LOG`).

---

## [main] Activity logs — 2026-09-28

**Author:** Hosam Tarade

### Goal
The document lists "View Activity Logs" as an HR Admin function. There was no trace of who
changed or deleted data in the system.

### New files
| File | Role |
|---|---|
| `common/enums/enums.ts` | `ActivityAction`: create / update / delete |
| `modules/activity-logs/activity-log.entity.ts` | The table |
| `modules/activity-logs/activity-logs.service.ts` | `record` and `findAll` |
| `modules/activity-logs/activity-logs.controller.ts` | `GET /activity-logs`, HR only |
| `modules/activity-logs/activity-logs.module.ts` | Exports the service to the interceptor |
| `common/interceptors/activity-log.interceptor.ts` | Automatic logging |
| `migrations/...-CreateActivityLogsTable.ts` | Migration number 8 |

### Changed files
`app.module.ts`: the interceptor is enabled globally through `APP_INTERCEPTOR`.

### Database changes
New table `activity_logs`: `log_id` · `user_id` (nullable FK) · `action` (enum) ·
`entity` · `entity_id` · `method` · `path` · `created_at`.
A foreign key to `users` with `ON DELETE SET NULL`. No change to any existing table.

### Decisions and reasons

**1. `onDelete: SET NULL`, not `CASCADE`.**
With `CASCADE`, deleting a user deletes all of their log rows, so anyone could erase their traces by deleting their account, which
defeats the purpose of an audit log. With `SET NULL` the row stays with its path, method and date.

**2. The module is read-only.**
No `POST`, `PUT` or `DELETE`. A log that can be edited or deleted is worthless as evidence.

**3. `GET` requests are not logged.**
Logging every read would make the table bigger than the rest of the database within a week, for no benefit. The log
is for data changes only. This is done with an `actionByMethod` map that has no `GET`, so the
map itself is the filter.

**4. Failed operations are not logged.**
RxJS `tap()` is used, which runs only when the stream succeeds. Any exception thrown by the service
sends the stream down the error path, so the logging does not run. Deleting a missing employee (`404`) or
creating one with a duplicate email (`409`) is not logged.

**5. A failed log never fails the request.**
`record` is wrapped in `try/catch`, returns `void`, and is called with `void` without `await`.
The activity log matters, but not more than the operation itself: an employee's check-in must not fail
because the log table is broken.

**6. `tap()`, not `map()`.**
`map` changes the response, `tap` only observes it. Using `map` here would expose the shape of every response in the system
to accidental changes.

**7. Global registration through `APP_INTERCEPTOR`, not `app.useGlobalInterceptors`.**
The interceptor needs `ActivityLogsService` in its constructor. The second approach
requires creating the object by hand, so it does not support dependency injection. (The existing `ResponseInterceptor`
needs no dependency, so it stayed on the old approach.)

**8. `auth` routes are excluded.**
`POST /auth/login` was logged as a `create` on an `auth` entity with `user_id: null`:
logically wrong (nothing was created) and useless in practice (it is not known who logged in, because
the route has no `JwtAuthGuard`, so there is no `request.user`). Authentication events are already logged in
`AuthService`. So the split is: the activity log for data changes, the application log for authentication
events. The exclusion is by entity, not by path, so future `auth` routes are covered automatically.

### Testing
Four operations were run: `GET /departments` (not logged) · `POST /departments` (logged as
`create`) · `PUT /departments/2` (logged as `update` with `entity_id`) ·
`DELETE /departments/999` with `404` (not logged). Then the table was emptied and the test repeated after
excluding `auth`, and the result was a single row.

---

## Decision: not fixing the Authorize button in Swagger — 2026-09-28

The Authorize button in Swagger UI does not attach the token to the requests, so the protected endpoints return
`401` although the same token works in Postman. It was tried in a private window and after adding
`@ApiBearerAuth()`, without success.

**Decision:** no time is spent on fixing it. Swagger is used for documentation only, and Postman
for testing, which is a common split in real projects. The API documentation in Swagger is complete and correct
and works as a reference, which is its main purpose.

---

## [main] Completing missing functions and fixing validation gaps — 2026-09-29

**Author:** Hosam Tarade

### Goal
Reviewing the eight modules against the specification revealed two things: mandatory functions listed in
the document that were not implemented, and three gaps in the validation and permission layers. The most notable was that the employee
had no route to view their payslip, although "View Payroll" is a mandatory function for them.
This unit completes what was missing and closes the gaps.

### New files
| File | Role |
|---|---|
| `modules/users/dto/update-profile.dto.ts` | The fields a user may edit on themself |
| `modules/users/dto/change-password.dto.ts` | The current and the new password |
| `modules/recruitment/dto/update-application-status.dto.ts` | `status` with `@IsEnum` |
| `modules/payroll/dto/update-payroll.dto.ts` | `bonuses` and `deductions` only |
| `migrations/...-AddCancelledTaskStatus.ts` | Migration number 9 |
| `migrations/...-AddRequestTitle.ts` | Migration number 10 |

### Changed files
| File | Change |
|---|---|
| `users.controller.ts` · `users.service.ts` | Three routes for the personal account |
| `payroll.controller.ts` · `payroll.service.ts` | `findOne` · `update` · `remove` · `findMine` |
| `recruitment.controller.ts` · `recruitment.service.ts` | `findOne` · `remove` + replacing `@Body('status')` |
| `attendance.service.ts` | Lateness detection on check-in |
| `task.entity.ts` · `tasks.service.ts` | `cancelled` status |
| `request.entity.ts` · `create-request.dto.ts` | `request_title` field |
| App setup | Fixing the time zone |

### New endpoints
| Route | Access |
|---|---|
| `GET /users/me` · `PUT /users/me` · `PATCH /users/me/password` | The user on themself |
| `GET /payroll/me` | Employee, manager and HR |
| `GET /payroll/:id` · `PUT /payroll/:id` · `DELETE /payroll/:id` | HR only |
| `GET /recruitment/:id` · `DELETE /recruitment/:id` | HR only |

### Database changes
Migration 9: adds the `cancelled` value to the task status `enum`.
Migration 10: a nullable `request_title` column of type `varchar(150)` on the
`requests` table. No existing column is dropped or changed, so both migrations are safe for the existing
data.

### Decisions and reasons

**1. `@Body('status')` was replaced with a DTO.**
`PUT /recruitment/:id/status` read the field directly with `@Body('status')`. This
pattern extracts a raw value from the body and passes it on without going through the `ValidationPipe`, because
the pipe works on the class it is given, not on a single field. So any text value reached the
database and MySQL threw an obscure `500` instead of a clear `400`. With a DTO carrying `@IsEnum`
the response lists the allowed values, which is what the frontend needs to build the dropdown.
**The rule learned:** every field read from the request body goes through a DTO, without exception.

**2. `GET /payroll/me` reads the identity from the token, not from the path.**
The alternative, opening `GET /payroll/employee/:id` to the employee, means the employee changes
the number in the path and sees a colleague's payslip. Reading `user_id` from the token through
`@CurrentUser` makes bypassing the permission impossible by design rather than by a check, because there is
no user input to tamper with in the first place.

**3. `@Roles` on a method is used only to override, not to repeat.**
`PayrollController` is protected at class level with `@Roles(Role.HR_ADMIN)`. `@Roles` was not
repeated on the methods that are already protected, because `RolesGuard` uses
`getAllAndOverride([handler, class])`: the method setting **overrides** the class setting instead of
being added to it. Repeating it adds no protection and creates two sources of truth: changing the class permission
later would not apply to the repeated methods, and unexpected behavior would appear. `@Roles` was put on
`findMine` alone, where overriding is really the intent.

**4. `net_salary` is computed, not an input.**
`UpdatePayrollDto` accepts `bonuses` and `deductions` only. If the net were accepted as an input,
a payslip whose numbers do not add up could be saved (`1000 + 0 - 0 = 5000`). `basic_salary` is also excluded
because it comes from the employee profile, and changing it on the payslip would detach it from its source,
and so are `user_id` and `salary_month`, because they are the identity of the record, not its data.

**5. `decimal` columns are converted to numbers before every calculation.**
The MySQL driver returns `decimal` as strings, and the `+` operator with a string concatenates instead of adding. So without
`Number()`, `"5000.00" + 500` gives `"5000.00500"`. The conversion is applied to every operand
when the net is recomputed, consistent with what `generateForEmployee` already does.

**6. `!== undefined`, not truthiness, in partial updates.**
`if (dto.bonuses)` ignores the value `0` because it is `falsy`, so HR could not reset
a bonus entered by mistake. Checking for `undefined` tells "the field was not sent" apart from
"the field was sent with zero", which is the difference the whole partial update relies on.

**7. A `cancelled` status instead of deleting the task.**
Deleting erases the task and who it was assigned to, so it disappears from any later performance report. The new
status keeps the record and takes the task out of the active work lists at the same time.

**8. Fixing the time zone at application level.**
Attendance time and lateness were computed with the operating system settings, so the result differed between the
developer's machine and the server. The zone was fixed in the application, so time behaves the same in every
environment, which is a requirement for any logic based on a specific time, such as lateness detection.

**9. `request_title` is required for the `custom` type only.**
`@ValidateIf((o) => o.request_type === RequestType.CUSTOM)` is used, following the existing
validation pattern for the leave and loan fields, so the title is not required from request types
whose type already identifies them. The column was added as nullable in the database because the existing rows
do not have it, and the requirement is enforced in the validation layer, where it can be tied to the type.

**10. `@Get('me')` before `@Get(':id')` in the order of the methods.**
Nest matches routes in the order they are defined, so if `:id` came first it would catch the word `me`
and `ParseIntPipe` would try to turn it into a number and return `400` instead of the payslips. The order here is not
cosmetic, it is a correctness requirement.

### Bug fixed
Three:

**a.** `GET /payroll/me`: the employee had no route to view their payslip. Every payroll route
was limited to HR, including `GET /payroll/employee/:id`, so the "View Payroll" function
listed in the document was not implemented at all.

**b.** `PUT /recruitment/:id/status`: bypassed the validation layer (decision 1).

**c.** `PUT /users/me`: did not prevent sending a `role` field, so any employee could raise
their permission to `hr_admin` with a single request on their personal route. The field is not in the DTO,
and `forbidNonWhitelisted` rejects the request with `400`.

### Testing
The routes were tried with an employee account and an HR account in Postman, focusing on the rejection cases:

| Request | Account | Result |
|---|---|---|
| `PUT /users/me` with `{"role":"hr_admin"}` | Employee | `400`: privilege escalation prevented |
| `GET /payroll/me` | Employee | `200`: only their own payslips |
| `DELETE /payroll/:id` | Employee | `403` |
| `PUT /recruitment/:id/status` with `{"status":"banana"}` | Employee | `403`: permission is checked before the data shape |
| The same | HR | `400` listing the allowed values |
| `POST /requests` of type `custom` without a title | Employee | `400` |
| The same with a title | Employee | `201` |

The `403` before `400` in the fourth case is deliberate and required: `RolesGuard` runs before
the `ValidationPipe`, so it does not reveal the expected data shape to someone who has no access
at all.

### Not done
**Specific validation for a permission (`permission`) request.** It has no conditional validation, so it is accepted
with the reason field only, without a date or a time. Logically it should require at least `start_date`,
but adding a required field to an existing request type changes behavior that is implemented and tested, so it was left
for review with the supervisor rather than changed unilaterally.

## [feat/leave-management] Leave and balance management — 2026-10-02

**Author:** Hosam Tarade

### Goal
An employee could submit 365 annual leave requests in one day and all of them went through, because
the system did not know how many days any employee was entitled to: that information was not in any table.
And the leave types were written in an `enum` in the code, so adding one type needed a programmer,
a migration and a redeploy. This unit builds the entitlements and turns the types into data that HR manages.

### New files
| File | Role |
|---|---|
| `modules/leave-types/` (6 files) | The types that HR manages |
| `modules/leave-balances/` (6 files) | Employee balances and their calculation |
| `leave-balances/leave-balance.constants.ts` | Length-of-service tiers and the carry-over cap |
| `leave-balances/dto/query-leave-balances.dto.ts` | Extends `PaginationDto` and adds `year` |
| Five migrations (11 → 15) | See "Database changes" |

### Changed files
| File | Change |
|---|---|
| `common/enums/enums.ts` | Adds `PaymentType`, removes `LeaveType` |
| `requests/request.entity.ts` | `leave_type` (enum) → `leave_type_id` (FK) |
| `requests/dto/create-request.dto.ts` | The matching change in the validation layer |
| `requests/requests.service.ts` | Balance check on submission, and the deduction in a transaction on approval |
| `requests/requests.module.ts` | Imports `LeaveBalancesModule` |
| `config/data-source.ts` · `app.module.ts` | `timezone: 'Z'` |
| `.env` | Removed a line written in JavaScript inside an environment file |

### Database changes

| # | Migration | Effect |
|---|---|---|
| 11 | `CreateLeaveTypesTable` | `leave_types` table + a unique index on `type_name` |
| 12 | `SeedLeaveTypes` | The four types matching the old enum |
| 13 | `LinkRequestsToLeaveTypes` | **Converts a column that holds data** |
| 14 | `CreateLeaveBalancesTable` | `leave_balances` table + a unique constraint + two foreign keys |
| 15 | `AddServiceTiersFlag` | `uses_service_tiers` column on `leave_types` |

Migration 13 is the only one that touches existing data. It was written by hand in four ordered
steps (add the new column, move the values, drop the old column, then add the foreign
key), so at no moment did the data exist in only one place.

### Decisions and reasons

**1. Leave types are data, the payment type is code.**
The type (annual, sick, maternity) differs from one company to another, so it is a row in a table that HR edits.
`payment_type` (`paid` / `half_paid` / `unpaid`), however, is a fixed `enum` value, because
each one has **a different payroll formula**. If it were free text, HR could write
"half paid" in some other form, the payroll code would not recognize it, and the salary would go out without the deduction **with no error
message**, which is worse than an explicit failure.

**2. Linking by name, not by id, in the conversion migration.**
`UPDATE ... JOIN leave_types ON type_name = CASE leave_type ...` instead of hard-coded ids.
The ids differ between machines depending on the insertion order, while the name is stable. This was applied after
a first attempt failed: it was written with English names while the table held Arabic names, so the
`JOIN` matched nothing and `DROP COLUMN` ran on data that had not been moved. It was repaired from the
backup. **The lesson: the conversion map is built on the actual content of the table, not on what is assumed.**

**3. A unique constraint on (`user_id`, `leave_type_id`, `year`).**
The automatic calculation goes through every employee. If it ran twice without this constraint, every
employee would have two rows for the same type and the same year, and "what is their balance?" would have no single answer.

**4. Three columns, not a "remaining" column.**
`total_days`, `carried_over` and `used_days` are stored, and the available days are computed on read.
The number `19` alone does not tell the story; the three answer: "entitled to 21, carried over 3, used 5",
which is what HR needs in any dispute with an employee.

**5. `is_manual` is not in the DTO.**
It is a result, not an input: calling the update route is itself the proof that a human stepped in,
so the service always sets it to `true`. If it were accepted as an input, the user could send `false`
and the calculation would overwrite their change, making the field meaningless. The same principle as `net_salary` in the
first branch: what the system derives, the system sets.

**6. A `uses_service_tiers` column instead of recognizing the type by name.**
The tiers apply to annual leave only; sick leave is a fixed 14 however long the service. The alternative,
`if (type_name === 'Annual Leave')`, breaks silently on the first rename, and every
employee gets the same balance without any visible error. The column turns the rule into data that HR edits,
consistent with decision (1).

**7. The calculation numbers live in a constants file.**
`SERVICE_TIERS` and `CARRY_OVER_CAP` are in `leave-balance.constants.ts` with a comment that names
their source. Changing them is one line, and reviewing them does not require reading the calculation logic.

**8. The calculation is idempotent.**
It updates the existing rows instead of adding new ones, does not reset `used_days`, and skips every
`is_manual` row. So running it in the middle of the year does not erase what employees have used, and does not overwrite a manual
change HR made for a special case. **A human decision beats a machine calculation.**

**9. Unpaid leave has no balance limit.**
`Unpaid Leave` has a zero balance by design, so if it were not explicitly excluded, every unpaid leave request
would be rejected with "your balance is zero". The balance limits **entitlements**, and unpaid leave
is not an entitlement but permission to be absent in exchange for a deduction.

**10. Approval and deduction in one transaction, under a pessimistic lock.**
`dataSource.transaction` wraps the status change and the deduction together; if either fails the other
is rolled back. The state prevented here is the most dangerous one: an `approved` request with a balance that did not go down. The employee
took their leave and it was not counted, and nobody finds out until the end of the year.
The `pessimistic_write` lock prevents a real race condition: two requests of ten days each
on a balance of fourteen, approved by the manager and HR in the same second. Without the lock
both read `used_days = 0` and pass, so the employee takes twenty days from a balance of fourteen.

**11. The balance is checked twice, on purpose.**
Once on submission and once inside the approval transaction. The first is **user experience**: an early rejection
with a clear message. The second is **data correctness**: a week can pass between submission and approval, during which
the employee submits other requests that get approved, so the balance at submission is not the balance at approval.

**12. Separating the entity from the response shape.**
`findOne` returns the TypeORM entity (which `update` needs in order to save it), and `present()` builds the
unified response shape: numbers instead of strings, a computed `available_days`, and a flattened `type_name`.
Before that, `GET /leave-balances` returned `"26.0"` while `GET /leave-balances/me`
returned `26`: two different shapes for the same data, and one day someone forgets `Number()`.

**13. Leave days are counted by intersecting with the month.**
`getLeaveDaysInMonth` counts only the part that falls inside the salary month. A leave from September 28
to October 5 deducts 3 days from the September salary and 5 from October, not 8 from either.
Leave that spans months is a common case, not an exception.

**14. Days are counted inclusive of both ends.**
October 5 to 8 is four days, not three; the last day is a real leave day. A forgotten `+1`
would make every leave in the system deduct one day less than it really is.

**15. The hiring month counts as a full month.**
The first-year proration works at month level, not day level, in the employee's favor: someone hired
on January 15 gets 12 months, not 11.5. Counting by days gives fractional numbers
that are hard for HR to explain to the employee.

### Bug fixed

**a. The time zone, and correcting the first branch's documentation.**
The first branch recorded in its eighth decision that the time zone "was fixed at application
level". **That is not true, and it was written without checking.** What actually existed was a line of
JavaScript written inside the `.env` file:
```
process.env.TZ = process.env.TZ ?? 'Asia/Hebron';
```
An environment file is not code, so `dotenv` read it as a variable named `process.env.TZ ` whose value was meaningless
text. It did nothing.

And the MySQL server ran on UTC while the driver used local time, so every date read
from the database shifted three hours back. The effect: an attendance recorded at one in the
morning was read as the previous day, a request at the start of the month counted for the previous month, and lateness
detection compared the wrong time. Fixed with `timezone: 'Z'` in both TypeORM configurations,
one for the migrations and one for the runtime.

**b. `?year=` rejected with 400.**
`@Query() dto: PaginationDto` captures the whole query string, and with
`forbidNonWhitelisted` any key outside the DTO is rejected, so a separate `@Query('year')` does not help
because the rejection happens first. `QueryLeaveBalancesDto` was created, extending `PaginationDto`.
**The rule: all the query parameters of one route go in one DTO.**

**c. Unpaid leave would always have been rejected.** See decision (9).

### Testing
Units one to four were tried in Postman with an HR account and an employee account:

| Case | Result |
|---|---|
| Creating a leave type with a duplicate name | `409` |
| `payment_type` with a value outside the enum | `400` listing the values |
| A name shorter than two characters + days above 365 | `400` with both errors |
| The employee reads / writes the types | `200` / `403` |
| Calculation for an employee hired 2026-01-15 | `14` days: the "under one year" tier |
| Calculation for an employee hired 2018-03-01 | `26` days: the "over five years" tier |
| Sick and emergency leave for both | `14` and `5`: seniority has no effect |
| Running the calculation again | `created: 0, updated: 7`: no duplicates |
| A manual change, then a new calculation | `skippedManual: 1` and the balance stayed `30` |
| The employee reads their balance | Only their own lists, with numbers instead of strings |

**Unit five was not tried** (the balance check on submission and the deduction on approval) in
Postman for lack of time; only the build and startup checked it. It must be tried before merging:
a request above the balance, an unpaid request, an approval and the resulting increase in `used_days`,
and an attempt to review a request that was already reviewed.

### Not done

**1. Returning the balance when an approved leave is cancelled.** There is no route for it; cancelling after
approval leaves `used_days` as it is. It first needs a management decision: is it returned automatically
or by an HR decision?

**2. Checking the numbers against the Palestinian labor law.** The tiers (14 / 21 / 26) and the carry-over cap
(10) come from the project plan and were not checked against the legal text. They live in a single constants
file, so changing them does not touch the calculation logic.

**3. Leave that spans years** is counted entirely in the year of `start_date`. A leave from December 28
to January 5 is deducted entirely from the first year's balance.

**4. Specific validation for a permission (`permission`) request.** Carried over from the first branch; it is still
accepted with the reason field alone.

### Maintenance notes

**Two migrations could have been one.** Migration 15 (`uses_service_tiers`)
naturally belonged in 11, and it was only separated because the need for it appeared while
writing the calculation. **The lesson: design the table against everything that will use it before generating the first
migration.** They were not merged after the fact because the migrations already ran on the team's machines, and merging them
would require deleting their records and running them again: a risk to data for a cosmetic benefit.

**`src/seed.ts` is broken.** The closing brace of `seedUser` is placed after `seed()` instead of before
its definition, so `seed` is defined inside `seedUser` and called from inside itself, and it does not run
when executed. The existing accounts were created before the file broke. It must be fixed before building
the demo data.

**`mysqldump` without `--default-character-set=utf8mb4` silently corrupts non-Latin text.**
The backup comes out with a reasonable size and looks fine, but its Arabic rows are converted to `????`,
which then collide with the unique constraints on restore. Found during a real restore attempt.
---

## [fix/security-findings] Fixing the four security findings — 2026-12-19

### Goal
The security suite (`test/e2e/security.e2e-spec.ts`) pinned four open findings with `it.failing` tests
(S-28, S-36, S-37, S-38 in `SECURITY_TESTING.md`, issues 22 to 25 in `TESTING.md`). All four are fixed and
their tests are now normal tests.

### Changed files
| File | Change |
|---|---|
| `modules/auth/auth.service.ts` | `login` checks the password before the account status, and always runs one `bcrypt.compare`: against a dummy hash when the email is unknown |
| `modules/auth/jwt.strategy.ts` | `validate` turns the `NotFoundException` of `findById` into `UnauthorizedException` |
| `common/filters/http-exception.filter.ts` | A non-`HttpException` error with a numeric 4xx `status` or `statusCode` keeps that status, with a generic message and a warn log |

### Database changes
None.

### Decisions and reasons

**1. The password is checked before the status (S-36).**
An inactive account answered "Account is inactive" for any password, so anyone could learn that an email belonged
to a former employee. Now a wrong password, an unknown email and a wrong password on an inactive account all get
"Invalid email or password". "Account is inactive" is kept, as the use case requires, but only after a correct
password: someone who knows the password learns nothing new. The unit test that described the old order
(`auth.tokens.spec` › rejects an inactive account before checking the password) was changed to the new order and
renamed (› rejects an inactive account only after the password is correct).

**2. One bcrypt comparison for every attempt (S-37).**
An unknown email returned before `bcrypt.compare`, in a few milliseconds, while a known email paid for the hash.
An unknown email is now compared against a dummy hash of a random value, with cost 10 like the real password
hashes. It is created once, on the first unknown email, and reused, so it adds no work per request. The existing
log lines are unchanged. Measured after the fix: medians of about 76 ms for a wrong password and for an unknown
email.

The E2E timing test was kept: it compares medians of 9 attempts with a factor of 0.5, so it only fails if a
comparison is skipped again, and it passed in five repeated runs. A warm-up request keeps the one-time creation of
the dummy hash out of the measurement. The unit tests check the call itself (one `bcrypt.compare` against a cost-10
hash for an unknown email, the same hash every time, and a comparison on the inactive path).

**3. 401, not 404, for a valid token of a missing user (S-38).**
`UsersService.findById` throws `NotFoundException`, so the 401 branch of `JwtStrategy.validate` was never reached.
The strategy catches only that exception; `findById` itself is unchanged because other callers rely on the 404, and
every other error is passed through. The 30 second cache is unchanged: a failed lookup is not cached.

**4. The body parser's 4xx status is kept (S-28).**
body-parser errors are not `HttpException` instances, so a JSON body over 100 kB became a 500 and was logged as a
server error. The filter now keeps a numeric 4xx `status` or `statusCode` (413 for `entity.too.large`) and answers
with the standard status text (`Payload Too Large`), never the error's own message, which can hold internals. It
is logged at warn level. Invalid JSON already reached the filter as a `BadRequestException` and is unchanged.
Everything else is still a 500 with an error log, including non-`HttpException` errors with a 5xx or non-numeric
status.

### Behavior visible to the API client
| Case | Before | After |
|---|---|---|
| Wrong password on an inactive account | 401 "Account is inactive" | 401 "Invalid email or password" |
| Correct password on an inactive account | 401 "Account is inactive" | unchanged |
| Valid token, user does not exist | 404 "User #id not found" | 401 "Account is inactive or does not exist" |
| JSON body over 100 kB | 500 "Internal server error" | 413 "Payload Too Large" |

Every case keeps the unified error shape (`statusCode`, `message`, `path`, `timestamp`).

### Testing
| Layer | Suites | Tests |
|---|---:|---:|
| Unit | 75 | 1092 (11 new) |
| Integration | 8 | 96 |
| E2E | 15 | 718 (the four `it.failing` tests are now `it`) |

Coverage of the Unit layer: 91.11% statements, 82.58% branches, 71.55% functions, 90.72% lines with the current
config; 95.82%, 84.76%, 82.08% and 95.68% for the logic files only. The three changed files have 100% statement,
function and line coverage. The load and stress tests were not run again.

### Not done
**The malformed JSON message.** Invalid JSON still answers 400 with the parser's own message
(`Unexpected end of JSON input`). It does not leak a stack or a path, and it comes from Nest before the filter, so
it was left as it is.
