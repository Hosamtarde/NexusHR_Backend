import type { Request } from 'autocannon';
import { LOAD_PASSWORD } from './config';

export interface LoadUser {
  user_id: number;
  email: string;
  role: 'hr_admin' | 'manager' | 'employee';
  token: string;
}

export interface Fixtures {
  users: LoadUser[];
  /** Pool accounts for check-in/check-out, with tokens. */
  pool: LoadUser[];
}

export interface Scenario {
  name: string;
  description: string;
  /** Pages the report's response-time target applies to. */
  mainPage: boolean;
  requests(fixtures: Fixtures): Request[];
  /** Runs before each measured level (for example to reset state). */
  reset?(): Promise<void>;
}

type Context = Record<string, unknown>;

const json = { 'content-type': 'application/json' };
const auth = (user: LoadUser) => ({ authorization: `Bearer ${user.token}` });

/** Round robin over a list, shared by every connection of a run. */
function rotator<T>(list: T[]) {
  let next = 0;
  return () => list[next++ % list.length];
}

/** Gives each connection its own user, picked once, round robin. */
function perConnection(list: LoadUser[]) {
  const nextUser = rotator(list);
  return (context: Context): LoadUser => {
    context.user ??= nextUser();
    return context.user as LoadUser;
  };
}

const get = (path: string, users: LoadUser[]): Request[] => {
  const userOf = perConnection(users);
  return [
    {
      method: 'GET',
      path,
      setupRequest: (req, context) => ({
        ...req,
        headers: auth(userOf(context as Context)),
      }),
    },
  ];
};

const managersAndHr = (f: Fixtures) =>
  f.users.filter((u) => u.role !== 'employee');
const employees = (f: Fixtures) => f.users.filter((u) => u.role === 'employee');

export function buildScenarios(resetPool: () => Promise<void>): Scenario[] {
  return [
    {
      name: 'login',
      description:
        'POST /auth/login (bcrypt cost 10), rotating over the 200 seeded users',
      mainPage: true,
      requests: (f) => {
        const nextUser = rotator(f.users);
        return [
          {
            method: 'POST',
            path: '/auth/login',
            setupRequest: (req) => ({
              ...req,
              headers: json,
              body: JSON.stringify({
                email: nextUser().email,
                password: LOAD_PASSWORD,
              }),
            }),
          },
        ];
      },
    },
    {
      name: 'auth-me',
      description: 'GET /auth/me, every role',
      mainPage: false,
      requests: (f) => get('/auth/me', f.users),
    },
    {
      name: 'attendance-list',
      description:
        'GET /attendance?limit=20 as managers (subtree scope) and HR',
      mainPage: true,
      requests: (f) => get('/attendance?page=1&limit=20', managersAndHr(f)),
    },
    {
      name: 'checkin-checkout',
      description:
        'POST /attendance/check-in then check-out, a fresh pool account per cycle',
      mainPage: false,
      reset: resetPool,
      requests: (f) => {
        const nextUser = rotator(f.pool);
        return [
          {
            method: 'POST',
            path: '/attendance/check-in',
            setupRequest: (req, context) => {
              const user = nextUser();
              (context as Context).user = user;
              return { ...req, headers: auth(user) };
            },
          },
          {
            method: 'POST',
            path: '/attendance/check-out',
            setupRequest: (req, context) => ({
              ...req,
              headers: auth((context as Context).user as LoadUser),
            }),
          },
        ];
      },
    },
    {
      name: 'requests-list',
      description: 'GET /requests?limit=20, every role (scope by role)',
      mainPage: true,
      requests: (f) => get('/requests?page=1&limit=20', f.users),
    },
    {
      name: 'requests-create',
      description:
        'POST /requests: a one-day leave (balance check + approver notifications)',
      mainPage: false,
      requests: (f) => {
        const userOf = perConnection(employees(f));
        let n = 0;
        return [
          {
            method: 'POST',
            path: '/requests',
            setupRequest: (req, context) => {
              n += 1;
              const day = String((n % 27) + 1).padStart(2, '0');
              const year = new Date().getFullYear();
              return {
                ...req,
                headers: { ...json, ...auth(userOf(context as Context)) },
                body: JSON.stringify({
                  request_type: 'leave',
                  leave_type_id: 1,
                  start_date: `${year}-12-${day}`,
                  end_date: `${year}-12-${day}`,
                  reason: 'Load test',
                }),
              };
            },
          },
        ];
      },
    },
    {
      name: 'notifications',
      description: 'GET /notifications?limit=20, every role',
      mainPage: true,
      requests: (f) => get('/notifications?page=1&limit=20', f.users),
    },
    {
      name: 'dashboard',
      description: 'GET /reports/dashboard as managers and HR',
      mainPage: true,
      requests: (f) => get('/reports/dashboard', managersAndHr(f)),
    },
    {
      name: 'payroll-me',
      description: 'GET /payroll/me, every role',
      mainPage: true,
      requests: (f) => get('/payroll/me?page=1&limit=12', f.users),
    },
    {
      name: 'mixed',
      description:
        'Realistic mix per request: notifications 20%, requests 15%, /auth/me 10%, org chart 10%, ' +
        'leave balance 10%, payroll 10%, attendance list 8%, tasks 7%, new leave request 5%, dashboard 5%',
      mainPage: true,
      requests: (f) => {
        const userOf = perConnection(f.users);
        const year = new Date().getFullYear();
        const mix: [number, (user: LoadUser) => Partial<Request>][] = [
          [
            20,
            () => ({ method: 'GET', path: '/notifications?page=1&limit=20' }),
          ],
          [15, () => ({ method: 'GET', path: '/requests?page=1&limit=20' })],
          [10, () => ({ method: 'GET', path: '/auth/me' })],
          [10, () => ({ method: 'GET', path: '/org-chart/me' })],
          [10, () => ({ method: 'GET', path: '/leave-balances/me' })],
          [10, () => ({ method: 'GET', path: '/payroll/me?page=1&limit=12' })],
          // employees have no attendance read route (see the known gaps)
          [
            8,
            (u) => ({
              method: 'GET',
              path:
                u.role === 'employee'
                  ? '/org-chart/list?limit=20'
                  : '/attendance?page=1&limit=20',
            }),
          ],
          [7, () => ({ method: 'GET', path: '/tasks?page=1&limit=20' })],
          [
            5,
            (u) =>
              u.role === 'employee'
                ? {
                    method: 'POST',
                    path: '/requests',
                    body: JSON.stringify({
                      request_type: 'leave',
                      leave_type_id: 1,
                      start_date: `${year}-12-20`,
                      end_date: `${year}-12-20`,
                      reason: 'Load test',
                    }),
                  }
                : { method: 'GET', path: '/requests?page=1&limit=20' },
          ],
          [
            5,
            (u) => ({
              method: 'GET',
              path:
                u.role === 'employee'
                  ? '/leave-balances/me'
                  : '/reports/dashboard',
            }),
          ],
        ];
        const total = mix.reduce((sum, [weight]) => sum + weight, 0);
        let seed = 42;
        const random = () => {
          seed = (seed * 1103515245 + 12345) % 2147483648;
          return seed / 2147483648;
        };
        return [
          {
            method: 'GET',
            path: '/',
            setupRequest: (req, context) => {
              const user = userOf(context as Context);
              let roll = random() * total;
              const [, build] =
                mix.find(([weight]) => (roll -= weight) < 0) ?? mix[0];
              const chosen = build(user);
              const next: Request = {
                ...req,
                method: chosen.method,
                path: chosen.path,
                headers: { ...json, ...auth(user) },
              };
              // autocannon cannot send an explicit undefined body
              if (chosen.body) next.body = chosen.body;
              else delete next.body;
              return next;
            },
          },
        ];
      },
    },
  ];
}
