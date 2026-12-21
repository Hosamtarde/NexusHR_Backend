import { Role } from '../../src/common/enums/enums';

/**
 * Who may call each route, written from the role descriptions in the README
 * rather than read from the code. A unit test checks it against the guards
 * and @Roles metadata of the controllers; the e2e RBAC matrix checks it over
 * HTTP. A new route must be added here, or the unit test fails.
 */
export type Access = 'public' | 'authenticated' | Role[];

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RouteRule {
  method: HttpMethod;
  path: string;
  access: Access;
  /** Query string the route needs to get past validation (e2e only). */
  query?: string;
  /**
   * Public (no token), but the body must carry a shared secret, and the route
   * skips the per-IP rate limit. Without the secret every caller is refused
   * with 401 (503 while the secret is not set), signed in or not.
   */
  sharedSecret?: true;
}

const E = Role.EMPLOYEE;
const M = Role.MANAGER;
const H = Role.HR_ADMIN;
const AUTH = 'authenticated' as const;
const REPORT_QUERY = 'from=2026-01-01&to=2026-01-31';

export const ROUTE_POLICY: RouteRule[] = [
  { method: 'GET', path: '/', access: 'public' },

  { method: 'POST', path: '/auth/login', access: 'public' },
  { method: 'POST', path: '/auth/refresh', access: 'public' },
  { method: 'GET', path: '/auth/me', access: AUTH },
  { method: 'POST', path: '/auth/logout', access: AUTH },

  { method: 'GET', path: '/users/me', access: AUTH },
  { method: 'PUT', path: '/users/me', access: AUTH },
  { method: 'PATCH', path: '/users/me/password', access: AUTH },
  { method: 'PATCH', path: '/users/:id/password', access: [H] },
  { method: 'PATCH', path: '/users/:id/role', access: [H] },

  { method: 'GET', path: '/departments', access: AUTH },
  { method: 'GET', path: '/departments/:id', access: AUTH },
  { method: 'POST', path: '/departments', access: [H] },
  { method: 'PUT', path: '/departments/:id', access: [H] },
  { method: 'DELETE', path: '/departments/:id', access: [H] },

  { method: 'GET', path: '/employees', access: [H] },
  { method: 'GET', path: '/employees/:id/card', access: [E, M, H] },
  { method: 'GET', path: '/employees/:id', access: [H] },
  { method: 'POST', path: '/employees', access: [H] },
  { method: 'PUT', path: '/employees/:id', access: [H] },
  { method: 'DELETE', path: '/employees/:id', access: [H] },

  { method: 'POST', path: '/attendance/check-in', access: AUTH },
  { method: 'POST', path: '/attendance/check-out', access: AUTH },
  { method: 'GET', path: '/attendance', access: [M, H] },
  // employees read their own records only (checked in the service)
  { method: 'GET', path: '/attendance/employee/:id', access: [E, M, H] },

  { method: 'POST', path: '/requests', access: AUTH },
  { method: 'GET', path: '/requests', access: AUTH },
  { method: 'GET', path: '/requests/:id', access: AUTH },
  { method: 'PUT', path: '/requests/:id/review', access: [M, H] },
  { method: 'DELETE', path: '/requests/:id', access: AUTH },

  { method: 'POST', path: '/recruitment/apply', access: 'public' },
  { method: 'GET', path: '/recruitment', access: [H] },
  { method: 'GET', path: '/recruitment/:id/cv', access: [H] },
  { method: 'GET', path: '/recruitment/:id', access: [H] },
  { method: 'PUT', path: '/recruitment/:id/status', access: [H] },
  { method: 'PUT', path: '/recruitment/:id/interview', access: [H] },
  { method: 'DELETE', path: '/recruitment/:id', access: [H] },

  { method: 'POST', path: '/tasks', access: [M, H] },
  { method: 'GET', path: '/tasks', access: AUTH },
  { method: 'GET', path: '/tasks/:id', access: AUTH },
  { method: 'PUT', path: '/tasks/:id', access: [M, H] },
  { method: 'PUT', path: '/tasks/:id/status', access: [M, H] },
  { method: 'PUT', path: '/tasks/:id/completion', access: AUTH },
  { method: 'DELETE', path: '/tasks/:id', access: [M, H] },

  { method: 'POST', path: '/payroll/generate', access: [H] },
  { method: 'GET', path: '/payroll', access: [H] },
  { method: 'GET', path: '/payroll/employee/:id', access: [H] },
  { method: 'GET', path: '/payroll/me', access: [E, M, H] },
  { method: 'GET', path: '/payroll/:id', access: [H] },
  { method: 'PUT', path: '/payroll/:id', access: [H] },
  { method: 'DELETE', path: '/payroll/:id', access: [H] },

  { method: 'GET', path: '/activity-logs', access: [H] },

  { method: 'GET', path: '/leave-types', access: [E, M, H] },
  { method: 'GET', path: '/leave-types/:id', access: [H] },
  { method: 'POST', path: '/leave-types', access: [H] },
  { method: 'PUT', path: '/leave-types/:id', access: [H] },
  { method: 'DELETE', path: '/leave-types/:id', access: [H] },

  { method: 'GET', path: '/leave-balances/me', access: [E, M, H] },
  { method: 'GET', path: '/leave-balances', access: [H] },
  { method: 'GET', path: '/leave-balances/:id', access: [H] },
  { method: 'PUT', path: '/leave-balances/:id', access: [H] },
  { method: 'POST', path: '/leave-balances/calculate', access: [H] },

  { method: 'GET', path: '/loan-repayments/loan/:id', access: [H] },

  { method: 'GET', path: '/performance/categories', access: AUTH },
  { method: 'GET', path: '/performance/categories/:id', access: [H] },
  { method: 'POST', path: '/performance/categories', access: [H] },
  { method: 'PUT', path: '/performance/categories/:id', access: [H] },
  { method: 'DELETE', path: '/performance/categories/:id', access: [H] },

  { method: 'GET', path: '/performance/plans', access: [M, H] },
  { method: 'GET', path: '/performance/plans/:id', access: [M, H] },
  { method: 'POST', path: '/performance/plans', access: [H] },
  { method: 'PUT', path: '/performance/plans/:id', access: [H] },
  { method: 'PATCH', path: '/performance/plans/:id/activate', access: [H] },
  { method: 'PATCH', path: '/performance/plans/:id/close', access: [H] },
  { method: 'DELETE', path: '/performance/plans/:id', access: [H] },

  { method: 'GET', path: '/performance/reviews/pending', access: [M, H] },
  { method: 'GET', path: '/performance/reviews/me', access: AUTH },
  {
    method: 'GET',
    path: '/performance/reviews/employee/:userId',
    access: [M, H],
  },
  { method: 'GET', path: '/performance/reviews/:id', access: AUTH },
  { method: 'PUT', path: '/performance/reviews/:id/submit', access: [M, H] },
  { method: 'PATCH', path: '/performance/reviews/:id/reopen', access: [H] },

  { method: 'GET', path: '/notifications', access: AUTH },
  { method: 'GET', path: '/notifications/count', access: AUTH },
  { method: 'PATCH', path: '/notifications/read-all', access: AUTH },
  { method: 'PATCH', path: '/notifications/:id/read', access: AUTH },
  { method: 'DELETE', path: '/notifications/read', access: AUTH },
  { method: 'DELETE', path: '/notifications/:id', access: AUTH },

  { method: 'GET', path: '/reports/dashboard', access: [M, H] },
  {
    method: 'GET',
    path: '/reports/attendance',
    access: [M, H],
    query: REPORT_QUERY,
  },
  {
    method: 'GET',
    path: '/reports/leave-balances',
    access: [M, H],
    query: REPORT_QUERY,
  },
  { method: 'GET', path: '/reports/payroll', access: [H], query: REPORT_QUERY },
  {
    method: 'GET',
    path: '/reports/performance',
    access: [M, H],
    query: REPORT_QUERY,
  },
  {
    method: 'GET',
    path: '/reports/tasks',
    access: [M, H],
    query: REPORT_QUERY,
  },
  {
    method: 'GET',
    path: '/reports/recruitment',
    access: [H],
    query: REPORT_QUERY,
  },

  { method: 'GET', path: '/org-chart', access: [E, M, H] },
  { method: 'GET', path: '/org-chart/me', access: [E, M, H] },
  { method: 'GET', path: '/org-chart/list', access: [E, M, H] },
  { method: 'GET', path: '/org-chart/:userId', access: [E, M, H] },
  { method: 'PUT', path: '/org-chart/:userId/manager', access: [H] },

  { method: 'POST', path: '/chatbot/message', access: [E, M, H] },
  // Called by Rocket.Chat; see ChatbotWebhookController.
  {
    method: 'POST',
    path: '/chatbot/webhook',
    access: 'public',
    sharedSecret: true,
  },
];
