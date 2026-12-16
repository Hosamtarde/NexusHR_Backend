import { Role } from '../../common/enums/enums';

export interface ChatbotTool {
  name: string;
  /** Tells the model when to use the tool. */
  description: string;
  roles: Role[];
  /** The route it reads. The user always comes from the token. */
  path: string;
  /** Keeps only the fields the answer needs: the rest never leaves us. */
  pick: (data: unknown) => unknown;
}

const STAFF = [Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN];

interface LeaveBalance {
  type_name?: string;
  year: number;
  total_days: number;
  carried_over: number;
  used_days: number;
  available_days: number;
}

export const CHATBOT_TOOLS: ChatbotTool[] = [
  {
    name: 'get_my_leave_balance',
    description:
      "The signed-in user's own leave balance for this year, per leave type: total, carried over, used and available days. Cannot read the balance of anyone else.",
    roles: STAFF,
    path: '/leave-balances/me',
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
];

export function toolsForRole(role: Role): ChatbotTool[] {
  return CHATBOT_TOOLS.filter((tool) => tool.roles.includes(role));
}
