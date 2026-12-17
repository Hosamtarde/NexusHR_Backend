import { Role } from '../../common/enums/enums';
import { CHATBOT_TOOLS, toolsForRole } from './chatbot.tools';

const tool = (name: string) =>
  CHATBOT_TOOLS.find((item) => item.name === name)!;
const CONTEXT = { userId: 7, today: '2026-12-16' };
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
      'find_colleague',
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
    expect(tool('get_my_attendance').path(CONTEXT, {})).toBe(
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
      tool('get_my_requests').pick(
        { data: [row], total: 4, page: 1 },
        CONTEXT,
        {},
      ),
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
    expect(tool('get_my_manager').pick({ manager: null }, CONTEXT, {})).toMatch(
      /no manager/,
    );
  });

  it('keeps the payroll report for HR', () => {
    expect(namesFor(Role.HR_ADMIN)).toContain('get_payroll_report');
    expect(namesFor(Role.MANAGER)).not.toContain('get_payroll_report');
  });

  it.each([
    [{ month: '2026-02' }, 'from=2026-02-01&to=2026-02-28'],
    [{}, 'from=2026-12-01&to=2026-12-31'],
    [{ month: '2026-13' }, 'from=2026-12-01&to=2026-12-31'],
    [{ month: '2026-01&departmentId=2' }, 'from=2026-12-01&to=2026-12-31'],
    [{ month: 5 }, 'from=2026-12-01&to=2026-12-31'],
  ])('turns %j into a safe range', (args, range) => {
    expect(tool('get_attendance_report').path(CONTEXT, args)).toBe(
      `/reports/attendance?${range}`,
    );
  });

  it('finds a colleague however the name is written', () => {
    const data = {
      total: 2,
      data: [
        { fullName: 'Ahmad Odeh', position: 'Developer', departmentName: 'IT' },
        { fullName: 'Sara Hamdan', position: 'Writer', departmentName: 'PR' },
      ],
    };

    expect(
      tool('find_colleague').pick(data, CONTEXT, { name: 'Ahmed' }),
    ).toEqual({
      people: [{ name: 'Ahmad Odeh', position: 'Developer', department: 'IT' }],
      searched_everyone: true,
    });
  });

  describe('a report', () => {
    const report = {
      title: 'Payroll Report',
      period: { from: '2026-11-01', to: '2026-11-30' },
      rows: [
        { employee: 'Ahmad Odeh', netSalary: 3450 },
        { employee: 'Sara Hamdan', netSalary: 3150 },
      ],
      summary: [{ label: 'Payslips', value: 2 }],
    };
    const pick = (args: Record<string, unknown>) =>
      tool('get_payroll_report').pick(report, CONTEXT, args);

    it('sends one employee only when one is asked for', () => {
      expect(pick({ employee: 'ahmad' })).toEqual({
        period: report.period,
        rows: [report.rows[0]],
      });
    });

    it('sends the names when nobody matches', () => {
      expect(pick({ employee: 'Omar' })).toMatchObject({
        rows: [],
        names: ['Ahmad Odeh', 'Sara Hamdan'],
      });
    });

    it('sends every row otherwise', () => {
      expect(pick({})).toMatchObject({ total_rows: 2, rows: report.rows });
    });
  });

  it("marks the manager's own requests", () => {
    const row = {
      user_id: 7,
      user: { first_name: 'Khaled', last_name: 'Nasser' },
      created_at: '2026-12-15T18:55:26.036Z',
    };
    const picked = tool('get_requests').pick(
      { data: [row, { ...row, user_id: 2 }], total: 2 },
      CONTEXT,
      {},
    );

    expect(picked).toMatchObject({
      newest: [
        { employee: 'Khaled Nasser', is_mine: true },
        { is_mine: false },
      ],
    });
  });
});
