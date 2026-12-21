# 🔐 Security testing — NexusHR Backend

This file lists every security test of the backend, what threat it covers, how it is tested and what
happened in the latest run. Each row is mapped to a category of the **OWASP Top 10 (2021)**.
The commands, the environment and the numbers of the run are in [`TESTING.md`](TESTING.md).

---

## 📊 At a glance

| Item | Value |
|---|---|
| Test files | `test/e2e/security.e2e-spec.ts` (new, 108 tests), `rbac`, `auth`, `rate-limit`, `app`, `recruitment`, `employees`, `reports`, `leave`, `tasks` E2E files, and the unit and integration tests named below |
| OWASP categories with tests | A01, A02, A03, A04, A05, A07, A08, A09 |
| OWASP categories without tests | A06 (outdated components) and A10 (SSRF), see the end of this file |
| Open findings | **0** |
| Findings of the security suite, fixed | **4** (S-28, S-36, S-37, S-38), fixed on 19 December 2026; their `it.failing` tests are now normal tests |
| Fixed findings from the 21 issues | 7 security related (S-46 to S-52), each kept as a regular test |

- **Expected result** is what a secure API must do. **Actual result** is what the latest run observed.
- ✅ the test passed and the API behaves as expected. 🐞 the API does not behave as expected: the test is an
  `it.failing` with a `TODO: known bug` comment, so it passes while the bug exists and fails on the day it is fixed.
  No row is 🐞 in the latest run. ✅ fixed marks a finding that was 🐞 and whose test is now a normal test; the
  row keeps the old behavior for reference.
- The security suite runs with the rest of the E2E layer: `npm run test:e2e` (or `npm run test:e2e -- security`).
  Rate limiting is disabled in that suite, like every E2E file except `rate-limit.e2e-spec.ts`.

---

## 🧾 Tests

### A01 · Broken Access Control

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-01 | A role calls a route it is not allowed to use | `rbac.e2e` › every route x every role: 101 routes × (anonymous, employee, manager, HR) = 404 cases · `route-policy.spec` › has a policy entry for every route, and a route for every entry · checks roles on every route that lists roles | 401 anonymous, 403 wrong role, never 500 on an allowed call; a new route without a decision fails the build | ✅ |
| S-02 | Roles applied at the wrong level (controller vs handler) | `roles.guard.spec` › applies the controller-level roles … · lets a handler-level list override … · rejects the applicant role on employee routes | Handler roles override controller roles; no user → refused | ✅ |
| S-03 | Reading another user's payslip (IDOR) | `security.e2e` › access to other users' resources › an employee cannot read a colleague's payslip by any route · `loans-payroll.e2e` › lets the employee read their own payslips only | 403 on `/payroll/:id` and `/payroll/employee/:id`, also for the manager of the team; `/payroll/me` returns own rows only | ✅ |
| S-04 | Reading, marking or deleting another user's notification | `security.e2e` › nobody, HR included, can read or delete another user's notification · `cross-cutting.e2e` › marks one as read, but never someone else's · deletes one … never someone else's | 403 for HR, manager and colleague; never listed; the row stays unread | ✅ |
| S-05 | Reading or updating a task one is not assigned to | `security.e2e` › a task is visible and editable only by its assignees and their managers · `tasks.e2e` › the assignee sees the task; someone outside does not · a manager outside the team cannot touch it | 403 for a colleague, an outsider and a manager of another team; the completion stays 0 | ✅ |
| S-06 | Reading, deleting or reviewing another user's request | `security.e2e` › a request is visible only to its owner, their reporting line and HR · `leave.e2e` › forbids an employee from reading or deleting a colleague request · forbids a department head from reviewing someone outside the reporting line · forbids a manager from reviewing their own request | 403 outside the reporting line; the request stays pending | ✅ |
| S-07 | Reading another user's attendance | `security.e2e` › attendance of another user is refused outside the reporting line · `attendance.e2e` › lets an employee read their own attendance, nobody else · lets a manager open a team member, not someone outside the team | 403 for a colleague and another manager; the team list has no outsider | ✅ |
| S-08 | Reading another user's performance review | `security.e2e` › a performance review is visible only to the reviewed user, their managers and HR · `performance.e2e` › the employee reads their own result, but not a colleague pending review | 403 for a colleague and an outsider | ✅ |
| S-09 | Path traversal when the CV is downloaded | `recruitment.controller.spec` › downloadCv › only serves files from the uploads folder · `recruitment-rules.helper.spec` › safeUploadName › strips a traversal attempt · `recruitment-upload.spec` › never reuses any part of the name sent by the client | A stored name like `../secret.pdf` cannot leave `uploads/`; stored names are random UUIDs | ✅ |
| S-10 | Secrets in a response (password hash, refresh token hash, chat id) | `security.e2e` › secrets never appear in a response › GET %s as HR (18 routes) · the single-record routes as HR · GET %s as an employee (7 routes) · the write routes do not echo a password · login returns the tokens but never the password hash · `auth-users-logs.int` › never loads chat_user_id or password unless asked · `employees.e2e` › HR reads the employee … never the password | No `password`, `token_hash`, bcrypt hash or stored `chat_user_id` in any body; login returns only its own tokens | ✅ |

### A02 · Cryptographic Failures

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-11 | Passwords stored in plain text | `users.rules.spec` › password hashes › HR reset stores a bcrypt hash, never the plain text · `users-password.e2e` › changes it; the old one stops working | Only a bcrypt hash is stored; the old password stops working | ✅ |
| S-12 | Refresh tokens usable if the table leaks | `auth.tokens.spec` › stores only the sha256 hash of the refresh token, with its expiry · `auth-users-logs.int` › stores the hash of the refresh token with a 7 day expiry | Only the SHA-256 hash is stored | ✅ |
| S-13 | A token accepted without a valid signature (`alg: none`) | `security.e2e` › forged and misused tokens › rejects an unsigned token with alg "none" / "None" / "NONE" | 401 | ✅ |
| S-14 | A token signed with a guessed or wrong secret | `security.e2e` › rejects a token signed with a guessed secret · rejects an access-shaped token signed with the refresh secret · `auth.e2e` › rejects a token signed with another secret · `notifications.gateway.spec` › disconnects a socket with a token signed by someone else | 401 (socket disconnected) | ✅ |
| S-15 | A valid token with an edited payload (`sub` changed) | `security.e2e` › rejects a valid token whose payload was edited | 401 | ✅ |
| S-16 | One secret for both token types | `auth.tokens.spec` › signs the refresh token with the refresh secret, not the access one · `auth.e2e` › does not accept a refresh token as an access token | Each token is only valid for its own use | ✅ |

### A03 · Injection (SQL and XSS)

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-17 | SQL injection in the login form | `security.e2e` › SQL injection › login rejects %j in the email without reaching the database (7 payloads) · login treats %j in the password as a wrong password (7 payloads) · login rejects an injection hidden in a syntactically valid email · the users table is intact after every payload | 400 for an invalid email, 401 "Invalid email or password" otherwise; never 200 or 500 | ✅ |
| S-18 | SQL injection in search, filter, paging and path parameters | `security.e2e` › a payload in the search text matches nothing and leaks nothing · a UNION in the search text does not add rows · %s rejects the numeric filter %j with 400 · report filters reject %j with 400 · rejects the path parameter in %s with 400 · unreadOnly accepts only "true" … · `org-chart.helper.spec` › buildListFilters | Text is bound as a parameter (no match, no extra rows); numbers, dates and enums are validated (400) | ✅ |
| S-19 | Stored XSS through data saved by one user and shown to another | `security.e2e` › XSS payloads … › a profile name with markup comes back unchanged as JSON · a request title and reason with markup come back unchanged | Returned exactly as sent, as `application/json` with `nosniff`, so it is data and not markup | ✅ |
| S-20 | Stored XSS in a mail (public form → mail to the applicant) | `security.e2e` › an applicant name with markup is escaped in the mail sent to the applicant · `events.int` › renders every status mail sent to applicants | Handlebars escapes `<script>` to `&lt;script&gt;` | ✅ |
| S-21 | Reflected XSS through the URL or a parameter name | `security.e2e` › reflects nothing executable from an unknown URL · reflects an unknown query parameter only inside a JSON message · `app-setup.spec` (unit) › sends the helmet security headers … | JSON error body, `nosniff`, CSP `default-src 'self'` | ✅ |

### A04 · Insecure Design

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-22 | Uploading something that is not a PDF (script, executable, renamed file) | `recruitment-upload.spec` › file filter (type and extension, double extension `cv.pdf.exe`) · `recruitment.controller.spec` › rejects and deletes a renamed non-PDF file · `recruitment.e2e` › rejects a file that is not a PDF by type and extension · rejects and removes a renamed file that is not really a PDF · `upload-cleanup.interceptor.spec` | 400; the type, the extension and the `%PDF-` signature must all match; a refused file is deleted | ✅ |
| S-23 | Uploading a very large CV | `security.e2e` › refuses a CV over 5 MB with 413 · `recruitment-upload.spec` › limits a CV to 5 MB | 413 | ✅ |

### A05 · Security Misconfiguration

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-24 | Missing security headers | `app.e2e` › sends the helmet security headers · `app-setup.spec` › sends the helmet security headers and hides the framework | `nosniff`, `SAMEORIGIN`, CSP, no `X-Powered-By` | ✅ |
| S-25 | CORS that lets another site read the API with the user's credentials | `security.e2e` › CORS › gives no CORS grant to a disallowed origin · refuses a credentialed preflight from a disallowed origin · does not grant the look-alike origin %s (`null`, `localhost:5173.attacker.example`, upper case) · allows the configured front end with credentials · `app.e2e` › allows the configured front-end origin only · `app-setup.spec` › CORS origins from CORS_ORIGINS | No `Access-Control-Allow-Origin` for any origin outside `CORS_ORIGINS` | ✅ (the `cors` package still sends `Access-Control-Allow-Credentials: true` to every origin; without the origin header the browser blocks the read, so this is harmless) |
| S-26 | Stack traces or SQL in error responses | `security.e2e` › an error response carries no stack trace or SQL · `http-exception.filter.spec` › turns unknown errors into a 500 without leaking details, and logs them | Only `statusCode`, `message`, `path`, `timestamp` | ✅ |
| S-27 | Oversized JSON body (resource exhaustion) | `security.e2e` › oversized and malformed bodies › refuses a JSON body over the 100 kB parser limit before any handler runs · stores nothing from a 1 MB request reason · answers malformed JSON with 400, not 500 · keeps serving after the oversized requests | Refused before any handler, nothing stored, service keeps answering | ✅ |
| S-28 | Oversized JSON body answered with the wrong status | `security.e2e` › answers a JSON body over the parser limit with 413 · `http-exception.filter.spec` › answers an oversized body with 413 and logs a warning, not an error · answers invalid JSON with 400 and a generic message · reads statusCode when there is no status · keeps a 500 and the error log for a non-HttpException with a 5xx or invalid status | **413 Payload Too Large** | ✅ fixed: **413** `{ statusCode: 413, message: "Payload Too Large" }`, logged at warn level. Before: 500 "Internal server error", logged as a server error. `HttpExceptionFilter` now keeps the numeric 4xx `status` or `statusCode` that a non-`HttpException` error carries, answers with the generic status text only, and still turns anything else into a 500 (`src/common/filters/http-exception.filter.ts:26,65`) |

### A07 · Identification and Authentication Failures

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-29 | Missing, malformed or expired token | `auth.e2e` › rejects a request without a token · rejects a malformed token · rejects an expired token · `notifications.gateway.spec` › disconnects a socket without a token / with an expired token | 401 | ✅ |
| S-30 | The role claimed in the token is trusted | `auth.e2e` › uses the role stored in the database, not the role claimed in the token · `jwt.strategy.spec` › returns the user as stored, not as claimed in the token | The role comes from the database | ✅ |
| S-31 | A stolen refresh token reused | `auth.e2e` › rotates the pair and refuses the old refresh token afterwards · `auth.tokens.spec` › treats reuse of a rotated token as theft and revokes every session · `auth-users-logs.int` › rotates on refresh and revokes every session when an old token is replayed | The old token is refused and every session of the user is revoked | ✅ |
| S-32 | A session still valid after logout | `auth.e2e` › POST /auth/logout › revokes the refresh tokens of the user · `auth-users-logs.int` › revokes all sessions on logout | Every refresh token revoked | ✅ |
| S-33 | Password guessing (brute force) | `rate-limit.e2e` › allows 5 login attempts a minute, then answers 429 · answers 429 in the standard error shape with a retry hint · allows 10 refresh attempts a minute · allows 3 job applications an hour · applies the default limit of 120 requests a minute elsewhere | 429 with `Retry-After` | ✅ |
| S-34 | The token sent another way than the header (query string, cookie) | `security.e2e` › accepts the token only in the Authorization header | 401 | ✅ |
| S-35 | User enumeration: unknown email vs wrong password | `security.e2e` › user enumeration › answers an unknown email and a wrong password identically · answers the same for a known email in another letter case · `auth.e2e` › rejects %s with one generic message · `auth.tokens.spec` › rejects an unknown email / a wrong password with the same generic message | Same status, same body keys, same message | ✅ |
| S-36 | User enumeration through a deactivated account | `security.e2e` › answers a deactivated account with a wrong password like an unknown email · `auth.tokens.spec` › rejects an inactive account only after the password is correct · answers a wrong password on an inactive account with the generic message | 401 "Invalid email or password", like an unknown email | ✅ fixed: **401 "Invalid email or password"** for a wrong password, same status, body keys and message as an unknown email; "Account is inactive" only with the correct password, as the use case requires. Before: "Account is inactive" for any password. The password is now checked before the status (`src/modules/auth/auth.service.ts:61`), and the unit test that described the old order was renamed and changed |
| S-37 | User enumeration through the response time | `security.e2e` › takes about as long for an unknown email as for a wrong password · `auth.tokens.spec` › compares an unknown email against a dummy hash of the production cost · reuses the same dummy hash for every unknown email · also compares the password of an inactive account | The median time for an unknown email is at least half the time of a wrong password | ✅ fixed: medians of about **76 ms for both** (three runs: 76.9 / 75.7, 77.0 / 75.9, 76.1 / 77.5 ms, wrong password / unknown email), and the test passed in five repeated runs. Before: a few milliseconds for an unknown email against tens for a wrong password. Every attempt now runs one `bcrypt.compare`; an unknown email is compared against a dummy hash of cost 10, created once (`src/modules/auth/auth.service.ts:23,46`). The timing test was kept because the margin is wide (factor 0.5 on medians of 9) and it would only fail if a comparison were skipped again; the unit tests check the call itself |
| S-38 | A valid token for a user that does not exist | `security.e2e` › refuses a correctly signed token for a user that does not exist · answers a token for a user that does not exist with 401 · `jwt.strategy.spec` › answers a user that no longer exists with 401, not 404 · keeps the cache rules for a user that is removed while cached · lets other lookup errors through unchanged | 401 | ✅ fixed: **401 "Account is inactive or does not exist"** on `/auth/me`, `/employees` and `/payroll`, and the user id is no longer echoed. Before: 404 "User #999999 not found". `JwtStrategy.validate` now turns the `NotFoundException` of `findById` into 401; `findById` itself and the 30 second cache are unchanged (`src/modules/auth/jwt.strategy.ts:69`) |

### A08 · Software and Data Integrity Failures (mass assignment, CWE-915)

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-39 | Changing one's own role, status, id, email or password through the profile form | `security.e2e` › mass assignment › PUT /users/me refuses %j (role, status, user_id, email, password) | 400 "property … should not exist"; `/auth/me` still shows the old role, email and status | ✅ |
| S-40 | Submitting a request for someone else, or already approved | `security.e2e` › POST /requests refuses %j (user_id, request_status, reviewed_by) | 400 and no row created | ✅ |
| S-41 | Updating another assignee's progress, or another user's password | `security.e2e` › PUT /tasks/:id/completion cannot name another assignee · PATCH /users/me/password cannot target another user | 400, nothing changed | ✅ |
| S-42 | A public applicant setting their own status | `security.e2e` › a job application cannot set its own status | 400 and no application stored | ✅ |
| S-43 | Unknown fields and parameters in general | `cross-cutting.e2e` › rejects fields that are not part of a form · rejects unknown query parameters · `app-setup.spec` › refuses unknown body fields with a 400 in the error shape · `dto-validation.spec` | 400 (`whitelist` + `forbidNonWhitelisted`) | ✅ |

### A09 · Security Logging and Monitoring Failures

| ID | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|
| S-44 | Changes made by HR leave no trace | `employees.e2e` › records the HR changes in the activity log · does not log reads or failed changes · `activity-log.interceptor.spec` · `auth-users-logs.int` › writes an entry and lists it newest first with the actor · keeps the entry, without an actor, when the user is hard-deleted | Every create, update and delete is logged with its actor | ✅ |
| S-45 | Passwords written to the activity log | `activity-log.interceptor.spec` › never records the auth routes (login carries passwords) | The auth routes are never logged; the log stores the path, not the body | ✅ |

---

## 🐞 Security findings among the 21 issues found earlier

These come from the bug table in `TESTING.md` (numbers in brackets). All of them are fixed; each one is
still covered by the test that found it, which now passes as a normal test.

| ID | OWASP | Threat | How it is tested (file › test) | Expected | Actual |
|---|---|---|---|---|---|
| S-46 (#3) | A01 | **Manager report scope leak:** a manager saw department peers who report to another manager (attendance, balances, reviews, tasks, dashboard) | `reports.e2e` › shows a manager only the people in the reporting line · applies the reporting line to the dashboard too · `reports.int` › limits a manager to the reporting line · keeps the attendance report of a manager to the reporting line | Only the reporting line | ✅ fixed |
| S-47 (#4) | A01 | A manager with nobody reporting to them saw the whole department | `reports.e2e` › a manager with nobody reporting to them › is refused even though he belongs to a department · is refused when they have no department at all | 403 | ✅ fixed |
| S-48 (#5) | A01 | A manager could assign a task to anyone in the company | `tasks.e2e` › forbids a manager from assigning a task outside the team · `tasks.service.spec` › assignee scope | 403 | ✅ fixed |
| S-49 (#6) | A04 | A review could set a request back to `pending` while recording a reviewer | `leave.e2e` › rejects a review that sets the status to pending · `requests.service.spec` | 400 | ✅ fixed |
| S-50 (#15) | A01 | The new request notification (with the request details) went to the department manager, who may not review it | `events.int` › notifies the manager who is allowed to review the request | Only the reporting line manager is notified | ✅ fixed |
| S-51 (#18) | A07 | **Stale token of a deactivated user:** the access token stayed valid for up to 30 seconds (JwtStrategy cache) | `employees.e2e` › rejects the access token of the deleted employee right away · `jwt.strategy.spec` › stops accepting a deactivated account as soon as the change is announced · uses the new role right after a role change is announced | 401 on the next request | ✅ fixed |
| S-52 (#19) | A04 | A valid PDF with an invalid form stayed in `uploads/` forever (disk filling by an anonymous user) | `recruitment.e2e` › does not keep the CV when the form is invalid · `upload-cleanup.interceptor.spec` | The file is deleted | ✅ fixed |

Issues #7, #8, #9, #10, #11 and #12 returned 500 for bad input; they are fixed and tested in their
modules (see `TESTING.md`). They are robustness issues rather than security issues, so they are not repeated here.

---

## 🕳️ Not covered by tests

| OWASP | Why | What would cover it |
|---|---|---|
| A06 · Vulnerable and Outdated Components | No automated test checks the dependency versions | `npm audit` in CI, or a dependency scanner |
| A10 · Server-Side Request Forgery | The server only calls URLs from its own configuration (`ROCKETCHAT_URL`, `JITSI_BASE_URL`); no request takes a URL from the user. `profile_image` is stored as text and never fetched by the server | Nothing to test today; a test is needed if a feature starts fetching user URLs |
| WebSocket over the network | The gateway's token checks are unit tested (`notifications.gateway.spec`), but not with a real socket.io client | An E2E test with `socket.io-client` |
| Production-only settings | The suites run with `NODE_ENV=test` and the test secrets; HTTPS, the real `CORS_ORIGINS` and the secret strength of the deployment are not tested | A check of the deployed environment |
