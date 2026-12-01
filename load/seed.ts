/**
 * Seeds hrms_test for the load tests: about 200 users (HR, managers,
 * employees) with realistic related data, plus a pool of extra accounts used
 * only by the check-in/check-out scenario (one check-in per user per day).
 *
 *   npm run test:load:seed            # defaults
 *   LOAD_POOL=40000 npm run test:load:seed
 *   npm run test:stress:seed          # 650 users and 40000 pool accounts
 *
 * It recreates the database from the migrations first: never point it at a
 * database you want to keep (the helpers refuse names not ending in _test).
 */
import * as bcrypt from 'bcrypt';
import { createConnection, Connection } from 'mysql2/promise';
import { loadTestEnv, mysqlConfig } from '../test/support/test-env';
import { recreateDatabaseWithMigrations } from '../test/support/database';
import {
  HR_COUNT,
  MANAGER_COUNT,
  EMPLOYEE_COUNT,
  LOAD_PASSWORD,
  POOL_FIRST_ID,
  poolSize,
} from './config';

type Row = (string | number | boolean | null | Date)[];

async function insert(
  conn: Connection,
  table: string,
  columns: string[],
  rows: Row[],
  chunk = 1000,
): Promise<void> {
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const placeholders = part
      .map(() => `(${columns.map(() => '?').join(', ')})`)
      .join(', ');
    await conn.query(
      `INSERT INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(', ')}) VALUES ${placeholders}`,
      part.flat(),
    );
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pick = <T>(list: T[], i: number) => list[i % list.length];

async function main(): Promise<void> {
  loadTestEnv();
  const started = Date.now();
  const migrations = await recreateDatabaseWithMigrations();
  const conn = await createConnection(mysqlConfig());

  const hash = await bcrypt.hash(LOAD_PASSWORD, 10); // production cost
  const total = HR_COUNT + MANAGER_COUNT + EMPLOYEE_COUNT;
  const firstNames = [
    'Ahmad',
    'Lina',
    'Omar',
    'Rana',
    'Sami',
    'Hala',
    'Majd',
    'Dana',
    'Yousef',
    'Noor',
  ];
  const lastNames = [
    'Saleh',
    'Haddad',
    'Odeh',
    'Khalil',
    'Nasser',
    'Qasem',
    'Darwish',
    'Amr',
  ];

  // users 1..5 HR, 6..20 managers, 21..200 employees
  const users: Row[] = [];
  const roleOf = (id: number) =>
    id <= HR_COUNT
      ? 'hr_admin'
      : id <= HR_COUNT + MANAGER_COUNT
        ? 'manager'
        : 'employee';
  for (let id = 1; id <= total; id += 1) {
    const role = roleOf(id);
    users.push([
      id,
      pick(firstNames, id),
      pick(lastNames, id * 7),
      `${role}.${id}@load.test`,
      hash,
      role,
      `05991${String(id).padStart(5, '0')}`,
      true,
    ]);
  }
  await insert(
    conn,
    'users',
    [
      'user_id',
      'first_name',
      'last_name',
      'email',
      'password',
      'role',
      'phone_number',
      'status',
    ],
    users,
  );

  // 8 departments; the first 8 managers lead one each, HR leads "Human Resources"
  const departmentNames = [
    'Engineering',
    'Sales',
    'Finance',
    'Support',
    'Marketing',
    'Operations',
    'Legal',
    'Human Resources',
  ];
  const managers = Array.from(
    { length: MANAGER_COUNT },
    (_, i) => HR_COUNT + 1 + i,
  );
  await insert(
    conn,
    'departments',
    ['department_id', 'department_name', 'manager_id'],
    departmentNames.map((name, i) => [i + 1, name, i === 7 ? 1 : managers[i]]),
  );

  const departmentOfManager = (managerId: number) =>
    ((managerId - HR_COUNT - 1) % 7) + 1;
  const profiles: Row[] = [];
  for (let id = 1; id <= total; id += 1) {
    const role = roleOf(id);
    let department: number;
    let reportsTo: number | null;
    if (role === 'hr_admin') {
      department = 8;
      reportsTo = id === 1 ? null : 1;
    } else if (role === 'manager') {
      department = departmentOfManager(id);
      reportsTo = 1;
    } else {
      const manager = managers[(id - 1) % MANAGER_COUNT];
      department = departmentOfManager(manager);
      reportsTo = manager;
    }
    const hireYear = 2015 + (id % 11);
    profiles.push([
      id,
      department,
      reportsTo,
      role === 'employee'
        ? pick(['Developer', 'Analyst', 'Accountant', 'Agent', 'Designer'], id)
        : role === 'manager'
          ? 'Team Lead'
          : 'HR Officer',
      `${hireYear}-${pad((id % 12) + 1)}-01`,
      pick(['full_time', 'full_time', 'part_time', 'contract'], id),
      2500 + (id % 30) * 120,
    ]);
  }
  await insert(
    conn,
    'employee_profiles',
    [
      'user_id',
      'department_id',
      'reports_to',
      'position',
      'hire_date',
      'employment_type',
      'basic_salary',
    ],
    profiles,
  );

  // leave balances for this year, every user x every seeded leave type
  const year = new Date().getFullYear();
  const types = (
    await conn.query('SELECT leave_type_id, default_days FROM leave_types')
  )[0] as {
    leave_type_id: number;
    default_days: number;
  }[];
  const balances: Row[] = [];
  for (let id = 1; id <= total; id += 1) {
    for (const type of types) {
      balances.push([
        id,
        type.leave_type_id,
        year,
        Math.max(type.default_days, 30),
        0,
        id % 5,
        false,
      ]);
    }
  }
  await insert(
    conn,
    'leave_balances',
    [
      'user_id',
      'leave_type_id',
      'year',
      'total_days',
      'carried_over',
      'used_days',
      'is_manual',
    ],
    balances,
  );

  // attendance: the last 22 working days (Friday and Saturday off), not today
  const attendance: Row[] = [];
  const day = new Date();
  let workingDays = 0;
  while (workingDays < 22) {
    day.setDate(day.getDate() - 1);
    if (day.getDay() === 5 || day.getDay() === 6) continue;
    workingDays += 1;
    for (let id = 1; id <= total; id += 1) {
      const roll = (id * 31 + workingDays * 17) % 100;
      if (roll < 2) continue; // absent: no row, as in production
      const late = roll < 10;
      attendance.push([
        id,
        isoDate(day),
        late ? '08:32:00' : '07:55:00',
        '16:30:00',
        late ? 7.97 : 8.58,
        late ? 'late' : 'present',
      ]);
    }
  }
  await insert(
    conn,
    'attendance_records',
    [
      'user_id',
      'attendance_date',
      'check_in_time',
      'check_out_time',
      'working_hours',
      'attendance_status',
    ],
    attendance,
  );

  // requests: 5 per user, mixed types and statuses
  const requests: Row[] = [];
  for (let id = 1; id <= total; id += 1) {
    for (let n = 0; n < 5; n += 1) {
      const kind = pick(
        ['leave', 'permission', 'loan', 'custom', 'leave'],
        id + n,
      );
      const status = pick(
        ['pending', 'approved', 'rejected', 'approved', 'pending'],
        id * 3 + n,
      );
      const month = pad(((id + n) % 12) + 1);
      requests.push([
        id,
        kind,
        kind === 'custom' ? 'Equipment request' : null,
        kind === 'leave' ? 1 : null,
        kind === 'leave' ? `${year}-${month}-10` : null,
        kind === 'leave' ? `${year}-${month}-11` : null,
        kind === 'loan' ? 1200 : null,
        kind === 'loan' ? 6 : null,
        'Seeded for the load test',
        status,
        status === 'pending' ? null : 1,
      ]);
    }
  }
  await insert(
    conn,
    'requests',
    [
      'user_id',
      'request_type',
      'request_title',
      'leave_type_id',
      'start_date',
      'end_date',
      'loan_amount',
      'repayment_period',
      'reason',
      'request_status',
      'reviewed_by',
    ],
    requests,
  );

  // tasks: 10 per manager, each for 3 people of the team
  let taskId = 0;
  const tasks: Row[] = [];
  const assigned: Row[] = [];
  for (const manager of managers) {
    const team = Array.from({ length: total }, (_, i) => i + 1).filter(
      (id) =>
        roleOf(id) === 'employee' &&
        managers[(id - 1) % MANAGER_COUNT] === manager,
    );
    for (let n = 0; n < 10; n += 1) {
      taskId += 1;
      const deadline = new Date();
      deadline.setDate(deadline.getDate() + (n - 4) * 3);
      tasks.push([
        taskId,
        manager,
        `Task ${taskId}`,
        'Seeded task',
        isoDate(deadline),
        pick(['low', 'medium', 'high'], n),
        pick(['to-do', 'in_progress', 'completed'], n),
      ]);
      for (let k = 0; k < 3; k += 1) {
        assigned.push([
          pick(team, n + k),
          taskId,
          pick([0, 25, 50, 100], n + k),
        ]);
      }
    }
  }
  await insert(
    conn,
    'tasks',
    [
      'task_id',
      'assigned_by',
      'task_title',
      'description',
      'deadline',
      'task_priority',
      'task_status',
    ],
    tasks,
  );
  const uniqueAssigned = [
    ...new Map(
      assigned.map((row) => [`${String(row[0])}:${String(row[1])}`, row]),
    ).values(),
  ];
  await insert(
    conn,
    'assigned_tasks',
    ['user_id', 'task_id', 'completion_percentage'],
    uniqueAssigned,
  );

  // notifications: 15 per user, a third unread
  const notifications: Row[] = [];
  for (let id = 1; id <= total; id += 1) {
    for (let n = 0; n < 15; n += 1) {
      notifications.push([
        id,
        pick(['task_assigned', 'request_reviewed', 'payslip_generated'], n),
        'Seeded notification',
        'Seeded for the load test',
        `/requests/${n}`,
        n % 3 !== 0,
      ]);
    }
  }
  await insert(
    conn,
    'notifications',
    ['user_id', 'type', 'title', 'message', 'link', 'is_read'],
    notifications,
  );

  // payroll: the last 3 months for everybody
  const payroll: Row[] = [];
  for (let back = 1; back <= 3; back += 1) {
    const month = new Date();
    month.setDate(1);
    month.setMonth(month.getMonth() - back);
    for (let id = 1; id <= total; id += 1) {
      const basic = 2500 + (id % 30) * 120;
      payroll.push([id, basic, 100, 50, basic + 50, isoDate(month)]);
    }
  }
  await insert(
    conn,
    'payroll_records',
    [
      'user_id',
      'basic_salary',
      'bonuses',
      'deductions',
      'net_salary',
      'salary_month',
    ],
    payroll,
  );

  // performance: one active plan with pending and submitted reviews
  await insert(
    conn,
    'criteria_categories',
    ['category_id', 'category_name', 'description', 'is_active'],
    [
      [1, 'Quality', 'Accuracy of the work', true],
      [2, 'Delivery', 'Meeting the deadlines', true],
    ],
  );
  await insert(
    conn,
    'evaluation_plans',
    [
      'plan_id',
      'plan_name',
      'created_by',
      'period_start',
      'period_end',
      'submission_start',
      'submission_end',
      'plan_status',
    ],
    [
      [
        1,
        `Year ${year}`,
        1,
        `${year}-01-01`,
        `${year}-12-31`,
        `${year}-01-01`,
        `${year + 1}-01-31`,
        'active',
      ],
    ],
  );
  await insert(
    conn,
    'plan_criteria',
    [
      'plan_id',
      'category_id',
      'criteria_text',
      'weight',
      'max_score',
      'display_order',
    ],
    [
      [1, 1, 'Quality of work', 60, 5, 0],
      [1, 2, 'Delivery', 40, 5, 1],
    ],
  );
  const reviews: Row[] = [];
  for (let id = HR_COUNT + 1; id <= total; id += 1) {
    const submitted = id % 3 === 0;
    reviews.push([
      1,
      id,
      submitted ? 'submitted' : 'pending',
      submitted ? 1 : null,
      submitted ? 8 : null,
      submitted ? 80 : null,
    ]);
  }
  await insert(
    conn,
    'performance_reviews',
    [
      'plan_id',
      'reviewed_user_id',
      'review_status',
      'reviewed_by',
      'total_score',
      'final_percentage',
    ],
    reviews,
  );

  // recruitment
  const applications: Row[] = [];
  for (let n = 1; n <= 60; n += 1) {
    applications.push([
      `Applicant ${n}`,
      `applicant.${n}@load.test`,
      '0599000000',
      `seed-${n}.pdf`,
      pick(['Developer', 'Accountant', 'Support Agent'], n),
      pick(['pending', 'shortlisted', 'rejected', 'accepted'], n),
    ]);
  }
  await insert(
    conn,
    'recruitment',
    [
      'applicant_name',
      'email',
      'phone_number',
      'cv_file',
      'applied_position',
      'application_status',
    ],
    applications,
  );

  // the check-in/check-out pool: accounts without a profile, so they do not
  // change any report; only the attendance cycle scenario uses them
  const pool = poolSize();
  const poolRows: Row[] = [];
  for (let n = 0; n < pool; n += 1) {
    const id = POOL_FIRST_ID + n;
    poolRows.push([
      id,
      'Pool',
      String(n),
      `pool.${id}@load.test`,
      hash,
      'employee',
      true,
    ]);
  }
  await insert(
    conn,
    'users',
    [
      'user_id',
      'first_name',
      'last_name',
      'email',
      'password',
      'role',
      'status',
    ],
    poolRows,
    2000,
  );

  await conn.end();
  console.log(
    `[load-seed] ${migrations} migrations, ${total} users (${HR_COUNT} HR, ${MANAGER_COUNT} managers, ${EMPLOYEE_COUNT} employees), ` +
      `${attendance.length} attendance rows, ${requests.length} requests, ${tasks.length} tasks, ` +
      `${notifications.length} notifications, ${payroll.length} payslips, ${pool} pool accounts ` +
      `in ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
