# Backend changes for the frontend (branch fix/test-findings)

**The API contract is unchanged.** No route, query parameter, request field, response field, enum value, pagination shape, the `{ success, data, timestamp }` wrapper, the error shape, or the auth / refresh / chat credential contract was renamed, removed or moved. The only changes are status codes, messages, access rules and which rows are returned, listed below.

## Status codes and messages

| Endpoint | Before | Now |
|---|---|---|
| `DELETE /tasks/:id` (task with assignees) | 500 | 200, the task and its assignments are deleted |
| `DELETE /departments/:id` (department still has employees) | 500 | 409 `Department #<id> still has <n> employee(s). Move them to another department first.` |
| `DELETE /departments/:id` (still referenced elsewhere, e.g. by an evaluation plan) | 500 | 409 `Department #<id> is still in use and cannot be deleted` |
| `POST /departments`, `PUT /departments/:id` with an unknown `manager_id` | 500 | 400 `User #<id> does not exist` |
| `POST /employees`, `PUT /employees/:id` with an unknown `department_id` | 500 | 400 `Department #<id> does not exist` |
| `POST /tasks`, `PUT /tasks/:id` with duplicate `assigned_user_ids` | 500 | 400 `assigned_user_ids must not contain duplicates` |
| `POST /tasks`, `PUT /tasks/:id` with unknown or inactive `assigned_user_ids` | 500 | 400 `These assignees do not exist or are inactive: <ids>` |
| `POST /tasks`, `PUT /tasks/:id` by a manager assigning someone who is neither themself nor in their reporting line | 201 / 200 | 403 `You can only assign tasks to people who report to you. Not in your team: <ids>` (a manager may still assign themself; HR may assign anyone) |
| `GET /leave-balances/me?year=…`, `POST /leave-balances/calculate?year=…` with an invalid year (e.g. `abc`, `1999`) | 500 | 400 `year must be a whole number between 2000 and 2100` |
| `POST /attendance/check-in` sent twice at the same moment | second one 500 | second one 400 `You have already checked in today` (same as a normal repeat) |
| `PUT /requests/:id/review` with `status: "pending"` | 200 (request stayed pending but got a reviewer) | 400 `status must be one of the following values: approved, rejected` |
| `POST /payroll/generate` for a month that already has a payslip | 400 when the exact same date was sent; another day of the same month was wrongly accepted (second payslip, second loan instalment) | 409 `Payroll for this employee already generated for <YYYY-MM-01>` for any day of that month |
| `DELETE /payroll/:id` for a payslip that paid a loan instalment | 500 | 409 `Payroll record #<id> paid a loan instalment and cannot be deleted` (payslips without an instalment are still deleted) |

## Access rules and returned data

- `GET /attendance/employee/:id`: an **employee** may now read **their own** attendance (their own id); any other id is 403 `You do not have access to this attendance record`. Managers and HR are unchanged. `GET /attendance` (the list) stays manager and HR only.
- Reports for **managers** (`/reports/dashboard`, `/attendance`, `/leave-balances`, `/performance`, `/tasks`): rows now cover only the people in the manager's reporting line (direct and indirect reports), not everyone in their departments and not the manager themself. `?departmentId=` must still be a department of someone in that line (403 otherwise, message unchanged). HR is unchanged.
- Reports for a manager with **nobody reporting to them**: 403 `No employees report to you, so no report scope applies to you` (before: 200 with their whole department).
- Notifications for a new or withdrawn request go to the requester's **direct manager in the reporting line** when that person may review it, otherwise to every active HR admin (before: the department manager, who could get 403 on review).
- Org chart (`GET /org-chart`, `/org-chart/:userId`, `/org-chart/me`, `/org-chart/list`): deactivated users are no longer shown, and are not counted in `directReportsCount` or `total`.
- After `DELETE /employees/:id` (deactivation) or `PATCH /users/:id/role`, tokens already issued to that user are checked again on the next request: a deactivated user gets 401 at once, a new role applies at once (before: up to 30 seconds later).
- `POST /payroll/generate`: `salary_month` is stored and returned as the first day of its month (sending `2026-02-15` returns `"salary_month": "2026-02-01"`). The field and its format are unchanged.

## Ordering and counting (no shape change)

- `GET /notifications`: rows with the same `created_at` are now ordered by id (newest first), so paging never repeats or skips a notification.
- Tasks report and dashboard: cancelled tasks are no longer counted as overdue.
- The "task status changed" notification now shows the readable label for the `to-do` status.
- `POST /recruitment/apply`: when a request fails after the CV was uploaded (for example a validation error), the uploaded file is removed. Responses are unchanged.

## Message text changes (English only)

**No route, field name, enum value, response wrapper, status code, or auth / chat contract changed.** Only the text inside existing string values changed: every message below was the same message in Arabic before and is now in English. The exact Arabic originals are kept in git history at commit `da7cf16` (for example `git show da7cf16:src/modules/notifications/listeners/requests.listener.ts`); they are not repeated here because the repository is now checked to be English only.

Placeholders such as `<name>` are filled in at runtime exactly as before.

### Notifications (`GET /notifications`, the `notification` WebSocket event: `title` and `message`)

| Event | Field | New text | Source file |
|---|---|---|---|
| New request for the approver | `title` | `New request awaiting your decision` | `requests.listener.ts` |
| New request for the approver | `message` | `<name> submitted a <type> request.` | `requests.listener.ts` |
| Request reviewed | `title` | `Your request was approved` / `Your request was rejected` | `requests.listener.ts` |
| Request reviewed | `message` | `<reviewer> approved your <type> request.` / `<reviewer> rejected your <type> request.` | `requests.listener.ts` |
| Request withdrawn | `title` | `A request was withdrawn` | `requests.listener.ts` |
| Request withdrawn | `message` | `<name> withdrew a <type> request before a decision was made.` | `requests.listener.ts` |
| Request type word `<type>` in the three rows above | (part of `message`) | `leave`, `loan`, `permission`, `custom` (`new` when the type is unknown) | `requests.listener.ts` |
| Task assigned | `title` / `message` | `New task` / `<assigner> assigned you the task "<title>".` | `tasks.listener.ts` |
| Task status changed | `title` / `message` | `Task status changed` / `The task "<title>" is now <status>.` | `tasks.listener.ts` |
| Task status word `<status>` | (part of `message`) | `to do`, `in progress`, `completed`, `cancelled` | `tasks.listener.ts` |
| Task completed by all assignees | `title` / `message` | `Task completed` / `All assignees have completed the task "<title>".` | `tasks.listener.ts` |
| Review plan activated (manager) | `title` / `message` | `Reviews awaiting you` / `The plan "<plan>" has started. Please complete the reviews of the employees in your department.` | `performance.listener.ts` |
| Review submitted (employee) | `title` / `message` | `Your review result is ready` / `Your result in "<plan>" is <n>%.` | `performance.listener.ts` |
| Review reopened (manager) | `title` / `message` | `A review was reopened` / `HR reopened the review of <employee> in "<plan>". Your previous answers are kept.` | `performance.listener.ts` |
| Payslip generated | `title` / `message` | `Your payslip is ready` / `Your net salary for <month> is <net>.` | `payroll.listener.ts` |
| Loan installment deducted | `title` / `message` | `Loan installment deducted` / `An installment of <amount> was deducted from your salary for <month>.` | `payroll.listener.ts` |
| Low leave balance | `title` / `message` | `Your leave balance is running low` / `You have <n> day(s) left in your "<leave type>" balance.` | `misc.listener.ts` |
| Direct manager changed (employee) | `title` | `Your direct manager was updated` | `misc.listener.ts` |
| Direct manager changed (employee) | `message` | `<manager> is now your direct manager.` / `You no longer have a direct manager. Please contact HR.` | `misc.listener.ts` |
| New report (new manager) | `title` / `message` | `New employee in your team` / `<employee> now reports to you directly.` | `misc.listener.ts` |
| Report moved away (old manager) | `title` / `message` | `Your team changed` / `<employee> no longer reports to you.` | `misc.listener.ts` |
| Interview scheduled (HR) | `title` | `New interview scheduled` / `Interview rescheduled` | `interview.listener.ts` |
| Interview reminder (HR) | `title` | `Reminder: upcoming interview` | `interview-reminder.listener.ts` |
| Interview scheduled or reminder (HR) | `message` | `Interview with <applicant> for the <position> position on <time>. Room link: <url>` | `interview.listener.ts`, `interview-reminder.listener.ts` |
| Any notification whose sender has no name | (part of `message`) | `Employee` | `recipients.service.ts` |

### Reports (`GET /reports/*`, JSON fields `title`, `columns[].label`, `summary[].label`, `summary[].value`, row values; the same text appears in the Excel and PDF exports)

| Endpoint | Field | New text |
|---|---|---|
| All reports except recruitment | row value `department` when the employee has no department | `No department` |
| `/reports/attendance` | `title` | `Attendance Report` |
| `/reports/attendance` | `columns[].label` | `Employee`, `Department`, `Present days`, `Late days`, `Absent days`, `Leave days`, `Total hours`, `Attendance rate` |
| `/reports/attendance` | `summary[].label` | `Employees`, `Total present days`, `Total absent days`, `Overall attendance rate` |
| `/reports/leave-balances` | `title` | `Leave Balances Report` |
| `/reports/leave-balances` | `columns[].label` | `Employee`, `Department`, `Leave type`, `Entitled`, `Used`, `Remaining`, `Usage rate` |
| `/reports/leave-balances` | `summary[].label` | `Year`, `Balances`, `Balances with <n> days or fewer left`, `Employees without a computed balance` |
| `/reports/payroll` | `title` | `Payroll Report` |
| `/reports/payroll` | `columns[].label` | `Employee`, `Department`, `Month`, `Basic salary`, `Bonuses`, `Deductions`, `Of which loan installments`, `Net salary` |
| `/reports/payroll` | `summary[].label` | `Payslips`, `Months`, `Total basic salary`, `Total bonuses`, `Total deductions`, `Total loan installments`, `Total paid` |
| `/reports/performance` | `title` | `Performance Review Report` |
| `/reports/performance` | `columns[].label` | `Employee`, `Department`, `Review plan`, `Reviewer`, `Status`, `Score`, `Percentage` |
| `/reports/performance` | row value `reviewStatus` | `Pending review`, `Submitted` |
| `/reports/performance` | `summary[].label` | `Reviews`, `Submitted`, `Pending review`, `Average result`, `Highest result`, `Lowest result` |
| `/reports/tasks` | `title` | `Tasks Report` |
| `/reports/tasks` | `columns[].label` | `Employee`, `Department`, `Tasks`, `Completed`, `In progress`, `Overdue`, `Average progress`, `Completion rate` |
| `/reports/tasks` | `summary[].label` | `Employees`, `Total tasks`, `Fully completed`, `Overdue`, `Overall completion rate` |
| `/reports/recruitment` | `title` | `Recruitment Report` |
| `/reports/recruitment` | `columns[].label` | `Position`, `Total applications`, `Under review`, `Shortlisted`, `Interview`, `Accepted`, `Rejected`, `Acceptance rate` |
| `/reports/recruitment` | `summary[].label` | `Positions`, `Total applications`, `Reached the shortlist`, `Reached an interview`, `Accepted`, `Rejected`, `Overall acceptance rate` |
| `/reports/dashboard` | `title` | `Dashboard` |
| `/reports/dashboard` | `columns[].label` | `Department`, `Employees`, `Present today`, `Attendance rate`, `Pending requests`, `Overdue tasks`, `Pending reviews` |
| `/reports/dashboard` | `summary[].label` | `Active employees`, `Present today`, `Pending requests`, `Overdue tasks`, `Pending reviews`, `New job applications` |
| `?format=excel` and `?format=pdf` | the period line | `Period: <from> — <to>`, `Issued on: <date>`; the PDF empty state is `No data in this period` |
| `?format=excel` and `?format=pdf` | `Content-Disposition` `filename*` | Built from the report `title` as before, so it is now English (for example `Attendance Report 2026-11-01_2026-11-30.pdf`); the plain `filename="report_<from>_<to>.<ext>"` is unchanged |

### Emails (no API field; sent to employees and applicants)

The subjects and bodies of all six email templates are now English, and the templates declare `lang="en" dir="ltr"`:

| Email | New subject |
|---|---|
| Application status changed | `Update on your job application — <position>` |
| Interview invitation / rescheduled | `Interview invitation — <position>` / `Your interview was rescheduled — <position>` |
| Interview reminder | `Reminder of your interview — <position>` |
| Request reviewed | `Result of your <leave/loan/permission/custom> request` |
| Payslip generated | `Payslip for <month>` |
| Review submitted | `Performance review result — <plan>` |

### Other text

- **Leave type names created by the migrations** (`GET /leave-types`, `type_name`): a database built from scratch now gets `Annual Leave`, `Sick Leave`, `Emergency Leave` and `Unpaid Leave`. Databases that already ran the migrations keep the names they store; nothing renames existing rows.
- **Demo data** (`npm run seed`): the five criteria categories are now `Work quality`, `Punctuality`, `Teamwork`, `Initiative` and `Discipline`.
- **Swagger examples** (`/api/docs` only, not responses): the notification, review, category, criterion, plan and leave type examples are now English.
- Error messages returned by the API were already English and did not change in this step.
