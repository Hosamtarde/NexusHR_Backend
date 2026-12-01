import { DashboardService } from './dashboard.service';
import { AttendanceReportService } from './attendance-report.service';
import { LeaveReportService } from './leave-report.service';
import { PayrollReportService } from './payroll-report.service';
import { PerformanceReportService } from './performance-report.service';
import { TasksReportService } from './tasks-report.service';
import { RecruitmentReportService } from './recruitment-report.service';
import { ReportQueryDto } from '../dto/report-query.dto';
import { chainStub, ChainStub, repoStub } from '../../../../test/support/unit';

/**
 * The SQL of each report is checked with exact numbers against MySQL in the
 * integration tests. Here the raw rows are fixed, and the arithmetic done on
 * them (rates, rounding, totals, summaries) and the scope filter are checked.
 */

const QUERY = { from: '2026-11-01', to: '2026-11-30' } as ReportQueryDto;
const ALL = { departmentIds: null, userIds: null };
const TEAM = { departmentIds: [2, 3], userIds: [5, 6] };

const values = (summary: { value: unknown }[]) => summary.map((s) => s.value);

const scopeFilter = (chain: ChainStub) =>
  chain
    .argsOf('andWhere')
    .filter((args) => String(args[0]).includes('IN (:...scope'));

function builderFor(raw: unknown[], count = 0) {
  const chain = chainStub({ getRawMany: raw, getCount: count });
  const repo = repoStub();
  repo.createQueryBuilder.mockReturnValue(chain.builder);
  return { chain, repo };
}

describe('report services', () => {
  describe('AttendanceReportService', () => {
    it('computes the attendance rate from present, late and absent days', async () => {
      const { chain, repo } = builderFor([
        {
          employee: 'Eyad',
          department: 'Engineering',
          presentDays: '15',
          lateDays: '3',
          absentDays: '2',
          leaveDays: '1',
          totalHours: '151.25',
        },
        {
          employee: 'Lina',
          department: null,
          presentDays: '0',
          lateDays: '0',
          absentDays: '0',
          leaveDays: '0',
          totalHours: null,
        },
      ]);

      const report = await new AttendanceReportService(repo as never).build(
        QUERY,
        ALL,
      );

      expect(report.rows).toEqual([
        {
          employee: 'Eyad',
          department: 'Engineering',
          presentDays: 15,
          lateDays: 3,
          absentDays: 2,
          leaveDays: 1,
          totalHours: 151.3,
          attendanceRate: 90,
        },
        {
          employee: 'Lina',
          department: 'No department',
          presentDays: 0,
          lateDays: 0,
          absentDays: 0,
          leaveDays: 0,
          totalHours: 0,
          attendanceRate: 0,
        },
      ]);
      expect(values(report.summary)).toEqual([2, 15, 2, '90%']);
      expect(report.period).toEqual({ from: '2026-11-01', to: '2026-11-30' });
      expect(scopeFilter(chain)).toEqual([]);
    });

    it('shows a dash for the overall rate when nobody worked', async () => {
      const { repo } = builderFor([]);
      const report = await new AttendanceReportService(repo as never).build(
        QUERY,
        TEAM,
      );
      expect(values(report.summary)).toEqual([0, 0, 0, '—']);
    });

    it('applies the department scope', async () => {
      const { chain, repo } = builderFor([]);
      await new AttendanceReportService(repo as never).build(QUERY, TEAM);
      expect(scopeFilter(chain).map((args) => args[1])).toEqual([
        { scopeDepartmentIds: [2, 3] },
        { scopeUserIds: [5, 6] },
      ]);
    });
  });

  describe('LeaveReportService', () => {
    it('computes entitlement, remaining days, usage and low balances', async () => {
      const { chain, repo } = builderFor([
        {
          employee: 'Eyad',
          department: 'Engineering',
          leaveType: 'Annual',
          totalDays: '21.0',
          carriedOver: '4.5',
          usedDays: '23.0',
        },
        {
          employee: 'Eyad',
          department: 'Engineering',
          leaveType: 'Unpaid',
          totalDays: '0.0',
          carriedOver: '0.0',
          usedDays: '0.0',
        },
      ]);
      const profiles = builderFor([], 3);

      const report = await new LeaveReportService(
        repo as never,
        profiles.repo as never,
      ).build({ ...QUERY, from: '2025-12-31' }, TEAM);

      expect(report.rows).toEqual([
        {
          employee: 'Eyad',
          department: 'Engineering',
          leaveType: 'Annual',
          entitled: 25.5,
          usedDays: 23,
          remaining: 2.5,
          usageRate: 90.2,
        },
        {
          employee: 'Eyad',
          department: 'Engineering',
          leaveType: 'Unpaid',
          entitled: 0,
          usedDays: 0,
          remaining: 0,
          usageRate: 0,
        },
      ]);
      // year comes from "from"; one low balance; 3 employees without rows
      expect(values(report.summary)).toEqual([2025, 2, 1, 3]);
      expect(chain.argsOf('where')[0][1]).toEqual({ year: 2025 });
      expect(scopeFilter(chain)).toHaveLength(2);
      expect(scopeFilter(profiles.chain)).toHaveLength(2);
    });
  });

  describe('PayrollReportService', () => {
    it('lists payslips with the loan portion and totals the money columns', async () => {
      const { repo } = builderFor([
        {
          employee: 'Eyad',
          department: 'Engineering',
          salaryMonth: '2026-11-01',
          basicSalary: '3000.00',
          bonuses: '250.00',
          deductions: '433.33',
          netSalary: '2816.67',
          loanPortion: '333.33',
        },
        {
          employee: 'Ehab',
          department: null,
          salaryMonth: new Date(2026, 9, 1),
          basicSalary: '2000.10',
          bonuses: '0.00',
          deductions: '0.00',
          netSalary: '2000.10',
          loanPortion: '0',
        },
      ]);

      const report = await new PayrollReportService(repo as never).build(
        QUERY,
        ALL,
      );

      expect(report.rows.map((row) => row.salaryMonth)).toEqual([
        '2026-11',
        '2026-10',
      ]);
      expect(report.rows[0]).toMatchObject({
        basicSalary: 3000,
        loanPortion: 333.33,
        netSalary: 2816.67,
      });
      expect(values(report.summary)).toEqual([
        2, 2, 5000.1, 250, 433.33, 333.33, 4816.77,
      ]);
    });
  });

  describe('PerformanceReportService', () => {
    it('labels statuses and summarises the submitted results', async () => {
      const { repo } = builderFor([
        {
          employee: 'Eyad',
          department: 'Engineering',
          planName: 'Q4',
          reviewer: 'Majd T',
          reviewStatus: 'submitted',
          totalScore: '9.00',
          finalPercentage: '68.00',
        },
        {
          employee: 'Ehab',
          department: 'Engineering',
          planName: 'Q4',
          reviewer: 'Majd T',
          reviewStatus: 'submitted',
          totalScore: '7.00',
          finalPercentage: '55.55',
        },
        {
          employee: 'Lina',
          department: null,
          planName: 'Q4',
          reviewer: null,
          reviewStatus: 'pending',
          totalScore: null,
          finalPercentage: null,
        },
      ]);

      const report = await new PerformanceReportService(repo as never).build(
        QUERY,
        ALL,
      );

      expect(report.rows[2]).toEqual({
        employee: 'Lina',
        department: 'No department',
        planName: 'Q4',
        reviewer: '—',
        reviewStatus: 'Pending review',
        totalScore: null,
        finalPercentage: null,
      });
      expect(report.rows[0].reviewStatus).toBe('Submitted');
      expect(values(report.summary)).toEqual([
        3,
        2,
        1,
        '61.8%',
        '68%',
        '55.55%',
      ]);
    });

    it('shows dashes when nothing was scored yet', async () => {
      const { repo } = builderFor([]);
      const report = await new PerformanceReportService(repo as never).build(
        QUERY,
        TEAM,
      );
      expect(values(report.summary)).toEqual([0, 0, 0, '—', '—', '—']);
    });
  });

  describe('TasksReportService', () => {
    it('computes in-progress, average and completion rate per employee', async () => {
      const { repo } = builderFor([
        {
          employee: 'Eyad',
          department: 'Engineering',
          totalTasks: '4',
          completed: '1',
          overdue: '2',
          avgCompletion: '56.2500',
        },
      ]);

      const report = await new TasksReportService(repo as never).build(
        QUERY,
        ALL,
      );

      expect(report.rows).toEqual([
        {
          employee: 'Eyad',
          department: 'Engineering',
          totalTasks: 4,
          completed: 1,
          inProgress: 3,
          overdue: 2,
          avgCompletion: 56.3,
          completionRate: 25,
        },
      ]);
      expect(values(report.summary)).toEqual([1, 4, 1, 2, '25%']);
    });
  });

  describe('RecruitmentReportService', () => {
    it('computes the acceptance rate per position and overall', async () => {
      const { chain, repo } = builderFor([
        {
          position: 'QA',
          total: '3',
          pending: '1',
          shortlisted: '0',
          interview: '0',
          accepted: '1',
          rejected: '1',
        },
        {
          position: 'Dev',
          total: '1',
          pending: '0',
          shortlisted: '1',
          interview: '0',
          accepted: '0',
          rejected: '0',
        },
      ]);

      const report = await new RecruitmentReportService(repo as never).build(
        QUERY,
      );

      expect(report.rows[0]).toMatchObject({
        position: 'QA',
        acceptanceRate: 33.3,
      });
      expect(report.rows[1]).toMatchObject({ acceptanceRate: 0 });
      expect(values(report.summary)).toEqual([2, 4, 1, 0, 1, 1, '25%']);
      // the last day is included by comparing with the next day, exclusive
      expect(chain.argsOf('where')[0][1]).toEqual({
        from: '2026-11-01',
        toExclusive: '2026-12-01',
      });
    });
  });

  describe('DashboardService', () => {
    const metric = (rows: [string | null, string][]) =>
      chainStub({
        getRawMany: rows.map(([departmentName, value]) => ({
          departmentId: departmentName ? 1 : null,
          departmentName,
          value,
        })),
      });

    function dashboard(chains: ChainStub[], pendingApplications = 2) {
      const profiles = repoStub();
      for (const chain of chains) {
        profiles.createQueryBuilder.mockReturnValueOnce(chain.builder);
      }
      const recruitment = repoStub();
      recruitment.count.mockResolvedValue(pendingApplications);
      return new DashboardService(profiles as never, recruitment as never);
    }

    it('merges the five counts per department and computes presence', async () => {
      const chains = [
        metric([
          ['Engineering', '4'],
          ['Sales', '2'],
          [null, '1'],
        ]),
        metric([
          ['Engineering', '3'],
          ['Sales', '0'],
          [null, '0'],
        ]),
        metric([
          ['Engineering', '2'],
          ['Sales', '1'],
          [null, '0'],
        ]),
        metric([
          ['Engineering', '1'],
          ['Sales', '0'],
          [null, '0'],
        ]),
        metric([
          ['Engineering', '0'],
          ['Sales', '2'],
          [null, '0'],
        ]),
      ];

      const report = await dashboard(chains).build(ALL);

      expect(report.rows).toEqual([
        {
          department: 'Engineering',
          employees: 4,
          presentToday: 3,
          presenceRate: 75,
          pendingRequests: 2,
          overdueTasks: 1,
          pendingReviews: 0,
        },
        {
          department: 'Sales',
          employees: 2,
          presentToday: 0,
          presenceRate: 0,
          pendingRequests: 1,
          overdueTasks: 0,
          pendingReviews: 2,
        },
        {
          department: 'No department',
          employees: 1,
          presentToday: 0,
          presenceRate: 0,
          pendingRequests: 0,
          overdueTasks: 0,
          pendingReviews: 0,
        },
      ]);
      expect(values(report.summary)).toEqual([7, '3 (42.9%)', 3, 1, 2, 2]);
      expect(report.period.from).toBe(report.period.to);
      expect(chains.every((chain) => scopeFilter(chain).length === 0)).toBe(
        true,
      );
    });

    it('hides the company-wide applications count from a scoped manager', async () => {
      const chains = Array.from({ length: 5 }, () => metric([]));
      const report = await dashboard(chains).build(TEAM);
      expect(values(report.summary)).toEqual([0, '—', 0, 0, 0]);
      expect(chains.every((chain) => scopeFilter(chain).length === 2)).toBe(
        true,
      );
    });
  });
});
