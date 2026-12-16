import { Role } from '../../common/enums/enums';

export interface ChatbotTool {
  name: string;
  /** Tells the model when to use the tool. */
  description: string;
  roles: Role[];
  /** The route it reads. The id always comes from the token, never the model. */
  path: (userId: number) => string;
  /** Keeps only the fields the answer needs: the rest never leaves us. */
  pick: (data: unknown) => unknown;
}

const STAFF = [Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN];

/**
 * For a manager or HR, GET /requests and GET /tasks return the rows of other
 * people as well, so a "my" tool may only read them for an employee.
 */
const EMPLOYEE_ONLY = [Role.EMPLOYEE];

/** Rows per answer: enough for a chat, and little to send out. */
const PAGE_SIZE = 20;

interface Page<T> {
  data: T[];
  total: number;
}

/** A list tool also tells the model how many rows there are in all. */
function pickPage<T>(pickRow: (row: T) => unknown) {
  return (data: unknown) => {
    const page = data as Page<T>;
    return { total: page.total, newest: page.data.map(pickRow) };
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

interface OrgCircle {
  manager: {
    fullName: string;
    position: string;
    departmentName: string | null;
  } | null;
}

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
    pick: pickPage<RequestRow>((row) => ({
      type: row.request_type,
      title: row.request_title,
      start_date: row.start_date,
      end_date: row.end_date,
      loan_amount: row.loan_amount,
      status: row.request_status,
      submitted_on: row.created_at.slice(0, 10),
    })),
  },
  {
    name: 'get_my_tasks',
    description:
      'The tasks assigned to the signed-in user: title, deadline, priority and status (to-do, in_progress, completed, cancelled).',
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
        ? {
            name: manager.fullName,
            position: manager.position,
            department: manager.departmentName,
          }
        : 'This user has no manager above them';
    },
  },
  {
    name: 'get_my_attendance',
    description:
      "The signed-in user's own attendance, newest day first: check-in, check-out, hours and status (present, late, on_leave). Days of absence are not recorded, so they are not in the list.",
    roles: STAFF,
    path: (userId) => `/attendance/employee/${userId}?limit=${PAGE_SIZE}`,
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
];

export function toolsForRole(role: Role): ChatbotTool[] {
  return CHATBOT_TOOLS.filter((tool) => tool.roles.includes(role));
}
