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
