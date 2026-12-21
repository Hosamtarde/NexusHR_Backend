/**
 * The demo accounts of scripts/seed-demo.js, shared with
 * scripts/link-demo-chat-accounts.js. Local development only.
 */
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

// The two accounts above without a password are created by `npm run seed`
// (src/database/seeds/seed.ts) with these passwords.
const BASE_SEED_PASSWORDS = {
  [HR_EMAIL]: 'admin123',
  'employee@hrms.com': 'employee123',
};

module.exports = { HR_EMAIL, PEOPLE, BASE_SEED_PASSWORDS };
