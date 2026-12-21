<div align="center">

<img src="docs/screenshots/nexushr-badge.svg" width="84" alt="NexusHR" />
&nbsp;&nbsp;&nbsp;&nbsp;
<img src="docs/screenshots/logo.png" width="76" alt="Palestine Polytechnic University" />

# NexusHR

### Human Resource Management System 

**Graduation Project — Palestine Polytechnic University**
College of Information Technology and Computer Engineering · Department of IT and Computer Science

[![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![TypeORM](https://img.shields.io/badge/TypeORM-FE0902?style=for-the-badge&logo=typeorm&logoColor=white)](https://typeorm.io/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![Swagger](https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black)](https://swagger.io/)

[![Progress](https://img.shields.io/badge/modules-14%2F14%20completed-brightgreen?style=flat-square)]()
[![Routes](https://img.shields.io/badge/API%20routes-101%20mapped-blue?style=flat-square)]()
[![Tables](https://img.shields.io/badge/DB%20tables-20%20tables%20%C2%B7%2022%20migrations-orange?style=flat-square)]()
[![Screens](https://img.shields.io/badge/UI%20screens-44%20designed-9146FF?style=flat-square)]()
[![Status](https://img.shields.io/badge/status-in%20development-yellow?style=flat-square)]()
[![License](https://img.shields.io/badge/license-private-lightgrey?style=flat-square)]()

</div>

---

## 📖 About the project

**NexusHR** is a modern human resource management system, designed as a simple, effective and affordable alternative to complex global systems (Workday, SAP SuccessFactors) for small and medium-sized companies.

The name comes from **Nexus**, a meeting point. That is exactly what the system does: it connects each employee to their department, attendance, leave balance, tasks, reviews and salary. Everything is connected to everything else.

The system covers the full employee lifecycle: from applying for a job, to attendance tracking, leave and loans, tasks, performance reviews, real-time notifications, exportable reports, and payroll calculation.

| | |
|---|---|
| **Repository** | <https://github.com/Hosamtarde/HRMS> |
| **Backend** | NestJS + TypeScript · MySQL · TypeORM Migrations |
| **Current endpoints** | 101 routes |
| **Tables / migrations** | 20 tables · 22 migrations |
| **Design screens** | 44 screens (4 roles + mobile version + Arabic RTL version) |
| **UI languages** | English (LTR) + Arabic (RTL), every screen has a language switch |

---

## 👥 Team

| Name | Student ID | Role |
|---|---|---|
| **Hosam Tarade** | 231102 | Backend Developer |
| **Mohammed Tarade** | 231101 | Backend Developer |
| **Bahaa Zahedah** | 231114 | Backend Developer |

**Supervisor:** Dr. Hani Salah

---

## 🖼️ UI screenshots (UI / UX)

> All screenshots below come from the project's actual design files. Every screen has an `EN / AR` switch that changes the language, direction and font.

### 🔐 Login

<div align="center">
<img src="docs/screenshots/login.png" width="820" alt="Login screen" />
</div>

---

### 🧑‍💼 HR Admin: full access

<div align="center">
<img src="docs/screenshots/dashboard-hr.png" width="860" alt="HR Admin dashboard" />
<p><em>Dashboard: daily indicators, pending requests and the activity log</em></p>
</div>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/employees.png" alt="Employees list" /><p align="center"><em>Employee management</em></p></td>
<td width="50%"><img src="docs/screenshots/departments.png" alt="Departments" /><p align="center"><em>Department management</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/employee-profile.png" alt="Employee profile" /><p align="center"><em>Employee profile</em></p></td>
<td><img src="docs/screenshots/attendance.png" alt="Attendance" /><p align="center"><em>Attendance</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/requests.png" alt="Requests" /><p align="center"><em>Requests (leave / loan / permission)</em></p></td>
<td><img src="docs/screenshots/request-review.png" alt="Request review" /><p align="center"><em>Reviewing and approving a request</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/leave-types.png" alt="Leave types" /><p align="center"><em>Leave types and their policies</em></p></td>
<td><img src="docs/screenshots/leave-balances.png" alt="Leave balances" /><p align="center"><em>Annual leave balances</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/payroll.png" alt="Payroll" /><p align="center"><em>Monthly payroll generation</em></p></td>
<td><img src="docs/screenshots/payslip.png" alt="Payslip" /><p align="center"><em>Detailed payslip</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/loan-repayments.png" alt="Loan repayments" /><p align="center"><em>Loan installment schedule</em></p></td>
<td><img src="docs/screenshots/recruitment.png" alt="Recruitment" /><p align="center"><em>Job applications</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/application-detail.png" alt="Application detail" /><p align="center"><em>Job application details and CV</em></p></td>
<td><img src="docs/screenshots/tasks.png" alt="Tasks" /><p align="center"><em>Task management</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/org-chart.webp" alt="Org chart tree view" /><p align="center"><em>Org chart: tree view</em></p></td>
</tr>
</table>

---

### 📈 Performance reviews

<table>
<tr>
<td width="50%"><img src="docs/screenshots/performance-plan.png" alt="Build an evaluation plan" /><p align="center"><em>Building a review plan: criteria, weights and the submission window</em></p></td>
<td width="50%"><img src="docs/screenshots/performance-reviews.png" alt="Reviews list" /><p align="center"><em>Following reviews: who submitted and who has not yet</em></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/performance-submit.png" alt="Submit a review" /><p align="center"><em>Filling in an employee review: the manager scores each criterion</em></p></td>
</tr>
</table>

---

### 👔 Manager: department manager

<div align="center">
<img src="docs/screenshots/dashboard-manager.png" width="860" alt="Manager dashboard" />
<p><em>Manager dashboard: what awaits their decision, and their team's status today</em></p>
</div>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/manager-approvals.png" alt="Manager approvals" /><p align="center"><em>Requests awaiting approval</em></p></td>
<td width="50%"><img src="docs/screenshots/manager-review.png" alt="Manager review" /><p align="center"><em>Deciding on a request from a team member</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/manager-team.png" alt="Manager team" /><p align="center"><em>Department team</em></p></td>
<td><img src="docs/screenshots/manager-attendance.png" alt="Manager attendance" /><p align="center"><em>Team attendance</em></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/manager-tasks.png" alt="Manager tasks" /><p align="center"><em>Assigning tasks and following completion rates</em></p></td>
</tr>
</table>

---

### 👤 Employee: self-service

<div align="center">
<img src="docs/screenshots/dashboard-employee.png" width="860" alt="Employee dashboard" />
<p><em>Employee dashboard: check-in, leave balance and their tasks</em></p>
</div>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/new-request.png" alt="New request" /><p align="center"><em>Submitting a new request</em></p></td>
<td width="50%"><img src="docs/screenshots/my-requests.png" alt="My requests" /><p align="center"><em>My requests and their status</em></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/my-attendance.png" alt="My attendance" /><p align="center"><em>My attendance record</em></p></td>
<td><img src="docs/screenshots/my-leave-balance.png" alt="My leave balance" /><p align="center"><em>My leave balance</em></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/my-payslips.png" alt="My payslips" /><p align="center"><em>My payslips</em></p></td>
</tr>
</table>

---

### 🌐 Applicant: job applicant (no login)

<div align="center">
<img src="docs/screenshots/careers.png" width="820" alt="Careers page" />
<p><em>Public careers page: apply and upload a CV without an account</em></p>
</div>

---

### 📱 Mobile version · 🌍 Arabic version (RTL)

<table>
<tr>
<td width="25%"><img src="docs/screenshots/mobile-home.png" alt="Mobile home" /><p align="center"><em>Home: mobile</em></p></td>
<td width="25%"><img src="docs/screenshots/mobile-checkin.png" alt="Mobile check-in" /><p align="center"><em>Check-in: mobile</em></p></td>
<td width="50%"><img src="docs/screenshots/dashboard-hr-rtl.png" alt="Arabic RTL dashboard" /><p align="center"><em>The same dashboard in Arabic (RTL)</em></p></td>
</tr>
</table>

---

### 🎨 Design system

<div align="center">
<img src="docs/screenshots/components.png" width="700" alt="Component library" />
<p><em>Component library: colors, fonts, buttons, fields, tables and badges</em></p>
</div>

---

### 🔔 Notifications and 📊 reports

<table>
<tr>
<td width="50%"><img src="docs/screenshots/notifications.png" alt="Notifications" /><p align="center"><em>Notification center: arrives instantly without reloading the page</em></p></td>
<td width="50%"><img src="docs/screenshots/reports.png" alt="Reports" /><p align="center"><em>Reports: on screen or exported to Excel / PDF</em></p></td>
</tr>
</table>

---

## 🏗️ Tech stack

| Layer | Technology |
|---|---|
| **Backend** | NestJS + TypeScript |
| **Database** | MySQL + TypeORM (Migrations) |
| **Authentication** | JWT (Access + Refresh Tokens) |
| **Authorization** | Role-Based Access Control (RBAC) |
| **API Documentation** | Swagger / OpenAPI |
| **Real-time** | Socket.IO Gateway (WebSocket): pushes notifications instantly |
| **Events** | EventEmitter2: decouples the modules from each other |
| **Email** | Nodemailer + Handlebars templates |
| **Exports** | ExcelJS (XLSX) · Puppeteer (PDF) |
| **File Uploads** | Multer (CV uploads with type/size validation) |
| **Security** | Helmet, Rate Limiting (Throttler) |
| **Containerization** | Docker + Docker Compose |
| **API Testing** | Postman |
| **Frontend** *(planned)* | ReactJS + Bootstrap |

---

## 👤 User roles

The system supports 4 roles with increasing permissions:

```
Applicant  →  Employee  →  Manager  →  HR Admin
```

| Role | Permissions |
|---|---|
| **Applicant** | Applies for jobs and follows the application status, without logging in |
| **Employee** | Personal data, attendance, submitting requests, leave balance, payslips, tasks, review results and notifications |
| **Manager** | Everything an Employee can do + approving/rejecting their team's requests, following team attendance, managing tasks, reviewing the performance of their department's employees, and reports for **their own department only** |
| **HR Admin** | Full access: employees, departments, leave types and balances, payroll, recruitment, review plans, roles, and all reports |

---

## 🗄️ Database design (ERD)

<div align="center">
<img src="docs/screenshots/erd.png" width="600" alt="Database ERD" />
</div>

---

## 📦 Modules (following the work plan)

| # | Module | Status | Highlights |
|---|---|---|---|
| 0 | **Setup** | ✅ | NestJS, MySQL, TypeORM, Docker, Auth Base |
| 1 | **Authentication & Users** | ✅ | JWT + Refresh Tokens, Guards, Roles, Rate Limiting |
| 2 | **Department Management** | ✅ | CRUD + a manager linked to each department |
| 3 | **Attendance Management** | ✅ | Check-in/out, automatic working hours, no duplicate day |
| 4 | **Employee Management** | ✅ | Creating an employee (User + Profile) in one transaction, Soft Delete |
| 5 | **Requests** | ✅ | One unified table (Leave/Loan/Permission/Custom) + review + deleting a pending request |
| 5.1 | **Leave Types & Balances** | ✅ | Leave policies, annual balance calculation, automatic deduction on approval |
| 5.2 | **Loan Repayments** | ✅ | Automatic installment schedule as soon as a loan is approved |
| 6 | **Recruitment** | ✅ | Public application without an account + CV upload with type and size checks |
| 7 | **Task Management** | ✅ | Many-to-Many relation, multiple assignees, completion rate per employee |
| 8 | **Payroll Management** | ✅ | Automatic net salary from 4 deduction sources linked to 3 modules |
| 9 | **Performance Evaluation** | ✅ | 5 tables, plans with criteria whose weights add up to 100, weighted final percentage |
| 10 | **Notifications** | ✅ | 13 events from 8 modules, instant push over WebSocket, and email |
| 11 | **Reports & Analytics** | ✅ | 7 reports, each as JSON / Excel / PDF from the same endpoint |
| 12 | **RBAC: final review** | ✅ | Manager scope from the tree, token rotation, hardened file uploads, Swagger locked in production |
| 13 | **Org Chart** | ✅ | `reports_to` column, recursive queries, cycle prevention, a single root, tree and list views |
| 14 | **Data Integrity** | ⏳ | Unique constraints, locks, indexes, consistent dates |
| 15 | **Training Recommendations** | 📋 Planned | Suggest courses from review gaps |
| 16 | **Chatbot** | ⏳ | The NexusHR assistant answers questions about the user's own data, with the user's permissions, on the website and in Rocket.Chat (a direct message to `chatbot`) |

---

## 🧮 Key business rules

These rules are the core of the system, not just CRUD:

### 1️⃣ Absence is not stored, it is derived

The `attendance_records` table only has a row when the employee actually checks in. That means **an absence has no record**. So the payroll module computes it:

```
For each day of the month:
   ❌ skip it if it is a weekend day (Friday / Saturday)
   ❌ skip it if it is before the employee's hire date  (hire_date)
   ❌ skip it if it is after today                    (the month is not over yet)
   ❌ skip it if there is an attendance record for that day
   ❌ skip it if an approved leave covers that day
   ✅ otherwise → an absent day
```

> **Important:** the leave counted here includes **every payment type** (paid / half-paid / unpaid). If paid leave were excluded, it would be deducted twice: once as leave and once as absence.

### 2️⃣ Net salary = basic + allowances − four deduction sources

```
net_salary = basic_salary + bonuses
           − ( monthly loan installment
             + unpaid leave deduction
             + half-paid leave deduction
             + absent days deduction )
```

Rounding happens **once**, on the total of the deductions, not on each item, to avoid decimal differences.

### 3️⃣ The loan installment schedule is generated automatically, nobody types it

When a manager or HR Admin approves a loan request through `PUT /requests/:id/review`, the full installment schedule is generated in the same **transaction**:

```typescript
if (dto.status === RequestStatus.APPROVED && request.request_type === RequestType.LOAN) {
  await this.loanRepaymentsService.generateSchedule(manager, request);
}
```

The `loan_repayments` table is **read-only**: no POST, PUT or DELETE. The installments are later **consumed** (not created) by `POST /payroll/generate`.

### 4️⃣ The leave balance is checked before approval and deducted after it

When a leave request is submitted, the available balance is checked immediately:

```
400 Insufficient balance. Requested 40 days, available 14.
```

After approval the days move from `available_days` to `used_days`, inside a transaction with a lock (`pessimistic_write`) that prevents two requests of the same employee from being approved at the same time.

### 5️⃣ Review criteria are fixed with the plan, not with the system

The criteria are **not written in the code**: HR defines them. They belong to a **review plan**, not to the system as a whole, so that if HR changes the criteria after a quarter, the previous quarter's results still make sense.

```
final_percentage = Σ ( score ÷ max_score × weight )
```

Example of a plan with three criteria (`max_score = 5` for each):

| Criterion | Weight | Score | Calculation | Result |
|---|---|---|---|---|
| Work quality | 40 | 4 / 5 | 4 ÷ 5 × 40 | 32.00 |
| Teamwork | 30 | 5 / 5 | 5 ÷ 5 × 30 | 30.00 |
| Punctuality | 30 | 3 / 5 | 3 ÷ 5 × 30 | 18.00 |
| **Total** | **100** | — | — | **80.00** |

Both are stored: the raw score (12 of 15) for auditing, and the weighted percentage (80.00) to compare employees.

**Plan lifecycle:** `draft` → `active` → `closed`

- **`draft`**: HR is still building it. Editing and deleting are allowed. No review sheet exists yet
- **`active`**: the criteria are frozen, and a `pending` sheet is created for every employee in scope
- **`closed`**: a read-only record

**The weights are checked on activation, not on save**, so HR can save an incomplete draft and finish it the next day. The comparison is done in hundredths:

```typescript
if (Math.round(total * 100) !== TOTAL_WEIGHT * 100)
```

because a `decimal` comes back from TypeORM as a string, and because `33.33 + 33.33 + 33.34` is not exactly `100` in floating point.

### 6️⃣ A manager is reviewed, but not by themself

A manager gets a review sheet like any employee, but **HR fills it in**:

```
If the reviewed person is the department manager  →  the reviewer must be an HR Admin
Otherwise                                         →  the reviewer must be the employee's department manager
```

The comparison uses `departments.manager_id`, not "the manager's department", so a former manager who is still an employee of the department cannot review.

### 7️⃣ Submission goes one way

Once the manager submits, they cannot edit. **Only HR** can reopen through `PATCH /performance/reviews/:id/reopen`, and then:

- the status goes back to `pending` and the computed result is cleared
- **but the scores stay filled in**: the manager fixes the mistake instead of filling in every criterion again
- it is refused if the plan is `closed` or the window has ended

A review the manager can change whenever they like has no value.

### 8️⃣ Ownership is checked before the status

When a request is deleted or a review is submitted, the order is deliberate: the code checks **permission first**, then the status, because the opposite would leak through the error message whether another person's record exists and what state it is in.

### 9️⃣ The modules do not know that notifications exist

The requests module does not import the notifications module, and neither do tasks or payroll. Each one just **emits an event**:

```typescript
this.eventEmitter.emit(NOTIFICATION_EVENTS.REQUEST_REVIEWED, { ... });
```

The notifications module listens. As a result, notifications could be removed from the system entirely without touching a single line of business logic.

**Two rules that must never be broken:**

**Emit after the commit, not inside it.** If the event were emitted inside the transaction and an error then caused a rollback, the approval would be cancelled, but the employee would already have been notified about a decision that never happened.

**Every listener swallows its own errors.** A failed notification must never fail the operation that caused it. An employee's request should not fail because the mail server was down.

### 🔟 A notification arrives without reloading the page

`NotificationsGateway` verifies the JWT **when the connection opens**, because a WebSocket does not carry headers with each message like HTTP does. After that it puts the connection into a **room** named after the user id:

```
user:5
```

So if an employee has the system open on a laptop and a phone at the same time, both are in the same room and both receive it, without any extra code. The alternative (keeping a `Map<userId, socket>` by hand) would make each new connection replace the previous one.

**Email is sent for four events only**, not all fourteen. If everything sent an email, employees would stop reading our emails within a week.

> **The reason email exists at all is the job applicant:** `notifications.user_id` is a required foreign key to `users`, and an applicant **has no account**. An in-app notification is technically impossible for them, so email is the only channel that reaches them.

### 1️⃣1️⃣ One report, three formats

Every report returns **the same structure**: columns, rows and a summary. An interceptor reads `?format=` and hands the result to the Excel or PDF exporter:

```
GET /reports/attendance?from=2026-09-01&to=2026-10-25            → JSON
GET /reports/attendance?from=2026-09-01&to=2026-10-25&format=excel → XLSX
GET /reports/attendance?from=2026-09-01&to=2026-10-25&format=pdf   → PDF
```

The service **does not know** which format was requested, and the exporter **does not know** where the numbers came from. So the query is written once, and an eighth report gets all three formats for free.

**No new table in the whole module.** A report that needs its own table means an earlier module is missing something, not that reports need their own storage.

**Why the PDF goes through a browser:** ordinary PDF libraries write Arabic letters **disconnected and reversed**, because Arabic needs letter shaping and direction, which is the job of a full layout engine. Chrome already does it, so we generate HTML and print it. One browser starts on the first request and stays up, with a new page for each report.

### 1️⃣2️⃣ The scope is computed once, not seven times

`ReportScopeGuard` decides, **before** any report runs, which departments the user may see, using `departments.manager_id` and not the user's own department:

| User | Scope |
|---|---|
| HR Admin | All departments |
| Manager | The departments they actually manage |
| Manager asking for a department that is not theirs | An explicit `403`, not a silent switch to their own department |

If every report computed its own scope, the same logic would be repeated seven times, and the day an eighth report is added and someone forgets it, a hole opens without anyone noticing.

**Two deliberate exceptions:** the **payroll** report is HR only (salary is personal, not operational information), and the **recruitment** report is HR only (an applicant has no department, so a scope means nothing for it).

### 1️⃣3️⃣ The org chart is the source of permissions, not just a screen

Before this module the system only knew the **department manager**. That is a different question from **this employee's manager**, and every permission in the system is built on the second one.

A single column, `employee_profiles.reports_to`, points to `users(user_id)`, and the whole tree is built from it with a recursive query:

```sql
WITH RECURSIVE subtree AS (
  SELECT user_id, reports_to, 0 AS depth FROM employee_profiles WHERE user_id = ?
  UNION ALL
  SELECT c.user_id, c.reports_to, s.depth + 1 FROM employee_profiles c
  JOIN subtree s ON c.reports_to = s.user_id WHERE s.depth < 10
)
```

**Four rules enforced in code:**

- **No cycles**: the check runs against **the employee's whole subtree**, not just their direct manager. One check covers "their own manager" and long loops together
- **A single root**: the organization cannot split into two separate trees
- **A pessimistic lock** when the manager changes, so two concurrent changes cannot build a broken tree
- **A depth limit of 10** on every recursive query: a safety net if a cycle ever gets into the data despite everything

`departments.manager_id` is still there, but **for display only**: all permissions moved to `reports_to`.

### 1️⃣4️⃣ The role is not enough: ask the right question

Before the org chart, the strongest check we could write was "is their role manager?". As a result **any manager could approve any request in the company**, see everyone's attendance, and open anyone's record.

Now all of these ask the right question:

```typescript
const inScope = await this.orgChartService.isInSubtree(reviewerId, request.user_id);
```

**HR is exempt** because HR is the root of the tree: every employee is already inside its subtree, and the explicit exemption covers the case where a second HR user who is not the root is added.

### 1️⃣5️⃣ Tokens are rotated, and reusing one is a sign of theft

The refresh token is stored **as a hash** in the `refresh_tokens` table, not as plain text. If the database leaks, what is in it cannot be used to log in.

Every refresh revokes the used token and issues a new one. So if someone steals a token and uses it, and the real owner then uses it too, we see **a revoked token being used**. That is a sign of theft, so we revoke **all** of the user's tokens and force them to log in again.

`POST /auth/logout` now **really revokes** instead of returning a message and leaving the token valid for a whole week.

### 1️⃣6️⃣ The file extension and type are both written by the browser

The CV upload filter used to accept the file if **either** condition passed, so an executable named `cv.pdf` got through.

The fix has three layers:

1. **Both** conditions must pass
2. After saving, we read **the first five bytes** of the actual file: every PDF starts with `%PDF-`. Otherwise we delete it and answer `400`
3. The stored name is `randomUUID()`, not `Date.now()`, so two uploads in the same millisecond cannot overwrite each other, and colleagues' file names cannot be guessed

---

---

## 🛡️ Quality and security practices

| Feature | Description |
|---|---|
| **TypeORM Migrations** | Database changes tracked in numbered files instead of relying on automatic `synchronize` |
| **Global Exception Filter** | Every error comes back in one shape: `statusCode`, `message`, `path`, `timestamp`, and unexpected errors (500) log a full stack trace |
| **Event-Driven Architecture** | Modules emit events without knowing who listens: notifications are fully separated from business logic |
| **WebSocket Authentication** | The JWT is verified on connection, and each user has a private room: nobody hears anyone else's notifications |
| **Graceful Degradation** | A failed notification, email or real-time push never fails the original operation |
| **Global Validation Pipe** | Automatic, strict validation of all incoming data through DTOs with `forbidNonWhitelisted` |
| **Nested Validation** | Nested arrays (plan criteria, review scores) are protected by `@ValidateNested` + `@Type` together |
| **Response Interceptor** | Every successful response has the same shape: `{ success, data, timestamp }` |
| **Swagger / OpenAPI** | Complete interactive documentation of every endpoint |
| **Helmet** | Standard HTTP security headers against common attacks |
| **Rate Limiting** | A general limit of 10 requests/minute, and a stricter one (5 requests/minute) on `/auth/login` against brute force |
| **RBAC** | Every sensitive endpoint protected by the right role through `@Roles()` + `RolesGuard` |
| **Transactional Operations** | Sensitive operations (creating an employee, approving a loan, activating a plan, submitting a review) run in a transaction |
| **Pessimistic Locking** | Locks on the leave balance, the plan and the review, to prevent double activation or double submission |
| **Database-level Constraints** | `UNIQUE(plan_id, reviewed_user_id)` and composite primary keys: the rules are guarded by the database, not by the code alone |
| **Composite Indexes** | Composite indexes on the frequent list queries instead of a full table scan |
| **Soft Delete** | Accounts and categories are deactivated instead of deleted, to keep the related history |
| **Ownership-based Filtering** | Each user sees only their own data (unless they are a Manager/HR Admin) |
| **Cross-Module Integration** | Payroll reads from Employees, Requests and Attendance to compute the net salary automatically |
| **Centralized Enums** | All enums in one file, `common/enums/enums.ts`: a single source of truth |
| **Aggregation in SQL** | Reports compute with `SUM` and `GROUP BY` in the database, instead of loading thousands of rows into memory |
| **Parallel Queries** | The dashboard runs 5 queries with `Promise.all` instead of one JOIN that produces a Cartesian product |
| **Scope Guard** | The visibility scope is computed once before the report, so a new report cannot forget it |
| **Subtree-based Scoping** | A manager's scope comes from the `reports_to` tree, so a team lead inside a department gets a correct scope, not an empty one |
| **Refresh Token Rotation** | Rotated on every refresh, and detected reuse revokes all of the user's tokens |
| **Hashed Token Storage** | Tokens are stored as SHA-256: a database leak does not give valid sessions |
| **Magic-byte Validation** | The real file signature is checked, not the extension and mimetype the browser writes |
| **Randomized File Names** | Uploaded files are named `randomUUID()`: no overwrites and no guessing |
| **Recursion Depth Guard** | Every recursive query is limited to ten levels, so the server cannot hang if a cycle gets in |
| **Environment-aware Swagger** | The interactive documentation runs in development only and is locked in production |
| **Explicit CORS Origins** | A list of origins from an environment variable instead of `*`, because the system sends tokens |
| **Bilingual UI (EN/AR)** | Every screen supports English (LTR) and Arabic (RTL) with an instant switch |

---

## 🚀 Running locally

### Requirements
- [Node.js](https://nodejs.org/) (v18 or newer)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### Steps

```bash
# 1. Clone the project
git clone https://github.com/Hosamtarde/HRMS.git
cd HRMS/backend

# 2. Install the packages
npm install

# 3. Download the browser used for PDF generation (once)
npx puppeteer browsers install chrome

# 4. Set up the environment variables
cp .env.example .env

# 5. Start the database (MySQL + phpMyAdmin)
docker compose up -d

# 6. Run the migrations (build the tables)
npm run migration:run

# 7. Add the initial data (users + review criteria categories)
npm run seed

# 8. Start the server
npm run start:dev
```

**The mail variables** are needed in `.env` for email notifications to work (any SMTP server, Mailtrap for testing):

```env
MAIL_HOST=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USER=...
MAIL_PASS=...
MAIL_FROM="NexusHR <no-reply@nexushr.local>"
```

> If they are not set, the system keeps working fully: the email fails quietly and is logged, and the in-app notification is delivered as usual.

| Service | URL |
|---|---|
| **API** | `http://localhost:3000` |
| **Interactive Swagger documentation** | `http://localhost:3000/api/docs` |
| **phpMyAdmin** | `http://localhost:8080` |

### 🔑 Demo accounts (after `npm run seed`)

| Role | Email | Password |
|---|---|---|
| HR Admin | `admin@hrms.com` | `admin123` |
| Employee | `employee@hrms.com` | `employee123` |

The seed also adds **5 ready-made criteria categories** (work quality, punctuality, teamwork, initiative, discipline), and it can be run again without conflicts.

---

## 🤖 Chatbot (the NexusHR assistant)

The NexusHR assistant is a ready-made language model (Gemini) with **tool calling**: no training, and the model never touches the database.

1. The user sends a question to `POST /chatbot/message` with their own token, or as a direct message to the Rocket.Chat user `chatbot` (see [Connecting the chatbot to Rocket.Chat](#-connecting-the-chatbot-to-rocketchat))
2. The model picks a tool from the list of the user's role (`chatbot.tools.ts`)
3. The backend runs it by calling its own REST API **with the same token**, so every guard applies
4. The model turns the result into a sentence

| Role | Can ask about |
|---|---|
| Employee | Their own leave, requests, tasks, manager, attendance and payslips, and a colleague's position |
| Manager | The above, and the requests, tasks, attendance and leave of their team. No salaries |
| HR Admin | All employees, including salaries |

**Setup:** put a key from [Google AI Studio](https://aistudio.google.com/apikey) in `.env` as `GEMINI_API_KEY`. `GEMINI_MODELS` lists the models in order of preference: when one is overloaded, the next one answers.

> ⚠️ On the free tier Google may use the content to improve its products: use demo data only.

**Demo data:** `node scripts/seed-demo.js` (after `npm run seed`) adds two managers, three employees and their data. It refuses to run on a database that is not local. Then, with the backend and Rocket.Chat running, `node scripts/link-demo-chat-accounts.js` logs in once as each demo user so their Rocket.Chat accounts are created or linked (one line per user, no passwords or tokens printed, local backend only).

**Good to know:**
- The last 5 questions of each user are kept in memory for 30 minutes, so follow-up questions work. A restart clears them
- The assistant only reads: it cannot submit or approve anything
- `test/e2e/chatbot.e2e-spec.ts` checks the permissions with a model that asks for everything, and `test/e2e/chatbot-webhook.e2e-spec.ts` does the same through the Rocket.Chat webhook

### 🔌 Connecting the chatbot to Rocket.Chat

Employees talk to the assistant inside Rocket.Chat by sending a direct message to the user `chatbot`. The notification bot `nexa` is not involved: it only sends notifications.

```
Employee --DM--> @chatbot (Rocket.Chat)
                     |  Outgoing WebHook: POST <backend>/chatbot/webhook  { token, user_id, channel_id, message_id, text, ... }
                     v
              NexusHR backend
                1. checks token == CHATBOT_WEBHOOK_TOKEN, answers 200 at once
                2. finds the active user whose users.chat_user_id == user_id
                3. signs a 2-minute access token for that user (role from the database)
                4. runs the assistant with that token: every tool goes through the normal guards
                5. POST /api/v1/chat.postMessage { roomId: channel_id, text } as the chatbot account
                     |
                     v
Employee <--reply-- @chatbot
```

**Variables** (names only; the values live in `.env` and are never committed):

| Variable | Use |
|---|---|
| `CHATBOT_WEBHOOK_TOKEN` | Shared secret: the same value as the Token of the outgoing webhook. Empty disables the webhook (503) |
| `CHATBOT_ROCKETCHAT_USER_ID` | The Rocket.Chat user id of the `chatbot` account |
| `CHATBOT_ROCKETCHAT_TOKEN` | A Personal Access Token of the `chatbot` account |
| `ROCKETCHAT_URL` | Already used by the notifications; the replies go to the same server |
| `GEMINI_API_KEY` | The language model, as for `POST /chatbot/message` |

**Rocket.Chat admin steps:**

1. Administration → Users → New: create a user named `chatbot` with the `bot` role. Log in as it (or use the admin "create token" option) and create a **Personal Access Token** in My Account → Personal Access Tokens. Put its user id and token in `CHATBOT_ROCKETCHAT_USER_ID` and `CHATBOT_ROCKETCHAT_TOKEN`
2. Administration → Integrations → New → **Outgoing WebHook**:
   - Event Trigger: **Message Sent**
   - Enabled: on
   - Channel: `@chatbot` (only direct messages sent to the chatbot)
   - URLs: the backend base URL + `/chatbot/webhook`, for example `http://host.docker.internal:3000/chatbot/webhook`
   - Post as: `chatbot`
   - Token: the value of `CHATBOT_WEBHOOK_TOKEN` (a long random string)
3. Restart the backend after changing `.env`

> ⚠️ When Rocket.Chat runs in Docker and the backend runs on the host, the webhook URL must use `host.docker.internal`, not `localhost`: inside the container `localhost` is the container itself.

**Who can use it:** only an employee whose NexusHR account is linked to a Rocket.Chat account (`users.chat_user_id`). The link is made when the employee is created, or at their first login. Anyone else gets a short message telling them to contact HR, and no tool runs. For the demo accounts, run `node scripts/link-demo-chat-accounts.js`. When an account is created or linked, the backend also opens the direct room with `chatbot` (`im.create`), so employees find it in their list; if Rocket.Chat refuses (for example the `bot` role lacks the permission to create direct messages), a warning is logged and nothing else changes. When that room has no message yet (`im.history`), the chatbot posts one short welcome message in English and Arabic, because Rocket.Chat hides an empty direct room from the list; if the history cannot be read, no welcome is sent.

**Language of the fixed replies:** the short replies that do not come from the model (not linked, too many messages, still working, too long, busy, error) are in Arabic when the message contains any Arabic character, otherwise in English. The "still working" notice is sent once per running question; further messages sent meanwhile are ignored.

**Limits:** 10 messages a minute per Rocket.Chat user (the route skips the per-IP limit, because every call comes from the Rocket.Chat server), one question at a time per user, 500 characters per message, and a repeated `message_id` is answered once. Replies are cut at 4000 characters. The logs hold the user id, the tool names, the outcome and the time, never the question, the answer or a token.

> ⚠️ The Gemini free-tier warning above applies here too: on the free tier Google may use the content to improve its products, so use demo data only.

---

## 🐳 Set up Rocket.Chat

The Rocket.Chat server used for the notifications and the chatbot runs from [`docker-compose.rocketchat.yml`](docker-compose.rocketchat.yml) (Rocket.Chat 8.9.0 and a one-node MongoDB 8.0 replica set). What the chatbot does with it is explained in [Connecting the chatbot to Rocket.Chat](#-connecting-the-chatbot-to-rocketchat); this section only lists the setup steps.

> ⚠️ The compose file pins Rocket.Chat 8.9.0: do not change it to `latest`. `docker compose -f docker-compose.rocketchat.yml down -v` deletes all chat data (users, rooms, messages, tokens).

**1. Start it**

```bash
docker compose -f docker-compose.rocketchat.yml up -d
```

The services start in this order (handled by `depends_on`): `mongodb` (must become `healthy`), `mongo-init` (prepares the replica set and exits; `Exited (0)` is normal), then `rocketchat`. Wait about a minute and open `http://localhost:3100` (the container listens on 3000 and is mapped to 3100 on the host).

To use another port, set `ROCKETCHAT_PORT` and `ROCKETCHAT_ROOT_URL` together; if only the port changes, Rocket.Chat warns that the Site URL is still `http://localhost:3100`. For example, for port 3101:

```powershell
$env:ROCKETCHAT_PORT = "3101"; $env:ROCKETCHAT_ROOT_URL = "http://localhost:3101"
docker compose -f docker-compose.rocketchat.yml up -d
```

```bash
ROCKETCHAT_PORT=3101 ROCKETCHAT_ROOT_URL=http://localhost:3101 docker compose -f docker-compose.rocketchat.yml up -d
```

The setup wizard has four steps:

1. **Admin info:** full name, username, email and password. The password needs at least 14 characters, at least one lowercase letter, one uppercase letter, one number and one symbol, and no character repeated more than 3 times in a row.
2. **Organization info:** organization name, industry, size and country (any values work).
3. **Register your workspace:** the wizard asks for an email and agreement to the terms, and sends that email to Rocket.Chat.
4. **Awaiting confirmation:** shows a security code that should match the one in the confirmation email. The wizard may wait for the email confirmation, so use an email address you can read.

**2. Create the two bot users** in Administration → Users → New:

| User | Roles | Used for |
|---|---|---|
| `nexa` | `user`, `bot`, `admin` | Notifications |
| `chatbot` | `user`, `bot` | The assistant ([chatbot section](#-chatbot-the-nexushr-assistant)) |

The New user form already selects the `user` role: keep it, add `bot`, and add `admin` for `nexa`. For the password, use **Set manually**. For both, turn off **Require password change** and **Join default channels**. Choose the passwords yourself; they are never written in this repository.

**3. Create a Personal Access Token for each of them:** sign in once as the user (a private window keeps the admin signed in), open My Account → Personal Access Tokens, create a token, and copy the user id and the token into `.env`:

| User | User id | Token |
|---|---|---|
| `nexa` | `ROCKETCHAT_BOT_USER_ID` | `ROCKETCHAT_BOT_TOKEN` |
| `chatbot` | `CHATBOT_ROCKETCHAT_USER_ID` | `CHATBOT_ROCKETCHAT_TOKEN` |

> ⚠️ The token is shown only once. Never commit it or paste it in a chat, an issue or a document.

- If Personal Access Tokens is missing, grant **Create Personal Access Tokens** to the role in Administration → Permissions
- If the backend log warns about `im.create`, grant **Create Direct Messages** to the `bot` role

**4. The other `.env` values** (names only, see `.env.example`):

| Variable | Value |
|---|---|
| `ROCKETCHAT_URL` | `http://localhost:3100` |
| `ROCKETCHAT_TOKEN_SECRET` | Must equal `CREATE_TOKENS_FOR_USERS_SECRET` on the Rocket.Chat server. The compose file does not set it, so leave it empty: `POST /auth/refresh` then returns `chat: null` |
| `GEMINI_API_KEY` | The language model key (see the [chatbot section](#-chatbot-the-nexushr-assistant)) |
| `CHATBOT_WEBHOOK_TOKEN` | A random string of about 40 characters, also used in step 5 |

Generate `CHATBOT_WEBHOOK_TOKEN` with one of these:

```powershell
-join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
```

```bash
openssl rand -hex 20
```

Start (or restart) the backend after saving `.env`.

**5. Outgoing webhook** in Administration → Integrations → New → **Outgoing WebHook**:

- Event Trigger: **Message Sent**
- Enabled: on
- Channel: `@chatbot`
- URLs: `http://host.docker.internal:3000/chatbot/webhook` (use the real host and port of the backend; `localhost` does not work, because inside the container it is the container itself)
- Token: the value of `CHATBOT_WEBHOOK_TOKEN`
- Post as: `chatbot`
- Impersonate user: off

**6. Demo data and links**

```bash
node scripts/seed-demo.js
node scripts/link-demo-chat-accounts.js
```

**7. Quick test:** sign in to Rocket.Chat as a linked user, open the direct message with `chatbot` and ask about the leave balance.

**Troubleshooting**

| Problem | What to check |
|---|---|
| No answer | The History tab of the outgoing webhook, the backend log, and that the URL uses `host.docker.internal` |
| `401` in the webhook history | The Token of the integration is not the same as `CHATBOT_WEBHOOK_TOKEN` |
| `503` in the webhook history | `CHATBOT_WEBHOOK_TOKEN` is empty, or the backend was not restarted after `.env` changed |
| The `chatbot` room does not show up | Rocket.Chat hides an empty direct room until a message arrives; the chatbot sends a welcome message when it can (see [Connecting the chatbot to Rocket.Chat](#-connecting-the-chatbot-to-rocketchat)). Otherwise search for `chatbot` and send the first message |
| "Not linked" reply | The user never signed in through NexusHR: sign in once on the website, or run `node scripts/link-demo-chat-accounts.js` for the demo accounts |
| Warning that the Site URL is `http://localhost:3100` while you use another port | `ROCKETCHAT_PORT` was changed without `ROCKETCHAT_ROOT_URL`: set both (see step 1) and run `docker compose -f docker-compose.rocketchat.yml up -d` again |
| The page comes up blank | Restart the whole project, not the `rocketchat` container alone: `docker compose -f docker-compose.rocketchat.yml restart` |

---

## 💬 Password sync with Rocket.Chat

The system password and the Rocket.Chat password must be the same, and they are synced automatically:

| Event | What happens |
|---|---|
| `POST /employees` | A Rocket.Chat account is created with the same password that was sent |
| `POST /auth/login` | After verification, the user is logged in to Rocket.Chat with the same email and password; if that fails (an old account or a different password), the Rocket.Chat password is set to the system password and the login is retried. The response contains `chat: { user_id, auth_token }` or `chat: null` |
| `POST /auth/refresh` | Returns `chat` with a new token without the password, but only if `ROCKETCHAT_TOKEN_SECRET` is set (the same value as `CREATE_TOKENS_FOR_USERS_SECRET` on the Rocket.Chat server); otherwise it returns `chat: null` and the frontend keeps its current token |
| `PATCH /users/me/password` and `PATCH /users/:id/password` | After the system password changes, the Rocket.Chat password is set |

If Rocket.Chat is not running, login and password changes still succeed, the failure is logged (without the password), and the sync is retried on the next login.

**Settings required in Rocket.Chat** (Administration → Settings → Accounts): the password policy must allow at least 6 characters on creation (new system passwords are at least 8 characters), and it is better to disable `Allow Password Change` so users cannot change their password only inside Rocket.Chat. This is also explained in the comments of `.env.example`.

---

## 🗃️ Working with the database (migrations)

The project uses **TypeORM Migrations** instead of generating the tables automatically:

```bash
# After adding/changing any entity
npm run migration:generate -- src/database/migrations/DescriptiveName

# Apply the migrations to the database
npm run migration:run

# Show the status of every migration
npm run migration:show

# Revert the last migration (when needed)
npm run migration:revert
```

**Database backup** (keeping the text encoding intact):

```bash
docker exec hrms_mysql mysqldump -u hrms_user -phrms_pass --default-character-set=utf8mb4 hrms_db > backup.sql
```

---

## 🔑 API endpoints

> 📘 The complete interactive documentation is available at `/api/docs` once the project runs. Current total: **101 routes**.

### Authentication
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/auth/login` | Log in *(limited to 5 attempts/minute)* | Public |
| `POST` | `/auth/refresh` | Refresh with rotation: the old token is revoked | Public |
| `GET` | `/auth/me` | Current user data | 🔒 Logged in |
| `POST` | `/auth/logout` | Real logout: revokes all of the user's tokens | 🔒 Logged in |

### Users
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/users/me` | My profile | 🔒 Logged in |
| `PUT` | `/users/me` | Edit my data | 🔒 Logged in |
| `PATCH` | `/users/me/password` | Change password | 🔒 Logged in |
| `PATCH` | `/users/:id/password` | Set a new password for a user (same account) and sync it with Rocket.Chat | 🔒 HR Admin |
| `PATCH` | `/users/:id/role` | Set a user's role *(you cannot change your own role)* | 🔒 HR Admin |

### Departments
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/departments` | List all departments | 🔒 Logged in |
| `GET` | `/departments/:id` | Show one department | 🔒 Logged in |
| `POST` | `/departments` | Add a department | 🔒 HR Admin |
| `PUT` | `/departments/:id` | Edit a department (including setting a manager) | 🔒 HR Admin |
| `DELETE` | `/departments/:id` | Delete a department | 🔒 HR Admin |

### Attendance
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/attendance/check-in` | Check in (once a day) | 🔒 Logged in |
| `POST` | `/attendance/check-out` | Check out + compute working hours | 🔒 Logged in |
| `GET` | `/attendance` | Attendance records: **a manager sees only their subtree** | 🔒 Manager / HR Admin |
| `GET` | `/attendance/employee/:id` | Records of one employee: `403` outside the manager's subtree | 🔒 Manager / HR Admin |

### Employees
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/employees` | List all employees | 🔒 HR Admin |
| `GET` | `/employees/:id` | Show one employee | 🔒 HR Admin |
| `POST` | `/employees` | Create a new employee (User + Profile in a transaction) | 🔒 HR Admin |
| `PUT` | `/employees/:id` | Edit an employee | 🔒 HR Admin |
| `DELETE` | `/employees/:id` | Deactivate an employee account (Soft Delete) | 🔒 HR Admin |

### Requests (Leave / Loan / Permission / Custom)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/requests` | Submit a new request (with a balance check for leave) | 🔒 Logged in |
| `GET` | `/requests` | Requests: an employee sees their own, a manager their subtree, HR everything | 🔒 Logged in |
| `GET` | `/requests/:id` | Show one request | 🔒 Request owner or Manager/HR |
| `PUT` | `/requests/:id/review` | Approve or reject *(generates the installment schedule for loans)*: only inside the reviewer's subtree, and never on your own request | 🔒 Manager / HR Admin |
| `DELETE` | `/requests/:id` | Delete a **pending** request only | 🔒 Request owner or Manager/HR |

### Leave Types & Balances
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/leave-types` | List leave types and their policies | 🔒 Logged in |
| `GET` | `/leave-types/:id` | Show a leave type | 🔒 Logged in |
| `POST` | `/leave-types` | Add a leave type | 🔒 HR Admin |
| `PUT` | `/leave-types/:id` | Edit a leave type | 🔒 HR Admin |
| `DELETE` | `/leave-types/:id` | Delete a leave type | 🔒 HR Admin |
| `GET` | `/leave-balances/me` | My balance | 🔒 Logged in |
| `GET` | `/leave-balances` | List leave balances *(filter `?year=`)* | 🔒 HR Admin |
| `GET` | `/leave-balances/:id` | Show one balance | 🔒 HR Admin |
| `PUT` | `/leave-balances/:id` | Edit a balance by hand | 🔒 HR Admin |
| `POST` | `/leave-balances/calculate` | Compute/renew the annual balances of all employees | 🔒 HR Admin |

### Loan Repayments *(read-only)*
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/loan-repayments/loan/:id` | Installment schedule of one loan | 🔒 Loan owner or HR Admin |

### Recruitment
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/recruitment/apply` | Submit a job application + upload a CV | 🌐 **Public (no login)** |
| `GET` | `/recruitment` | List all job applications | 🔒 HR Admin |
| `GET` | `/recruitment/:id` | Show one job application | 🔒 HR Admin |
| `GET` | `/recruitment/:id/cv` | Download the CV as a PDF file | 🔒 HR Admin |
| `PUT` | `/recruitment/:id/status` | Update the application status | 🔒 HR Admin |
| `DELETE` | `/recruitment/:id` | Delete a job application | 🔒 HR Admin |

### Tasks
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/tasks` | Create a task and assign it to several employees | 🔒 Manager / HR Admin |
| `GET` | `/tasks` | List tasks (the user's tasks, or all for Manager/HR) | 🔒 Logged in |
| `GET` | `/tasks/:id` | Show one task | 🔒 Logged in |
| `PUT` | `/tasks/:id` | Edit the task details | 🔒 Manager / HR Admin |
| `PUT` | `/tasks/:id/status` | Update the task status | 🔒 Manager / HR Admin |
| `PUT` | `/tasks/:id/completion` | Update the employee's own completion rate | 🔒 The assigned employee |
| `DELETE` | `/tasks/:id` | Delete a task | 🔒 Manager / HR Admin |

### Payroll
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/payroll/generate` | Generate payroll (for one employee or for everyone) | 🔒 HR Admin |
| `GET` | `/payroll` | List all payroll records | 🔒 HR Admin |
| `GET` | `/payroll/me` | My payslips | 🔒 Logged in |
| `GET` | `/payroll/employee/:id` | Payroll records of one employee | 🔒 HR Admin |
| `GET` | `/payroll/:id` | One payslip | 🔒 HR Admin |
| `PUT` | `/payroll/:id` | Edit a payslip | 🔒 HR Admin |
| `DELETE` | `/payroll/:id` | Delete a payslip | 🔒 HR Admin |

### Performance: criteria categories
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/performance/categories` | List the active categories *(filter `?includeInactive=true`)* | 🔒 Logged in |
| `GET` | `/performance/categories/:id` | Show one category | 🔒 HR Admin |
| `POST` | `/performance/categories` | Add a category | 🔒 HR Admin |
| `PUT` | `/performance/categories/:id` | Edit a category | 🔒 HR Admin |
| `DELETE` | `/performance/categories/:id` | **Deactivate** a category (`is_active = false`) | 🔒 HR Admin |

### Performance: review plans
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/performance/plans` | List the plans | 🔒 Manager / HR Admin |
| `GET` | `/performance/plans/:id` | A plan with its criteria in order | 🔒 Manager / HR Admin |
| `POST` | `/performance/plans` | Create a plan + its criteria in one transaction | 🔒 HR Admin |
| `PUT` | `/performance/plans/:id` | Edit: **only while `draft`** | 🔒 HR Admin |
| `PATCH` | `/performance/plans/:id/activate` | Activate: check the weights + create the review sheets | 🔒 HR Admin |
| `PATCH` | `/performance/plans/:id/close` | Close the plan | 🔒 HR Admin |
| `DELETE` | `/performance/plans/:id` | Delete: **only while `draft`** | 🔒 HR Admin |

### Performance: reviews
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/performance/reviews/pending` | Still waiting to be filled in | 🔒 Manager / HR Admin |
| `GET` | `/performance/reviews/me` | My results, **submitted only** | 🔒 Logged in |
| `GET` | `/performance/reviews/employee/:userId` | An employee's review history across plans | 🔒 Manager / HR Admin |
| `GET` | `/performance/reviews/:id` | One review with its score details | 🔒 Its owner, their manager or HR Admin |
| `PUT` | `/performance/reviews/:id/submit` | Submit the scores + the calculation in a transaction | 🔒 Manager / HR Admin |
| `PATCH` | `/performance/reviews/:id/reopen` | Reopen a submitted review | 🔒 HR Admin |

### Notifications
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/notifications` | My notifications *(filter `?unreadOnly=true` and pagination)* | 🔒 Logged in |
| `GET` | `/notifications/count` | Unread count | 🔒 Logged in |
| `PATCH` | `/notifications/read-all` | Mark all as read | 🔒 Logged in |
| `PATCH` | `/notifications/:id/read` | Mark one notification as read | 🔒 Notification owner |
| `DELETE` | `/notifications/read` | Delete all read notifications | 🔒 Logged in |
| `DELETE` | `/notifications/:id` | Delete a notification | 🔒 Notification owner |

> **No route has `@Roles`**: a notification belongs to exactly one person, so access is checked by ownership, not by role. And there is no `POST`: notifications are created from events, nobody writes them by hand.
>
> **Real-time channel:** `ws://localhost:3000/notifications` sends a `notification` event as soon as any notification is created.

### Reports *(all support `?format=excel` and `?format=pdf`)*
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/reports/dashboard` | A live snapshot per department: employees, present today, pending work | 🔒 Manager / HR Admin |
| `GET` | `/reports/attendance` | Attendance, lateness, absence and hours per employee + attendance rate | 🔒 Manager / HR Admin |
| `GET` | `/reports/leave-balances` | Entitled, used and remaining per employee and leave type | 🔒 Manager / HR Admin |
| `GET` | `/reports/payroll` | Basic, bonuses, deductions and net, with the loan installments broken out | 🔒 **HR Admin only** |
| `GET` | `/reports/performance` | Review results + who has not been reviewed yet | 🔒 Manager / HR Admin |
| `GET` | `/reports/tasks` | Assigned, completed and overdue + two different completion rates | 🔒 Manager / HR Admin |
| `GET` | `/reports/recruitment` | The application funnel per position | 🔒 **HR Admin only** |

> Every report (except `dashboard`) requires `?from=YYYY-MM-DD&to=YYYY-MM-DD`, with a check that `to` is not before `from`. They accept `?departmentId=` as a filter, but a manager cannot ask for a department that is not theirs.

### Org Chart
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/org-chart` | The whole tree: two levels with the number of reports per node | 🔒 Logged in |
| `GET` | `/org-chart/me` | My manager, my peers, my reports, and the chain of responsibility above me | 🔒 Logged in |
| `GET` | `/org-chart/list` | A flat table with search, filters and pagination *(`?q=` `?departmentId=` `?managerId=`)* | 🔒 Logged in |
| `GET` | `/org-chart/:userId` | The branch of one employee | 🔒 Logged in |
| `PUT` | `/org-chart/:userId/manager` | Set a manager: refuses cycles and a second root | 🔒 HR Admin |

> **Everyone can read** the org chart: knowing who reports to whom is public information inside the organization. What is protected is the details (salary, reviews, balance), not the existence of the person.

### Chatbot
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/chatbot/message` | Ask the assistant a question, in Arabic or English | 🔒 Employee / Manager / HR |
| `POST` | `/chatbot/webhook` | Called by Rocket.Chat only: a direct message to `chatbot`; the answer is posted back in the chat | 🔑 Shared secret (`CHATBOT_WEBHOOK_TOKEN`) |

### Activity Log
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/activity-logs` | Activity log | 🔒 HR Admin |

---

## 🌳 Project structure (backend)

```
src/
├── common/
│   ├── decorators/      # @Roles(), @CurrentUser()
│   ├── dto/             # PaginationDto
│   ├── enums/           # all enums in one central file
│   ├── filters/         # HttpExceptionFilter (one error shape)
│   ├── guards/          # JwtAuthGuard, RolesGuard
│   └── interceptors/    # ResponseInterceptor (one response shape)
├── database/
│   ├── data-source.ts   # TypeORM CLI settings (for the migrations)
│   ├── migrations/      # 22 migration files, numbered by date
│   └── seeds/           # initial demo data
├── modules/
│   ├── auth/            # login, JWT, token rotation, rate limiting
│   │   └── refresh-token.entity.ts
│   ├── users/           # user data management
│   ├── departments/     # department management
│   ├── org-chart/       # the org chart: the source of the permission scope
│   ├── attendance/      # attendance
│   ├── employees/       # employee management (Transaction + Soft Delete)
│   ├── requests/        # leave/loan/permission requests
│   ├── leave-types/     # leave type policies
│   ├── leave-balances/  # annual balances and their calculation
│   ├── loan-repayments/ # loan installment schedules (read-only)
│   ├── recruitment/     # recruitment and CV uploads
│   ├── tasks/           # task management (Many-to-Many)
│   ├── payroll/         # payroll calculation
│   ├── activity-logs/   # activity log
│   ├── mail/            # sending email + Handlebars templates
│   │   └── templates/      # email templates
│   ├── performance/     # performance reviews, split by function
│   │   ├── categories/     # entity · dto/ · service · controller
│   │   ├── plans/          # plan and criteria · dto/ · service · controller
│   │   ├── reviews/        # review and scores · dto/ · service · controller
│   │   ├── performance.constants.ts
│   │   └── performance.module.ts
│   ├── notifications/   # notifications: the listening hub for the whole system
│   │   ├── listeners/      # 6 listeners: requests, tasks, performance, payroll, misc, email
│   │   ├── dto/
│   │   ├── notification.entity.ts
│   │   ├── notifications.gateway.ts   # WebSocket
│   │   └── recipients.service.ts      # who must hear this event
│   └── reports/         # reports
│       ├── services/       # 7 reports, one file each
│       ├── export/         # Excel + PDF + template + NexusHR logo
│       ├── interfaces/     # ReportResult · ReportScope
│       ├── report-scope.guard.ts
│       └── report-format.interceptor.ts
├── app.module.ts
└── main.ts              # Helmet, Validation, Swagger, Filters, Interceptors
```

```
docs/
└── screenshots/         # design screenshots used in this file
```

> **A note on the layout:** most modules keep their files flat because they have 4-6 files. Only the `performance` module is split into folders by function (categories / plans / reviews) because it has 15+ files and three independent groups of routes.

---

## 🔄 Team workflow (Git)

Each unit is developed on its own branch, and a pull request is opened for review before merging into `main`. Each of us commits **under their own identity**, even when the work happens on a single machine.

### Merged branches

```
main
 ├── feature/auth · departments · attendance · employees · requests
 ├── feature/leave-management · recruitment · tasks · payroll
 ├── feature/performance · notifications · reports
 ├── feature/org-chart                → merged (#19)
 ├── fix/security-hardening           → merged (#21)
 └── fix/data-integrity               → in progress
```

Branch names: `feature/<name>` for features, `fix/<name>` for fixes.
Commit names: [Conventional Commits](https://www.conventionalcommits.org/): `feat:` · `fix:` · `chore:` · `docs:` · `test:`

---

### 1️⃣ Start from an up-to-date `main`

```bash
git checkout main
git pull origin main
git checkout -b fix/data-integrity
```

### 2️⃣ Set the author identity **before the first commit**

> ⚠️ This is the step we forget most often. If you forget it, the commits are written under the name of the machine's owner.

```bash
git config --local user.name "<github-username>"
git config --local user.email "<github-email>"
git config --local --list | grep user
```

| Member | Account name | Email |
|---|---|---|
| Hosam Tarade | `Hosamtarde` | The machine default |
| Mohammed Tarade | `mohammadtar-1` | `mohammadtaradeh990@gmail.com` |
| Bahaa Zahedah | — | — |

### 3️⃣ Write, build, commit

```bash
npm run build                      # must pass before any commit
git add <files>
git commit -m "fix(scope): summary line" -m "a paragraph explaining why, not what"
git log -1 --pretty=format:"%an <%ae>%n%s"    # check the author name
```

### 4️⃣ Push and open a PR

```bash
git push -u origin fix/data-integrity
```

If the branch must be pushed **with another member's account**:

```bash
git remote set-url origin https://<username>@github.com/Hosamtarde/HRMS.git
git push -u origin fix/data-integrity
# and when you are done
git remote set-url origin https://github.com/Hosamtarde/HRMS.git
```

### 5️⃣ After the merge: clean up and update

```bash
git checkout main
git pull origin main

npm install
npm run build
npm run migration:run              # important: there may be a new migration

git branch -d fix/data-integrity
git push origin --delete fix/data-integrity

git config --local --unset user.name
git config --local --unset user.email
```

---

### 🔧 Fixing common mistakes

**A commit went to `main` by mistake**: move it to a branch and reset main:

```bash
git stash
git branch fix/my-branch
git reset --hard origin/main
git checkout fix/my-branch
git stash pop
```

**The commits were written under the wrong name**: re-stamp them all:

```bash
git config --local user.name "<correct name>"
git config --local user.email "<correct email>"
git rebase --exec "git commit --amend --no-edit --reset-author" main
git push --force-with-lease origin <branch>
```

**The push was rejected (non-fast-forward):**

```bash
git pull --rebase origin main
```

**To see what is on the branch before the PR:**

```bash
git log --oneline main..<branch>
git rev-list --count main..<branch>
git diff --stat main..<branch>
```

**The "X added N commits" line on GitHub** shows who **pushed**, not who wrote. The author shows on the commit itself, and contribution statistics are counted from the author's email.

---

## 🧭 Next steps

- [x] ~~**Module 10 — Notifications**~~ ✅
- [x] ~~**Module 11 — Reports & Analytics**~~ ✅
- [x] ~~**Module 12 — RBAC**~~ ✅ — manager scope from the tree, token rotation, hardened uploads, Swagger locked, CORS
- [x] ~~**Module 13 — Org Chart**~~ ✅ — tree and list, cycle prevention, a single root, manager change notification
- [ ] **Module 14 — Data Integrity** *(in progress)*
  - `UNIQUE(user_id, attendance_date)`: two clicks on "check in" create two rows
  - `UNIQUE(user_id, salary_month)`: generating a salary twice deducts the loan installment twice
  - A pessimistic lock on the request row during review
  - `working_hours` from `float` to `decimal`
  - A single `getToday()` in local time: the night shift is recorded on yesterday's date
  - Four missing indexes + replacing `DATE(column)` with a half-open range
  - Pagination for the lists that return the whole table
- [ ] **Module 15 — Training Recommendations**: suggest courses from recurring review gaps, with a human review before it reaches the employee
- [ ] **Module 16 — Chatbot** *(in progress)*: `POST /chatbot/message` works for the three roles, and so does a direct message to `chatbot` in Rocket.Chat (outgoing webhook); the chat window on the website is left
- [ ] **Remaining technical debt:**
  - Deductions are stored as one total, so only the loan installment can be broken out
  - Opening the annual leave balances is still manual: it needs a scheduled job at the start of the year and on hiring
  - `TASK_DUE_SOON` needs a scheduled daily job
  - The report scope is still by department, not by person: tightening it needs changes in seven services
- [ ] **Performance measurement**: load a large dataset, then measure with k6 before any optimization
- [ ] **Redis**: a queue for payroll generation, distributed rate limiting, and refresh token storage
- [ ] **Testing**: a complete Postman collection once the backend is finished
- [ ] **Frontend**: ReactJS + Bootstrap based on the design files

---

<div align="center">

**Palestine Polytechnic University © 2026**

</div>
