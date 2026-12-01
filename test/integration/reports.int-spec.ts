import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { AttendanceReportService } from '../../src/modules/reports/services/attendance-report.service';
import { LeaveReportService } from '../../src/modules/reports/services/leave-report.service';
import { PayrollReportService } from '../../src/modules/reports/services/payroll-report.service';
import { PerformanceReportService } from '../../src/modules/reports/services/performance-report.service';
import { TasksReportService } from '../../src/modules/reports/services/tasks-report.service';
import { RecruitmentReportService } from '../../src/modules/reports/services/recruitment-report.service';
import { DashboardService } from '../../src/modules/reports/services/dashboard.service';
import { ReportQueryDto } from '../../src/modules/reports/dto/report-query.dto';
import { ReportScope } from '../../src/modules/reports/interfaces/report-scope.interface';
import { ReportResult } from '../../src/modules/reports/interfaces/report-result.interface';
import { LoanRepaymentEntity } from '../../src/modules/loan-repayments/loan-repayment.entity';
import { getToday } from '../../src/common/utils/date.util';
import {
  AttendanceStatus,
  PaymentType,
  PlanStatus,
  RecruitmentStatus,
  RepaymentStatus,
  RequestStatus,
  ReviewStatus,
  TaskStatus,
} from '../../src/common/enums/enums';

const ALL: ReportScope = { departmentIds: null, userIds: null };
const range = (from: string, to: string) => ({ from, to }) as ReportQueryDto;
const values = (report: ReportResult) => report.summary.map((s) => s.value);
const column = (report: ReportResult, key: string) =>
  report.rows.map((row) => row[key]);

describe('Reports against MySQL with known data (integration)', () => {
  let ctx: TestContext;
  let factory: Factory;
  let org: Org;
  let engineeringOnly: ReportScope;
  let managerTeam: ReportScope;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
  });

  afterEach(() => settle());

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  beforeEach(async () => {
    await cleanDatabase(ctx.dataSource);
    factory = new Factory(ctx.dataSource);
    org = await factory.org();
    engineeringOnly = {
      departmentIds: [org.engineering.department_id],
      userIds: null,
    };
    // what ReportScopeGuard builds for "manager": his reporting line only
    managerTeam = {
      departmentIds: null,
      userIds: [org.employee.user_id, org.employee2.user_id],
    };
  });

  describe('attendance report', () => {
    beforeEach(async () => {
      const a = (
        user: { user_id: number },
        date: string,
        status: AttendanceStatus,
        hours?: number,
      ) =>
        factory.attendance({
          userId: user.user_id,
          date,
          status,
          hours: hours ?? null,
        });
      await a(org.employee, '2026-11-02', AttendanceStatus.PRESENT, 8);
      await a(org.employee, '2026-11-03', AttendanceStatus.LATE, 7.5);
      await a(org.employee, '2026-11-04', AttendanceStatus.PRESENT, 8);
      await a(org.employee, '2026-10-31', AttendanceStatus.PRESENT, 8); // outside
      await a(org.employee2, '2026-11-02', AttendanceStatus.PRESENT, 8);
      await a(org.employee2, '2026-11-03', AttendanceStatus.ABSENT);
      await a(org.employee2, '2026-11-05', AttendanceStatus.ON_LEAVE);
      await a(org.sameDeptPeer, '2026-11-02', AttendanceStatus.LATE, 6);
      await a(org.outsider, '2026-11-02', AttendanceStatus.PRESENT, 8);
    });

    it('counts each status and the hours per employee for the period', async () => {
      const report = await ctx.moduleRef
        .get(AttendanceReportService)
        .build(range('2026-11-01', '2026-11-30'), ALL);

      expect(
        report.rows.map((r) => [
          r.employee,
          r.department,
          r.presentDays,
          r.lateDays,
          r.absentDays,
          r.leaveDays,
          r.totalHours,
          r.attendanceRate,
        ]),
      ).toEqual([
        ['Hala Test', 'No department', 0, 0, 0, 0, 0, 0],
        ['Ehab Test', 'Engineering', 1, 0, 1, 1, 8, 50],
        ['Eyad Test', 'Engineering', 2, 1, 0, 0, 23.5, 100],
        ['Majd Test', 'Engineering', 0, 0, 0, 0, 0, 0],
        ['Sami Test', 'Engineering', 0, 1, 0, 0, 6, 100],
        ['Omar Test', 'Sales', 0, 0, 0, 0, 0, 0],
        ['Osama Test', 'Sales', 1, 0, 0, 0, 8, 100],
      ]);
      expect(values(report)).toEqual([7, 4, 1, '85.7%']);
    });

    it('limits the rows to the departments in scope', async () => {
      const report = await ctx.moduleRef
        .get(AttendanceReportService)
        .build(range('2026-11-01', '2026-11-30'), engineeringOnly);
      expect(column(report, 'department')).toEqual(
        Array(4).fill('Engineering'),
      );
    });

    it('leaves out deactivated employees', async () => {
      await ctx.dataSource.query(
        'UPDATE users SET status = false WHERE user_id = ?',
        [org.employee.user_id],
      );
      const report = await ctx.moduleRef
        .get(AttendanceReportService)
        .build(range('2026-11-01', '2026-11-30'), ALL);
      expect(column(report, 'employee')).not.toContain('Eyad Test');
    });
  });

  describe('leave balance report', () => {
    beforeEach(async () => {
      const annual = await factory.leaveType({
        name: 'Annual',
        payment: PaymentType.PAID,
      });
      const sick = await factory.leaveType({
        name: 'Sick',
        payment: PaymentType.PAID,
      });
      const b = (
        userId: number,
        typeId: number,
        year: number,
        total: number,
        used: number,
        carried = 0,
      ) =>
        factory.leaveBalance({
          userId,
          leaveTypeId: typeId,
          year,
          total,
          used,
          carried,
        });
      await b(org.employee.user_id, annual.leave_type_id, 2026, 21, 20, 2);
      await b(org.employee.user_id, sick.leave_type_id, 2026, 14, 0);
      await b(org.employee2.user_id, annual.leave_type_id, 2026, 21, 5);
      await b(org.employee2.user_id, annual.leave_type_id, 2025, 21, 1);
      await b(org.outsider.user_id, annual.leave_type_id, 2026, 21, 21);
    });

    it('shows entitlement, use and what is left for the year of "from"', async () => {
      const report = await ctx.moduleRef
        .get(LeaveReportService)
        .build(range('2026-01-01', '2026-12-31'), ALL);

      expect(
        report.rows.map((r) => [
          r.employee,
          r.leaveType,
          r.entitled,
          r.usedDays,
          r.remaining,
          r.usageRate,
        ]),
      ).toEqual([
        ['Ehab Test', 'Annual', 21, 5, 16, 23.8],
        ['Eyad Test', 'Annual', 23, 20, 3, 87],
        ['Eyad Test', 'Sick', 14, 0, 14, 0],
        ['Osama Test', 'Annual', 21, 21, 0, 100],
      ]);
      // year, rows, balances with 3 days or fewer, employees without a row
      expect(values(report)).toEqual([2026, 4, 2, 4]);
    });

    it('counts the missing balances inside the scope only', async () => {
      const report = await ctx.moduleRef
        .get(LeaveReportService)
        .build(range('2026-01-01', '2026-12-31'), engineeringOnly);
      expect(report.rows).toHaveLength(3);
      expect(values(report)).toEqual([2026, 3, 1, 2]);
    });
  });

  describe('payroll report', () => {
    it('lists payslips in range with their loan portion and exact totals', async () => {
      const slip = await factory.payroll({
        userId: org.employee.user_id,
        month: '2026-11-01',
        bonuses: 100,
        deductions: 400,
      });
      await factory.payroll({
        userId: org.employee2.user_id,
        month: '2026-11-01',
      });
      await factory.payroll({
        userId: org.outsider.user_id,
        month: '2026-10-01',
        deductions: 150,
      });
      await factory.payroll({
        userId: org.employee.user_id,
        month: '2026-09-01',
      });
      const { installments } = await factory.approvedLoan({
        userId: org.employee.user_id,
        amount: 900,
        months: 3,
        reviewedBy: org.hr.user_id,
      });
      await ctx.dataSource
        .getRepository(LoanRepaymentEntity)
        .update(installments[0].repayment_id, {
          repayment_status: RepaymentStatus.PAID,
          payroll_id: slip.payroll_id,
        });

      const report = await ctx.moduleRef
        .get(PayrollReportService)
        .build(range('2026-10-01', '2026-11-30'), ALL);

      expect(
        report.rows.map((r) => [
          r.employee,
          r.salaryMonth,
          r.basicSalary,
          r.bonuses,
          r.deductions,
          r.loanPortion,
          r.netSalary,
        ]),
      ).toEqual([
        ['Ehab Test', '2026-11', 3000, 0, 0, 0, 3000],
        ['Eyad Test', '2026-11', 3000, 100, 400, 300, 2700],
        ['Osama Test', '2026-10', 3000, 0, 150, 0, 2850],
      ]);
      expect(values(report)).toEqual([3, 2, 9000, 100, 550, 300, 8550]);
    });
  });

  describe('performance report', () => {
    it('lists reviews of plans that overlap the period with exact statistics', async () => {
      const { plan } = await factory.plan({
        createdBy: org.hr.user_id,
        name: 'Q4',
        status: PlanStatus.ACTIVE,
        periodStart: '2026-10-01',
        periodEnd: '2026-12-31',
      });
      const { plan: old } = await factory.plan({
        createdBy: org.hr.user_id,
        name: 'Old',
        periodStart: '2025-01-01',
        periodEnd: '2025-12-31',
      });
      const r = (
        planId: number,
        userId: number,
        status: ReviewStatus,
        percentage?: number,
      ) =>
        factory.review({
          planId,
          userId,
          status,
          percentage,
          totalScore: percentage ? percentage / 10 : undefined,
          reviewedBy: percentage ? org.manager.user_id : undefined,
        });
      await r(plan.plan_id, org.employee.user_id, ReviewStatus.SUBMITTED, 80);
      await r(plan.plan_id, org.employee2.user_id, ReviewStatus.SUBMITTED, 60);
      await r(plan.plan_id, org.outsider.user_id, ReviewStatus.PENDING);
      await r(old.plan_id, org.employee.user_id, ReviewStatus.SUBMITTED, 10);

      const report = await ctx.moduleRef
        .get(PerformanceReportService)
        .build(range('2026-11-01', '2026-11-30'), ALL);

      expect(
        report.rows.map((row) => [
          row.employee,
          row.reviewer,
          row.finalPercentage,
        ]),
      ).toEqual([
        ['Ehab Test', 'Majd Test', 60],
        ['Eyad Test', 'Majd Test', 80],
        ['Osama Test', '—', null],
      ]);
      expect(values(report)).toEqual([3, 2, 1, '70%', '80%', '60%']);
    });
  });

  describe('tasks report', () => {
    beforeEach(async () => {
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-01-10',
        assignees: [
          { userId: org.employee.user_id, completion: 100 },
          { userId: org.employee2.user_id, completion: 50 },
        ],
      });
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-01-20',
        assignees: [{ userId: org.employee.user_id, completion: 0 }],
      });
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-02-15', // outside
        assignees: [{ userId: org.employee.user_id }],
      });
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-01-05',
        status: TaskStatus.CANCELLED,
        assignees: [{ userId: org.employee2.user_id, completion: 0 }],
      });
    });

    const build = () =>
      ctx.moduleRef
        .get(TasksReportService)
        .build(range('2026-01-01', '2026-01-31'), ALL);

    it('counts tasks, completion and lateness per employee', async () => {
      const report = await build();
      const eyad = report.rows.find((row) => row.employee === 'Eyad Test');
      expect(eyad).toEqual({
        employee: 'Eyad Test',
        department: 'Engineering',
        totalTasks: 2,
        completed: 1,
        inProgress: 1,
        overdue: 1,
        avgCompletion: 50,
        completionRate: 50,
      });
      expect(report.rows).toHaveLength(2);
    });

    it('does not count a cancelled task as overdue', async () => {
      const report = await build();
      const ehab = report.rows.find((row) => row.employee === 'Ehab Test');
      expect(ehab?.overdue).toBe(1);
    });
  });

  describe('recruitment report', () => {
    it('groups applications by position, including the whole last day', async () => {
      const app = (position: string, status: RecruitmentStatus, at: string) =>
        factory.application({ position, status, submittedAt: new Date(at) });
      await app('QA', RecruitmentStatus.PENDING, '2026-11-02T09:00:00Z');
      await app('QA', RecruitmentStatus.REJECTED, '2026-11-15T09:00:00Z');
      await app('QA', RecruitmentStatus.ACCEPTED, '2026-11-30T23:00:00Z');
      await app('Dev', RecruitmentStatus.SHORTLISTED, '2026-11-10T09:00:00Z');
      await app('QA', RecruitmentStatus.ACCEPTED, '2026-10-31T23:59:59Z'); // outside
      await app('Dev', RecruitmentStatus.PENDING, '2026-12-01T00:00:00Z'); // outside

      const report = await ctx.moduleRef
        .get(RecruitmentReportService)
        .build(range('2026-11-01', '2026-11-30'));

      expect(report.rows).toEqual([
        {
          position: 'QA',
          total: 3,
          pending: 1,
          shortlisted: 0,
          interview: 0,
          accepted: 1,
          rejected: 1,
          acceptanceRate: 33.3,
        },
        {
          position: 'Dev',
          total: 1,
          pending: 0,
          shortlisted: 1,
          interview: 0,
          accepted: 0,
          rejected: 0,
          acceptanceRate: 0,
        },
      ]);
      expect(values(report)).toEqual([2, 4, 1, 0, 1, 1, '25%']);
    });
  });

  describe('dashboard', () => {
    beforeEach(async () => {
      const today = getToday();
      await factory.attendance({ userId: org.employee.user_id, date: today });
      await factory.attendance({
        userId: org.sameDeptPeer.user_id,
        date: today,
        status: AttendanceStatus.LATE,
      });
      await factory.attendance({
        userId: org.outsider.user_id,
        date: today,
        status: AttendanceStatus.ABSENT,
      });
      await factory.simpleRequest({ userId: org.employee.user_id });
      await factory.simpleRequest({ userId: org.employee.user_id });
      await factory.simpleRequest({ userId: org.outsider.user_id });
      await factory.simpleRequest({
        userId: org.employee2.user_id,
        status: RequestStatus.APPROVED,
      });
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-01-10',
        assignees: [
          { userId: org.employee.user_id, completion: 0 },
          { userId: org.employee2.user_id, completion: 100 },
        ],
      });
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2999-01-01',
        assignees: [{ userId: org.employee.user_id }],
      });
      const { plan } = await factory.plan({ createdBy: org.hr.user_id });
      await factory.review({
        planId: plan.plan_id,
        userId: org.outsider.user_id,
      });
      await factory.application();
      await factory.application({ status: RecruitmentStatus.REJECTED });
    });

    it('never counts a cancelled task as overdue on the dashboard', async () => {
      await factory.task({
        assignedBy: org.manager.user_id,
        deadline: '2026-01-05',
        status: TaskStatus.CANCELLED,
        assignees: [{ userId: org.employee.user_id, completion: 0 }],
      });
      const report = await ctx.moduleRef.get(DashboardService).build(ALL);
      const engineering = report.rows.find(
        (r) => r.department === 'Engineering',
      );
      expect(engineering?.overdueTasks).toBe(1);
    });

    it('counts today per department for HR, with company-wide applications', async () => {
      const report = await ctx.moduleRef.get(DashboardService).build(ALL);

      expect(
        report.rows.map((r) => [
          r.department,
          r.employees,
          r.presentToday,
          r.presenceRate,
          r.pendingRequests,
          r.overdueTasks,
          r.pendingReviews,
        ]),
      ).toEqual([
        ['Engineering', 4, 2, 50, 2, 1, 0],
        ['Sales', 2, 0, 0, 1, 0, 1],
        ['No department', 1, 0, 0, 0, 0, 0],
      ]);
      expect(values(report)).toEqual([7, '2 (28.6%)', 3, 1, 1, 1]);
    });

    it('limits a manager to the reporting line', async () => {
      const report = await ctx.moduleRef
        .get(DashboardService)
        .build(managerTeam);
      const engineering = report.rows.find(
        (r) => r.department === 'Engineering',
      );
      // the two direct reports; not sameDeptPeer, not the manager himself
      expect(engineering?.employees).toBe(2);
      expect(report.rows).toHaveLength(1);
    });

    it('keeps the attendance report of a manager to the reporting line', async () => {
      const report = await ctx.moduleRef
        .get(AttendanceReportService)
        .build(range('2026-01-01', '2026-12-31'), managerTeam);
      expect(column(report, 'employee').sort()).toEqual([
        'Ehab Test',
        'Eyad Test',
      ]);
    });
  });
});
