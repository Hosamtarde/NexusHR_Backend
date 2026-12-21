import { Role } from '../../common/enums/enums';
import { matchNames } from './name-match';

/** Who is asking and when. Comes from the token and the clock, not the model. */
export interface ToolContext {
  userId: number;
  today: string;
}

/** What the model sent. Untrusted: every value is checked before use. */
export type ToolArgs = Record<string, unknown>;

export interface ToolParameters {
  type: 'object';
  properties: Record<string, { type: 'string'; description: string }>;
  required?: string[];
}

export interface ChatbotTool {
  name: string;
  /** Tells the model when to use the tool. */
  description: string;
  parameters?: ToolParameters;
  roles: Role[];
  /** The route it reads, with the token of the user. */
  path: (context: ToolContext, args: ToolArgs) => string;
  /** Keeps only the fields the answer needs: the rest never leaves us. */
  pick: (data: unknown, context: ToolContext, args: ToolArgs) => unknown;
}

const STAFF = [Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN];
const MANAGERS = [Role.MANAGER, Role.HR_ADMIN];

/**
 * For a manager or HR, GET /requests and GET /tasks return the rows of other
 * people as well, so a "my" tool may only read them for an employee.
 */
const EMPLOYEE_ONLY = [Role.EMPLOYEE];

/** Rows per answer: enough for a chat, and little to send out. */
const PAGE_SIZE = 20;
const TEAM_PAGE_SIZE = 50;
const DIRECTORY_PAGE_SIZE = 100;

const MONTH = {
  type: 'string' as const,
  description: 'The month as YYYY-MM. Leave it out for the current month.',
};
const EMPLOYEE = {
  type: 'string' as const,
  description:
    'Only these employees: one name, or several separated by commas, in Arabic or English. Leave it out for everyone.',
};

interface Page<T> {
  data: T[];
  total: number;
}

/** A list tool also tells the model how many rows there are in all. */
function pickPage<T>(pickRow: (row: T, context: ToolContext) => unknown) {
  return (data: unknown, context: ToolContext) => {
    const page = data as Page<T>;
    return {
      total: page.total,
      newest: page.data.map((row) => pickRow(row, context)),
    };
  };
}

function textArg(args: ToolArgs, name: string): string {
  const value = args[name];
  return typeof value === 'string' ? value.trim().slice(0, 100) : '';
}

/** First and last day of the asked month, or of this month. */
function monthRange(context: ToolContext, args: ToolArgs): string {
  const asked = textArg(args, 'month');
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked)
    ? asked
    : context.today.slice(0, 7);
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `from=${month}-01&to=${month}-${lastDay}`;
}

function wholeYear(context: ToolContext): string {
  const year = context.today.slice(0, 4);
  return `from=${year}-01-01&to=${year}-12-31`;
}

/** Deadlines of this year and the next one, so December still sees January. */
function taskRange(context: ToolContext): string {
  const year = Number(context.today.slice(0, 4));
  return `from=${year}-01-01&to=${year + 1}-12-31`;
}

interface Report {
  period: { from: string; to: string };
  rows: Record<string, unknown>[];
  summary: { label: string; value: unknown }[];
}

/**
 * The rows of a report, or only those of the asked employees. When the name matches
 * nobody, the names in the report go back so the model can correct itself.
 */
function pickReport(data: unknown, _context: ToolContext, args: ToolArgs) {
  const { period, rows, summary } = data as Report;
  const name = textArg(args, 'employee');
  if (!name) {
    return {
      period,
      total_rows: rows.length,
      rows: rows.slice(0, TEAM_PAGE_SIZE),
      summary,
    };
  }

  const nameOf = (row: Record<string, unknown>) =>
    typeof row.employee === 'string' ? row.employee : '';
  const found = matchNames(rows, nameOf, name);
  return found.length
    ? { period, rows: found.slice(0, TEAM_PAGE_SIZE) }
    : {
        period,
        rows: [],
        note: 'This user may not see data about that person, who is outside their team, or the name is wrong. Do not say that the person has no data.',
        names: [...new Set(rows.map(nameOf))].slice(0, TEAM_PAGE_SIZE),
      };
}

interface LeaveBalance {
  type_name?: string;
  year: number;
  total_days: number;
  carried_over: number;
  used_days: number;
  available_days: number;
}

interface RequestRow {
  user_id: number;
  user?: { first_name: string; last_name: string };
  request_type: string;
  request_title: string | null;
  start_date: string | null;
  end_date: string | null;
  loan_amount: string | null;
  request_status: string;
  created_at: string;
}

interface TaskRow {
  task_title: string;
  deadline: string;
  task_priority: string;
  task_status: string;
}

interface AttendanceRow {
  attendance_date: string;
  attendance_status: string;
  check_in_time: string | null;
  check_out_time: string | null;
  working_hours: number | null;
}

interface PayslipRow {
  salary_month: string;
  basic_salary: string;
  bonuses: string;
  deductions: string;
  net_salary: string;
}

interface Person {
  fullName: string;
  position: string | null;
  departmentName: string | null;
}

interface OrgCircle {
  manager: Person | null;
  directReports: Person[];
}

const pickPerson = (person: Person) => ({
  name: person.fullName,
  position: person.position,
  department: person.departmentName,
});

const pickRequest = (row: RequestRow) => ({
  type: row.request_type,
  title: row.request_title,
  start_date: row.start_date,
  end_date: row.end_date,
  loan_amount: row.loan_amount,
  status: row.request_status,
  submitted_on: row.created_at.slice(0, 10),
});

export const CHATBOT_TOOLS: ChatbotTool[] = [
  {
    name: 'get_my_leave_balance',
    description:
      "The signed-in user's own leave balance for this year, per leave type: total, carried over, used and available days. Cannot read the balance of anyone else.",
    roles: STAFF,
    path: () => '/leave-balances/me',
    pick: (data) =>
      (data as LeaveBalance[]).map((balance) => ({
        leave_type: balance.type_name,
        year: balance.year,
        total_days: balance.total_days,
        carried_over_days: balance.carried_over,
        used_days: balance.used_days,
        available_days: balance.available_days,
      })),
  },
  {
    name: 'get_my_requests',
    description:
      "The signed-in user's own requests (leave, loan, permission, custom) and their status: pending, approved or rejected. Newest first.",
    roles: EMPLOYEE_ONLY,
    path: () => `/requests?limit=${PAGE_SIZE}`,
    pick: pickPage<RequestRow>(pickRequest),
  },
  {
    name: 'get_my_tasks',
    description:
      'The tasks assigned to the signed-in user: title, deadline, priority and status (to-do, in_progress, completed, cancelled). When they ask what is left to do, leave out the completed and cancelled ones.',
    roles: EMPLOYEE_ONLY,
    path: () => `/tasks?limit=${PAGE_SIZE}`,
    pick: pickPage<TaskRow>((row) => ({
      title: row.task_title,
      deadline: row.deadline,
      priority: row.task_priority,
      status: row.task_status,
    })),
  },
  {
    name: 'get_my_manager',
    description:
      "The signed-in user's direct manager: name, position and department.",
    roles: STAFF,
    path: () => '/org-chart/me',
    pick: (data) => {
      const { manager } = data as OrgCircle;
      return manager
        ? pickPerson(manager)
        : 'This user has no manager above them';
    },
  },
  {
    name: 'get_my_attendance',
    description:
      "The signed-in user's own attendance, newest day first: check-in, check-out, hours and status (present, late, on_leave). Days of absence are not recorded, so they are not in the list.",
    roles: STAFF,
    path: ({ userId }) => `/attendance/employee/${userId}?limit=${PAGE_SIZE}`,
    pick: pickPage<AttendanceRow>((row) => ({
      date: row.attendance_date,
      status: row.attendance_status,
      check_in: row.check_in_time,
      check_out: row.check_out_time,
      hours: row.working_hours,
    })),
  },
  {
    name: 'get_my_payslips',
    description:
      "The signed-in user's own payslips, newest month first: basic salary, bonuses, deductions and net salary. Cannot read the salary of anyone else.",
    roles: STAFF,
    path: () => '/payroll/me?limit=12',
    pick: pickPage<PayslipRow>((row) => ({
      month: row.salary_month.slice(0, 7),
      basic_salary: row.basic_salary,
      bonuses: row.bonuses,
      deductions: row.deductions,
      net_salary: row.net_salary,
    })),
  },
  {
    name: 'find_colleague',
    description:
      'Looks up people in the company directory by name: position and department only. Has no salary, leave or other private data.',
    parameters: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description:
            'One name, or several separated by commas, in Arabic or English',
        },
      },
      required: ['name'],
    },
    roles: STAFF,
    // The search of the API needs the exact spelling, so the names are matched
    // here. One page is the most it returns.
    path: () => `/org-chart/list?limit=${DIRECTORY_PAGE_SIZE}`,
    pick: (data, _context, args) => {
      const page = data as Page<Person>;
      const found = matchNames(
        page.data,
        (person) => person.fullName,
        textArg(args, 'name'),
      );
      return {
        people: found.slice(0, PAGE_SIZE).map(pickPerson),
        searched_everyone: page.total <= page.data.length,
      };
    },
  },
  {
    name: 'get_my_team',
    description: 'The people who report directly to the signed-in user.',
    roles: MANAGERS,
    path: () => '/org-chart/me',
    pick: (data) => (data as OrgCircle).directReports.map(pickPerson),
  },
  {
    name: 'get_overview',
    description:
      'Today per department: employees, present today, pending requests, overdue tasks and pending reviews. A manager gets their team, HR gets the company.',
    roles: MANAGERS,
    path: () => '/reports/dashboard',
    // One row per department, so there is no employee to filter by.
    pick: (data, context) => pickReport(data, context, {}),
  },
  {
    name: 'get_requests',
    description:
      "Requests (leave, loan, permission, custom) the signed-in user may see, newest first: a manager's team, or the whole company for HR. `is_mine` marks their own ones.",
    roles: MANAGERS,
    path: () => `/requests?limit=${TEAM_PAGE_SIZE}`,
    pick: pickPage<RequestRow>((row, { userId }) => ({
      employee: row.user && `${row.user.first_name} ${row.user.last_name}`,
      is_mine: row.user_id === userId,
      ...pickRequest(row),
    })),
  },
  {
    name: 'get_tasks_report',
    description:
      'Number of tasks per employee: total, completed, in progress, overdue and average progress. Has no task titles.',
    parameters: { type: 'object', properties: { employee: EMPLOYEE } },
    roles: MANAGERS,
    path: (context) => `/reports/tasks?${taskRange(context)}`,
    pick: pickReport,
  },
  {
    name: 'get_attendance_report',
    description:
      'Attendance per employee in one month: present, late, absent and leave days, and total hours.',
    parameters: {
      type: 'object',
      properties: { month: MONTH, employee: EMPLOYEE },
    },
    roles: MANAGERS,
    path: (context, args) => `/reports/attendance?${monthRange(context, args)}`,
    pick: pickReport,
  },
  {
    name: 'get_leave_balances_report',
    description: 'Leave balances per employee and leave type for this year.',
    parameters: { type: 'object', properties: { employee: EMPLOYEE } },
    roles: MANAGERS,
    path: (context) => `/reports/leave-balances?${wholeYear(context)}`,
    pick: pickReport,
  },
  {
    name: 'get_payroll_report',
    description:
      'Salaries per employee in one month: basic, bonuses, deductions and net. Payslips are made after the month ends, so use the previous month for the latest salary.',
    parameters: {
      type: 'object',
      properties: { month: MONTH, employee: EMPLOYEE },
    },
    roles: [Role.HR_ADMIN],
    path: (context, args) => `/reports/payroll?${monthRange(context, args)}`,
    pick: pickReport,
  },
];

export function toolsForRole(role: Role): ChatbotTool[] {
  return CHATBOT_TOOLS.filter((tool) => tool.roles.includes(role));
}
