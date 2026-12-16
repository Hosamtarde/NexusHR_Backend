import { Role } from '../../common/enums/enums';
import { CHATBOT_TOOLS, toolsForRole } from './chatbot.tools';

const tool = (name: string) =>
  CHATBOT_TOOLS.find((item) => item.name === name)!;
const namesFor = (role: Role) => toolsForRole(role).map((item) => item.name);

describe('chatbot tools', () => {
  it('gives an employee the tools about themselves', () => {
    expect(namesFor(Role.EMPLOYEE)).toEqual([
      'get_my_leave_balance',
      'get_my_requests',
      'get_my_tasks',
      'get_my_manager',
      'get_my_attendance',
      'get_my_payslips',
    ]);
  });

  it.each([Role.MANAGER, Role.HR_ADMIN])(
    'keeps the lists that mix in other people away from %s',
    (role) => {
      expect(namesFor(role)).not.toContain('get_my_requests');
      expect(namesFor(role)).not.toContain('get_my_tasks');
    },
  );

  it('gives an applicant nothing', () => {
    expect(namesFor(Role.APPLICANT)).toEqual([]);
  });

  it('reads the attendance of the id from the token', () => {
    expect(tool('get_my_attendance').path(7)).toBe(
      '/attendance/employee/7?limit=20',
    );
  });

  it('drops the fields the answer does not need', () => {
    const row = {
      request_id: 3,
      user: { email: 'employee@hrms.com' },
      request_type: 'leave',
      request_title: 'Short break',
      start_date: '2027-01-04',
      end_date: '2027-01-05',
      loan_amount: null,
      reason: 'Private reason',
      request_status: 'pending',
      created_at: '2026-12-15T18:55:26.036Z',
    };

    expect(
      tool('get_my_requests').pick({ data: [row], total: 4, page: 1 }),
    ).toEqual({
      total: 4,
      newest: [
        {
          type: 'leave',
          title: 'Short break',
          start_date: '2027-01-04',
          end_date: '2027-01-05',
          loan_amount: null,
          status: 'pending',
          submitted_on: '2026-12-15',
        },
      ],
    });
  });

  it('handles a user at the top of the chart', () => {
    expect(tool('get_my_manager').pick({ manager: null })).toMatch(
      /no manager/,
    );
  });
});
