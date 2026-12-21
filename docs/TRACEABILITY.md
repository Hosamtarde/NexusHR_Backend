# 🧭 Traceability — use cases and requirements → tests

This file maps every use case of the use case diagram, and the five non-functional requirements,
to the backend tests that cover them, layer by layer, with the result of the latest run.
The numbers and the way to reproduce the run are in [`TESTING.md`](TESTING.md); the security tests
are detailed in [`SECURITY_TESTING.md`](SECURITY_TESTING.md).

**Scope:** backend only (NestJS API). The frontend screens are out of scope, so a use case is
counted as covered when its API is tested, not its screen.

---

## 🔑 How to read the tables

- **Unit:** a `*.spec.ts` file in `src/` or `test/unit/` (`npm test`). The name in brackets is the `describe` block.
- **Integration:** `test/integration/*.int-spec.ts` on a real MySQL (`npm run test:integration`).
- **E2E:** `test/e2e/*.e2e-spec.ts` over HTTP (`npm run test:e2e`).
- **Load:** a scenario of `load/scenarios.ts` (`npm run test:load` / `npm run test:stress`).
- `rbac` means the RBAC matrix (`test/e2e/rbac.e2e-spec.ts`): the route is called by an anonymous user,
  an employee, a manager and HR, and every answer is checked against `test/support/route-policy.ts`
  (401 / 403 / allowed, never 500). It covers access control only, not the behavior.
- **Result:**
  - ✅ **Pass:** every listed test passed in the latest run.
  - 🐞 **Pass, known bug:** passed, and one of the tests is an `it.failing` that pins a bug which is still open.
    No use case or requirement is in this state in the latest run (19 December 2026).
  - ⚠️ **Partial:** only part of the use case has a backend feature, so only that part is tested.
  - ❌ **No test:** nothing in the backend implements it, so there is no real test.

---

## 👤 Use cases

### Employee

| Use case | API | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| Login | `POST /auth/login`, `POST /auth/refresh` | `auth.tokens.spec` (login, refreshToken) · `auth.service.spec` · `jwt.strategy.spec` · `chat-credentials.service.spec` (loginWithSync) · `rocketchat-login-replies.spec` | `auth-users-logs` (refresh token storage) · `org-and-soft-delete` (blocks the login) | `auth.e2e` (POST /auth/login, POST /auth/refresh) · `security.e2e` (SQL injection, user enumeration) · `rate-limit.e2e` | `login` | ✅ Pass (S-36, S-37, S-38 fixed) |
| Logout | `POST /auth/logout` | `auth.tokens.spec` (logout) | `auth-users-logs` (revokes all sessions on logout) | `auth.e2e` (POST /auth/logout) | — | ✅ Pass |
| View Tasks | `GET /tasks`, `GET /tasks/:id` | `tasks.service.spec` (findAll, findOne permissions) · `task-access.helper.spec` (canViewTask) | — | `tasks.e2e` (the assignee sees the task; someone outside does not) · `security.e2e` (a task is visible … only by its assignees) · rbac | `mixed` (tasks 7%) | ✅ Pass |
| Update Task | `PUT /tasks/:id/completion` | `tasks.service.spec` (updateCompletion) · `dto-validation.spec` (tasks) | `events` (notifies … the assigner when all finish) | `tasks.e2e` (an assignee reports progress; a non-assignee cannot · rejects completion above 100) · `security.e2e` (mass assignment) | — | ✅ Pass |
| View Profile | `GET /users/me`, `GET /auth/me`, `GET /employees/:id/card`, `GET /org-chart/me` | `users.rules.spec` (lookups) · `auth.tokens.spec` (me) · `employees.service.spec` (findCard) | `auth-users-logs` (hidden columns) | `users-password.e2e` (returns the own profile without secrets · updates the own profile) · `employees.e2e` (shows a colleague card) · `cross-cutting.e2e` (org chart) | `auth-me` · `mixed` (me, org chart) | ✅ Pass |
| View Attendance | `POST /attendance/check-in`, `check-out`, `GET /attendance/employee/:id` | `attendance.service.spec` · `attendance.helper.spec` (determineStatus, canViewEmployeeAttendance) | `attendance-pagination` (attendance) | `attendance.e2e` (check-in/out, lets an employee read their own attendance, nobody else) · `security.e2e` (attendance of another user) | `checkin-checkout` | ✅ Pass |
| View Salary | `GET /payroll/me`, `GET /loan-repayments/loan/:id` | `payroll.service.spec` (reads and edits) · `payroll.helper.spec` (netSalaryOf …) | `transactions` (loans and payroll) | `loans-payroll.e2e` (lets the employee read their own payslips only) · `security.e2e` (an employee cannot read a colleague's payslip) | `payroll-me` · `mixed` (payroll 10%) | ✅ Pass |
| Submit Requests | `POST /requests` | `requests.service.spec` (create) · `request-rules.helper.spec` (countLeaveDays, isValidLeaveRange) · `dto-validation.spec` (CreateRequestDto) | `events` (notifies the direct manager of a new request) · `transactions` | `leave.e2e` (the employee submits a leave …, refuses a leave longer than what is left) · `loans-payroll.e2e` (asks for a 1200 loan) · `security.e2e` (mass assignment, XSS) | `requests-create` · `mixed` (5%) | ✅ Pass |
| Track Requests | `GET /requests`, `GET /requests/:id`, `DELETE /requests/:id` | `requests.service.spec` (findAll scope, findOne, remove) · `request-rules.helper.spec` (canAccessRequest) | `attendance-pagination` (walks every request exactly once) | `leave.e2e` (the employee gets the decision · cannot be deleted once processed · forbids an employee from reading … a colleague request) · `security.e2e` (a request is visible only to …) | `requests-list` · `mixed` (15%) | ✅ Pass |
| View Notifications | `GET /notifications`, `/count`, `PATCH …/read`, `DELETE …` | `notifications.service.spec` (reading, ownership, bulk actions) · `notifications.gateway.spec` | `attendance-pagination` (walks every notification once) · `events` | `cross-cutting.e2e` (notifications) · `security.e2e` (nobody, HR included, can read or delete another user's notification) | `notifications` · `mixed` (20%) | ✅ Pass |

### Applicant (public)

| Use case | API | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| Apply for job | `POST /recruitment/apply` | `recruitment.controller.spec` (apply) · `recruitment.service.spec` · `dto-validation.spec` (recruitment) | — | `recruitment.e2e` (public application) · `rate-limit.e2e` (3 job applications an hour) · `security.e2e` (XSS, mass assignment) | — | ✅ Pass |
| Upload CV | multipart `cv_file` of `POST /recruitment/apply` | `recruitment-upload.spec` (file filter, stored file name) · `recruitment.controller.spec` (apply: PDF signature) · `upload-cleanup.interceptor.spec` · `recruitment-rules.helper.spec` (safeUploadName) | — | `recruitment.e2e` (accepts a PDF · rejects a file that is not a PDF · rejects and removes a renamed file · does not keep the CV when the form is invalid) · `security.e2e` (refuses a CV over 5 MB with 413) | — | ✅ Pass |
| Track Application | — (no applicant endpoint) | `listeners.spec` (EmailListener) | `events` (renders every status mail sent to applicants) | `recruitment.e2e` (shortlists and mails the applicant · schedules the interview with … a mail) | — | ⚠️ Partial |

> **Track Application:** the API has no route where an applicant can look up an application; every
> recruitment route except `apply` is HR only. The applicant only learns the status through the mail
> sent on each change, and that mail is what the tests check. If the diagram means a status page,
> it is not implemented, so it has no test.

### System

| Use case | API | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| Send Notification | — (event listeners, no route) | `listeners.spec` (every listener) · `notifications.service.spec` (create, createMany) · `recipients.service.spec` · `notifications.gateway.spec` · `chat-notification.service.spec` · `mail.service.spec` | `events` (all of it: notification + live push + mail + chat message) | `leave.e2e` (the manager is notified) · `tasks.e2e` (… who are notified) · `loans-payroll.e2e` (notifies the employee about the payslip) · `performance.e2e` (tells the department manager) | `requests-create` (approver notifications) | ⚠️ Partial |

> **Send Notification:** the system sends notifications automatically on events, and that is fully tested.
> There is **no route for a person (HR or a manager) to write and send a notification by hand**. If the
> diagram means that, it is not implemented, so it has no test.

### HR Admin

| Use case | API | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| Manage Employee | `/employees` (CRUD), `PUT /org-chart/:userId/manager` | `employees.service.spec` (create, update, remove) · `org-chart.service.spec` (changeManager) · `chat-provisioning.service.spec` · `dto-validation.spec` (CreateEmployeeDto) | `constraints` (creates no user row when the department does not exist …) · `org-and-soft-delete` (moves an employee, and blocks cycles) | `employees.e2e` (the whole lifecycle) · `cross-cutting.e2e` (lets HR move people and refuses a cycle) · rbac | — | ✅ Pass |
| Manage Attendance | `GET /attendance`, `GET /attendance/employee/:id` (read only) | `attendance.service.spec` (findAll scope, findByEmployee) | `attendance-pagination` | `attendance.e2e` (shows HR everyone) · rbac | `attendance-list` | ⚠️ Partial |
| Manage Loans | `POST /requests` (loan), `PUT /requests/:id/review`, `GET /loan-repayments/loan/:id` | `loan-repayment.helper.spec` (buildSchedule, summariseLoan) · `loan-repayments.service.spec` | `transactions` (loans and payroll) | `loans-payroll.e2e` (the whole flow) | — | ✅ Pass |
| Manage Leave | `/leave-types` (CRUD), `/leave-balances` (list, adjust, calculate), leave review | `leave-balances.service.spec` (manual update, calculateForYear, consumeDays) · `leave-balance.helper.spec` (entitlementFor, carryOverOf) · `leave-types.service.spec` · `paginated-lists.spec` (LeaveBalancesService lists) · `leave-balances.controller.spec` | `constraints` (one leave balance per user, type and year …) · `transactions` (request review and leave balance) · `org-and-soft-delete` (skips the employee when yearly leave balances are calculated) | `cross-cutting.e2e` (manages leave types and refuses duplicate names) · `leave.e2e` · rbac | `mixed` (balance 10%) | ✅ Pass |
| Manage Recruitment | `/recruitment` (list, CV, status, interview, delete) | `recruitment.service.spec` · `recruitment-rules.helper.spec` · `interview.helper.spec` · `interview-reminder.*.spec` | `events` (invites the applicant with the meeting link and tells HR) · `reports` (recruitment report) | `recruitment.e2e` (HR workflow) | — | ✅ Pass |
| Manage Users & Roles | `PATCH /users/:id/role`, `PATCH /users/:id/password` | `users.rules.spec` (updateRole) · `users.service.spec` (setPassword) · `users.controller.spec` · `roles.guard.spec` · `route-policy.spec` | `auth-users-logs` | `users-password.e2e` (password set by HR · lets HR change a role, but not their own) · `auth.e2e` (uses the role stored in the database) · rbac | — | ✅ Pass |
| Generate Reports | `GET /reports/*?format=json\|excel\|pdf` | `report-services.spec` · `excel.service.spec` · `pdf.service.spec` · `report-format.interceptor.spec` · `format.helper.spec` | `reports` (the seven reports with exact numbers) | `reports.e2e` (formats) | `dashboard` | ✅ Pass |
| Configure System | — | — | — | — | — | ❌ No test |
| Manage Correspondence | — | — | — | — | — | ❌ No test |
| Manage Performance | `/performance/categories`, `/performance/plans`, `PATCH /performance/reviews/:id/reopen` | `categories.service.spec` · `plans.service.spec` · `review-rules.helper.spec` · `paginated-lists.spec` (PlansService.findAll) | `constraints` (one review per plan and employee) · `org-and-soft-delete` (leaves the employee out of a new performance plan) | `performance.e2e` (categories, plans, closing, HR reopens a review) | — | ✅ Pass |
| Terminate Employee | `DELETE /employees/:id` (soft delete) | `employees.service.spec` (remove) · `chat-provisioning.service.spec` (deactivateEmployee) · `jwt.strategy.spec` | `org-and-soft-delete` (soft delete) | `employees.e2e` (soft delete: login blocked, card hidden, chat disabled, token rejected right away) | — | ✅ Pass |
| View Activity Logs | `GET /activity-logs` | `activity-log.interceptor.spec` · `activity-logs.service.spec` | `auth-users-logs` (activity log) | `employees.e2e` (records the HR changes · does not log reads or failed changes) · rbac | — | ✅ Pass |

> **Manage Attendance:** HR can read every attendance record, and that is tested. There is **no route to
> add, correct or delete a record** (only the employee's own check-in and check-out write attendance).
> If the diagram means corrections, they are not implemented, so they have no test.
>
> **Configure System:** the backend has no settings feature (no settings table or route). The closest
> things HR can configure are departments, leave types and review criteria categories, which are tested under
> Manage Employee, Manage Leave and Manage Performance, but none of them is a system configuration.
>
> **Manage Correspondence:** nothing in the backend is called correspondence, and there is no letters or
> official messages feature. Internal chat goes through Rocket.Chat: the backend part (accounts, department channels, the
> notification messages) is tested in `rocketchat.*.spec`, `chat-*.spec` and the `events` integration test,
> but that is chat, not correspondence. It needs a decision on what the use case means before it can be tested.

### Manager

| Use case | API | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| Approve/Reject Leave | `PUT /requests/:id/review` | `requests.service.spec` (review) · `request-rules.helper.spec` (reviewDenialReason, canReviewRequest, deductsFromBalance) · `leave-balances.service.spec` (consumeDays) | `transactions` (request review and leave balance, the two races) · `events` (notifies and mails the employee after approval) | `leave.e2e` (approve path, rejected leave, forbids … own request / outside the reporting line, rejects a review that sets the status to pending) · `security.e2e` (otherManager cannot review) | — | ✅ Pass |
| Monitor Attendance | `GET /attendance`, `GET /attendance/employee/:id`, `GET /reports/attendance` | `attendance.service.spec` (findAll scope) · `report-scope.helper.spec` | `attendance-pagination` (limits a manager to the reporting subtree) · `reports` (keeps the attendance report of a manager to the reporting line) | `attendance.e2e` (shows a manager only the reporting subtree · lets a manager open a team member) · `security.e2e` | `attendance-list` · `mixed` (8%) | ✅ Pass |
| View Reports | `GET /reports/*` with the manager scope | `report-scope.guard.spec` · `report-scope.helper.spec` · `report-scope.decorator.spec` | `reports` (limits a manager to the reporting line) | `reports.e2e` (manager scope) | `dashboard` | ✅ Pass |
| Assign Task | `POST /tasks`, `PUT /tasks/:id` | `tasks.service.spec` (create, assignee scope) · `task-access.helper.spec` (canManageTask) | `events` (notifies every assignee of a new task) | `tasks.e2e` (a manager creates a task … · forbids a manager from assigning a task outside the team · rejects a duplicate/unknown assignee) | — | ✅ Pass |
| Track Task | `GET /tasks/:id`, `PUT /tasks/:id/status`, `GET /reports/tasks` | `tasks.service.spec` (update and status) · `report-services.spec` (TasksReportService) | `reports` (counts tasks, completion and lateness per employee · does not count a cancelled task as overdue) | `tasks.e2e` (the manager changes the status · when everyone reaches 100% the manager is told · a manager outside the team cannot touch it) | `mixed` (tasks) | ✅ Pass |
| Monitor Performance | `GET /performance/reviews/pending`, `PUT …/submit`, `GET /reports/performance` | `reviews.service.spec` (submit, reading) · `review-rules.helper.spec` (reviewerDenialReason, reviewVisibilityDenial) | `reports` (performance report) | `performance.e2e` (reviews) · `security.e2e` (a performance review is visible only to …) | — | ✅ Pass |

---

## 📏 Non-functional requirements

| Requirement | What is measured | Unit | Integration | E2E | Load | Result |
|---|---|---|---|---|---|---|
| **Performance** | p95 of the main pages ≤ 2–4 s at 50–150 concurrent users | — | `schema` (the report indexes exist) · `attendance-pagination` (the page limit) | `cross-cutting.e2e` (the page limit of 100 on 13 lists) | all 10 scenarios at 10/50/100/200 users · stress at 500 | ✅ Met at 50–150 users: every main page p95 ≤ 0.4 s at 100 users, login 1.6 s. Above the target: login 4.3 s at 200 users with the default 4 threads (1.4 s with 12), main pages ≤ 2.1 s at 500 (see `TESTING.md`) |
| **Security** | authentication, authorization, input handling, secrets, abuse limits | `roles.guard.spec` · `route-policy.spec` · `jwt.strategy.spec` · `auth.tokens.spec` · `users.service.spec` (password hashes) · `users.rules.spec` · `recruitment-upload.spec` · `upload-cleanup.interceptor.spec` · `app-setup.spec` · `http-exception.filter.spec` | `auth-users-logs` (token hash, rotation, hidden columns) | `rbac.e2e` (101 routes × 4 actors) · `auth.e2e` · `security.e2e` · `rate-limit.e2e` · `app.e2e` | — | ✅ Pass (findings S-28, S-36, S-37, S-38 in `SECURITY_TESTING.md` fixed) |
| **Responsiveness** | the API answers quickly enough for the screens; a request never hangs | — | — | — | every scenario: p95 and p99 per level, the 10 s timeout counted as an error | ⚠️ Backend part met (see Performance); the screen layout on different devices is a frontend concern, out of scope here |
| **Availability** | share of requests answered without a 5xx or a connection error; the service survives a dependency failure | `rocketchat-login-replies.spec` · `chat-credentials.service.spec` (Rocket.Chat down does not block login) · `mail.service.spec` (a failed mail does not fail the request) | `transactions` (rollback leaves consistent data) | rbac (no 500 on any allowed request) · `security.e2e` (keeps serving after the oversized requests) | availability per run · stress: "server alive after the run" | ✅ 100% in all 40 load runs and in the 500-user stress run with 12 threads; with 4 threads, login at 500 users reached 77.9% (timeouts). No 5xx in any run |
| **Scalability** | behavior as concurrency grows from 10 to 500 | — | — | — | levels 10/50/100/200 · stress 500 · `UV_THREADPOOL_SIZE` 4 vs 12 | ⚠️ No errors up to 500 users (12 threads), but requests/second stay flat per scenario, so the response time grows with the load; only one instance was tested |

---

## ❗ Use cases without a real test

| Use case | Why | What exists |
|---|---|---|
| **Configure System** | No settings feature in the backend | Departments, leave types and review categories are configurable and tested, but they belong to other use cases |
| **Manage Correspondence** | Nothing in the backend matches it | Rocket.Chat chat integration is tested; whether it is "correspondence" needs a decision |
| Track Application *(partial)* | No route for an applicant | The status mails are tested |
| Send Notification *(partial)* | No route to send a notification by hand | Automatic notifications are fully tested |
| Manage Attendance *(partial)* | No route to add, correct or delete a record | Reading every record is tested |
