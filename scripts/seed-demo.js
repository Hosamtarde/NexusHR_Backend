/**
 * Adds demo data for trying the chatbot: 2 managers, 4 employees, departments,
 * leave balances, requests, tasks, payslips and attendance.
 *
 *   node scripts/seed-demo.js
 *
 * Run `npm run seed` first. Local development only. It is safe to run again:
 * rows that already exist are left alone and nothing is deleted.
 */
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
const HR_EMAIL = 'admin@hrms.com';

// `boss` is the email of the direct manager. `used` is the annual leave taken,
// and matches the approved requests below.
const PEOPLE = [
  {
    email: HR_EMAIL,
    role: 'hr_admin',
    position: 'HR Manager',
    department: 'Human Resources',
    salary: 6000,
    hired: '2020-01-05',
    boss: null,
    used: 0,
  },
  {
    email: 'manager@hrms.com',
    first: 'Khaled',
    last: 'Nasser',
    password: 'manager123',
    role: 'manager',
    position: 'Engineering Manager',
    department: 'Engineering',
    salary: 5500,
    hired: '2021-03-01',
    boss: HR_EMAIL,
    used: 0,
  },
  {
    email: 'manager2@hrms.com',
    first: 'Rana',
    last: 'Saleh',
    password: 'manager123',
    role: 'manager',
    position: 'Marketing Manager',
    department: 'Marketing',
    salary: 5200,
    hired: '2021-06-01',
    boss: HR_EMAIL,
    used: 0,
  },
  {
    email: 'employee@hrms.com',
    role: 'employee',
    position: 'Backend Developer',
    department: 'Engineering',
    salary: 3500,
    hired: '2024-02-01',
    boss: 'manager@hrms.com',
    used: 8,
  },
  {
    email: 'ahmad@hrms.com',
    first: 'Ahmad',
    last: 'Odeh',
    password: 'employee123',
    role: 'employee',
    position: 'Frontend Developer',
    department: 'Engineering',
    salary: 3300,
    hired: '2024-05-01',
    boss: 'manager@hrms.com',
    used: 3,
  },
  {
    email: 'sara@hrms.com',
    first: 'Sara',
    last: 'Hamdan',
    password: 'employee123',
    role: 'employee',
    position: 'Content Writer',
    department: 'Marketing',
    salary: 3000,
    hired: '2023-09-01',
    boss: 'manager2@hrms.com',
    used: 5,
  },
];

const DEPARTMENTS = {
  'Human Resources': HR_EMAIL,
  Engineering: 'manager@hrms.com',
  Marketing: 'manager2@hrms.com',
};

const pad = (value) => String(value).padStart(2, '0');

function isoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

function monthsAgo(months) {
  const now = new Date();
  return isoDate(new Date(now.getFullYear(), now.getMonth() - months, 1));
}

/** The last working days before today, Friday and Saturday being the weekend. */
function lastWorkingDays(count) {
  const days = [];
  const date = new Date();
  while (days.length < count) {
    date.setDate(date.getDate() - 1);
    if (date.getDay() !== 5 && date.getDay() !== 6) days.push(isoDate(date));
  }
  return days;
}

async function findId(db, sql, params) {
  const [rows] = await db.query(sql, params);
  return rows.length ? rows[0].id : null;
}

async function seedPeople(db) {
  const ids = {};
  for (const person of PEOPLE) {
    const sql = 'SELECT user_id AS id FROM users WHERE email = ?';
    let id = await findId(db, sql, [person.email]);
    if (!id) {
      if (!person.password) {
        throw new Error(`${person.email} is missing, run "npm run seed" first`);
      }
      const [result] = await db.query(
        'INSERT INTO users (first_name, last_name, email, password, role) VALUES (?, ?, ?, ?, ?)',
        [
          person.first,
          person.last,
          person.email,
          await bcrypt.hash(person.password, 10),
          person.role,
        ],
      );
      id = result.insertId;
    }
    ids[person.email] = id;
  }
  return ids;
}

async function seedDepartments(db, ids) {
  const departments = {};
  for (const [name, manager] of Object.entries(DEPARTMENTS)) {
    const sql =
      'SELECT department_id AS id FROM departments WHERE department_name = ?';
    let id = await findId(db, sql, [name]);
    if (!id) {
      const [result] = await db.query(
        'INSERT INTO departments (department_name, manager_id) VALUES (?, ?)',
        [name, ids[manager]],
      );
      id = result.insertId;
    }
    departments[name] = id;
  }
  return departments;
}

async function seedProfiles(db, ids, departments) {
  for (const person of PEOPLE) {
    await db.query(
      `INSERT IGNORE INTO employee_profiles
         (user_id, department_id, position, hire_date, basic_salary, reports_to)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        ids[person.email],
        departments[person.department],
        person.position,
        person.hired,
        person.salary,
        person.boss ? ids[person.boss] : null,
      ],
    );
  }
}

/** This year and the next one, so the demo still works after New Year. */
async function seedBalances(db, ids, types, year) {
  for (const person of PEOPLE) {
    for (const type of types.filter((item) => item.payment_type !== 'unpaid')) {
      for (const targetYear of [year, year + 1]) {
        const isAnnual = type.type_name === 'Annual Leave';
        const used = isAnnual && targetYear === year ? person.used : 0;
        await db.query(
          `INSERT IGNORE INTO leave_balances
             (user_id, leave_type_id, year, total_days, used_days)
           VALUES (?, ?, ?, ?, ?)`,
          [
            ids[person.email],
            type.leave_type_id,
            targetYear,
            type.default_days,
            used,
          ],
        );
      }
    }
  }
}

async function seedRequests(db, ids, types, year) {
  const typeId = (name) =>
    types.find((type) => type.type_name === name).leave_type_id;
  const annual = typeId('Annual Leave');
  const sick = typeId('Sick Leave');
  const requests = [
    {
      email: 'employee@hrms.com',
      type: 'leave',
      leave: annual,
      from: `${year}-04-05`,
      to: `${year}-04-09`,
      title: 'Family trip',
      reason: 'Spring family trip',
      status: 'approved',
      by: 'manager@hrms.com',
    },
    {
      email: 'employee@hrms.com',
      type: 'leave',
      leave: annual,
      from: `${year}-09-06`,
      to: `${year}-09-08`,
      title: 'Personal leave',
      reason: 'Personal matters',
      status: 'approved',
      by: 'manager@hrms.com',
    },
    {
      email: 'employee@hrms.com',
      type: 'leave',
      leave: annual,
      from: daysFromNow(20),
      to: daysFromNow(21),
      title: 'Short break',
      reason: 'Two days off',
      status: 'pending',
    },
    {
      email: 'employee@hrms.com',
      type: 'loan',
      amount: 1000,
      months: 5,
      title: 'Laptop loan',
      reason: 'Buying a laptop',
      status: 'rejected',
      by: HR_EMAIL,
    },
    {
      email: 'ahmad@hrms.com',
      type: 'leave',
      leave: annual,
      from: `${year}-07-05`,
      to: `${year}-07-07`,
      title: 'Summer leave',
      reason: 'Summer holiday',
      status: 'approved',
      by: 'manager@hrms.com',
    },
    {
      email: 'ahmad@hrms.com',
      type: 'leave',
      leave: sick,
      from: daysFromNow(3),
      to: daysFromNow(3),
      title: 'Medical check',
      reason: 'Clinic appointment',
      status: 'pending',
    },
    {
      email: 'sara@hrms.com',
      type: 'leave',
      leave: annual,
      from: `${year}-08-02`,
      to: `${year}-08-06`,
      title: 'Summer leave',
      reason: 'Summer holiday',
      status: 'approved',
      by: 'manager2@hrms.com',
    },
    {
      email: 'sara@hrms.com',
      type: 'permission',
      title: 'Leave early',
      reason: 'Leaving two hours early',
      status: 'pending',
    },
  ];

  for (const item of requests) {
    const sql =
      'SELECT request_id AS id FROM requests WHERE user_id = ? AND request_title = ?';
    if (await findId(db, sql, [ids[item.email], item.title])) continue;
    await db.query(
      `INSERT INTO requests
         (user_id, request_type, request_title, leave_type_id, start_date, end_date,
          loan_amount, repayment_period, reason, request_status, reviewed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ids[item.email],
        item.type,
        item.title,
        item.leave ?? null,
        item.from ?? null,
        item.to ?? null,
        item.amount ?? null,
        item.months ?? null,
        item.reason,
        item.status,
        item.by ? ids[item.by] : null,
      ],
    );
  }
}

async function seedTasks(db, ids) {
  const tasks = [
    {
      to: 'employee@hrms.com',
      by: 'manager@hrms.com',
      title: 'Fix the login bug',
      due: daysFromNow(4),
      priority: 'high',
      status: 'in_progress',
      done: 60,
    },
    {
      to: 'employee@hrms.com',
      by: 'manager@hrms.com',
      title: 'Write the API documentation',
      due: daysFromNow(12),
      priority: 'medium',
      status: 'to-do',
      done: 0,
    },
    {
      to: 'employee@hrms.com',
      by: 'manager@hrms.com',
      title: 'Set up the database backup',
      due: daysFromNow(-6),
      priority: 'medium',
      status: 'completed',
      done: 100,
    },
    {
      to: 'ahmad@hrms.com',
      by: 'manager@hrms.com',
      title: 'Build the dashboard page',
      due: daysFromNow(7),
      priority: 'high',
      status: 'in_progress',
      done: 40,
    },
    {
      to: 'sara@hrms.com',
      by: 'manager2@hrms.com',
      title: 'Prepare the newsletter',
      due: daysFromNow(5),
      priority: 'low',
      status: 'to-do',
      done: 0,
    },
  ];

  for (const task of tasks) {
    const sql =
      'SELECT task_id AS id FROM tasks WHERE assigned_by = ? AND task_title = ?';
    if (await findId(db, sql, [ids[task.by], task.title])) continue;
    const [result] = await db.query(
      `INSERT INTO tasks (assigned_by, task_title, description, deadline, task_priority, task_status)
       VALUES (?, ?, 'Demo task', ?, ?, ?)`,
      [ids[task.by], task.title, task.due, task.priority, task.status],
    );
    await db.query(
      'INSERT INTO assigned_tasks (user_id, task_id, completion_percentage) VALUES (?, ?, ?)',
      [ids[task.to], result.insertId, task.done],
    );
  }
}

async function seedPayroll(db, ids) {
  for (const person of PEOPLE) {
    for (const [month, bonus, deduction] of [
      [monthsAgo(2), 0, 0],
      [monthsAgo(1), 200, 50],
    ]) {
      await db.query(
        `INSERT IGNORE INTO payroll_records
           (user_id, basic_salary, bonuses, deductions, net_salary, salary_month)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          ids[person.email],
          person.salary,
          bonus,
          deduction,
          person.salary + bonus - deduction,
          month,
        ],
      );
    }
  }
}

async function seedAttendance(db, ids) {
  const days = lastWorkingDays(5);
  for (const person of PEOPLE) {
    for (const [index, day] of days.entries()) {
      const late = index === 2;
      await db.query(
        `INSERT IGNORE INTO attendance_records
           (user_id, check_in_time, check_out_time, working_hours, attendance_status, attendance_date)
         VALUES (?, ?, '16:00:00', ?, ?, ?)`,
        [
          ids[person.email],
          late ? '08:30:00' : '08:00:00',
          late ? 7.5 : 8,
          late ? 'late' : 'present',
          day,
        ],
      );
    }
  }
}

async function main() {
  const host = process.env.DB_HOST || 'localhost';
  if (process.env.NODE_ENV === 'production' || !LOCAL_HOSTS.includes(host)) {
    throw new Error('demo data is for a local development database only');
  }

  const db = await mysql.createConnection({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    await db.beginTransaction();
    const year = new Date().getFullYear();
    const [types] = await db.query('SELECT * FROM leave_types');
    const ids = await seedPeople(db);
    const departments = await seedDepartments(db, ids);
    await seedProfiles(db, ids, departments);
    await seedBalances(db, ids, types, year);
    await seedRequests(db, ids, types, year);
    await seedTasks(db, ids);
    await seedPayroll(db, ids);
    await seedAttendance(db, ids);
    await db.commit();
    console.log(`Demo data is ready: ${PEOPLE.length} people`);
    for (const person of PEOPLE)
      console.log(`  ${person.role.padEnd(9)} ${person.email}`);
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(`Demo data failed: ${error.message}`);
  process.exit(1);
});
