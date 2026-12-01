import { HttpException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { UserEntity } from '../../src/modules/users/user.entity';
import { AttendanceEntity } from '../../src/modules/attendance/attendance.entity';
import { LeaveBalanceEntity } from '../../src/modules/leave-balances/leave-balance.entity';
import { PerformanceReviewEntity } from '../../src/modules/performance/reviews/performance-review.entity';
import { EmployeeProfileEntity } from '../../src/modules/employees/employee-profile.entity';
import { NotificationEntity } from '../../src/modules/notifications/notification.entity';
import { EmployeesService } from '../../src/modules/employees/employees.service';
import { DepartmentsService } from '../../src/modules/departments/departments.service';
import { TasksService } from '../../src/modules/tasks/tasks.service';
import { PayrollService } from '../../src/modules/payroll/payroll.service';
import { LeaveTypesService } from '../../src/modules/leave-types/leave-types.service';
import {
  EmploymentType,
  PaymentType,
  Role,
} from '../../src/common/enums/enums';

/** Resolves to the error a promise rejects with (fails if it resolves). */
async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the call to fail');
}

const isDuplicate = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY';

const isForeignKey = (error: unknown) =>
  error instanceof QueryFailedError &&
  /ER_NO_REFERENCED_ROW|ER_ROW_IS_REFERENCED/.test(
    String((error.driverError as { code?: string }).code),
  );

describe('Database constraints (integration)', () => {
  let ctx: TestContext;
  let factory: Factory;
  let org: Org;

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
  });

  describe('unique keys', () => {
    it('rejects a second user with the same email', async () => {
      const error = await failure(factory.user({ email: org.employee.email }));
      expect(isDuplicate(error)).toBe(true);
    });

    it('keeps one attendance row per user and day', async () => {
      await factory.attendance({
        userId: org.employee.user_id,
        date: '2026-11-02',
      });
      const error = await failure(
        factory.attendance({
          userId: org.employee.user_id,
          date: '2026-11-02',
        }),
      );
      expect(isDuplicate(error)).toBe(true);
      await expect(
        factory.attendance({
          userId: org.employee2.user_id,
          date: '2026-11-02',
        }),
      ).resolves.toBeDefined();
    });

    it('keeps one leave balance per user, type and year', async () => {
      const type = await factory.leaveType();
      const row = {
        userId: org.employee.user_id,
        leaveTypeId: type.leave_type_id,
        year: 2026,
      };
      await factory.leaveBalance(row);
      expect(isDuplicate(await failure(factory.leaveBalance(row)))).toBe(true);
      await expect(
        factory.leaveBalance({ ...row, year: 2027 }),
      ).resolves.toBeDefined();
    });

    it('keeps one payslip per user and salary_month value', async () => {
      await factory.payroll({
        userId: org.employee.user_id,
        month: '2026-11-01',
      });
      const error = await failure(
        factory.payroll({ userId: org.employee.user_id, month: '2026-11-01' }),
      );
      expect(isDuplicate(error)).toBe(true);
    });

    it('keeps one review per plan and employee', async () => {
      const { plan } = await factory.plan({ createdBy: org.hr.user_id });
      await factory.review({
        planId: plan.plan_id,
        userId: org.employee.user_id,
      });
      const error = await failure(
        factory.review({ planId: plan.plan_id, userId: org.employee.user_id }),
      );
      expect(isDuplicate(error)).toBe(true);
    });

    it('keeps chat account ids unique but allows many NULLs', async () => {
      await ctx.dataSource
        .getRepository(UserEntity)
        .update(org.employee.user_id, { chat_user_id: 'rc-1' });
      const error = await failure(
        ctx.dataSource
          .getRepository(UserEntity)
          .update(org.employee2.user_id, { chat_user_id: 'rc-1' }),
      );
      expect(isDuplicate(error)).toBe(true);
      const nulls = await ctx.dataSource
        .getRepository(UserEntity)
        .createQueryBuilder('u')
        .addSelect('u.chat_user_id')
        .where('u.chat_user_id IS NULL')
        .getCount();
      expect(nulls).toBeGreaterThan(1);
    });

    it('turns a duplicate leave type name into 409 before hitting the index', async () => {
      const service = ctx.moduleRef.get(LeaveTypesService);
      await service.create({
        type_name: 'Annual',
        payment_type: PaymentType.PAID,
        default_days: 21,
      });
      const error = await failure(
        service.create({
          type_name: 'Annual',
          payment_type: PaymentType.PAID,
          default_days: 5,
        }),
      );
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(409);
    });
  });

  describe('foreign keys', () => {
    it('refuses attendance for a user that does not exist', async () => {
      const error = await failure(
        ctx.dataSource.getRepository(AttendanceEntity).insert({
          user_id: 999999,
          attendance_date: '2026-11-02',
        }),
      );
      expect(isForeignKey(error)).toBe(true);
    });

    it('refuses a leave balance for an unknown leave type', async () => {
      const error = await failure(
        ctx.dataSource.getRepository(LeaveBalanceEntity).insert({
          user_id: org.employee.user_id,
          leave_type_id: 999999,
          year: 2026,
        }),
      );
      expect(isForeignKey(error)).toBe(true);
    });

    it('clears reports_to when the manager row is hard-deleted', async () => {
      const temp = await factory.user({ role: Role.MANAGER });
      const report = await factory.user({ reportsTo: temp.user_id });
      await ctx.dataSource.query(
        'DELETE FROM employee_profiles WHERE user_id = ?',
        [temp.user_id],
      );
      await ctx.dataSource.query('DELETE FROM users WHERE user_id = ?', [
        temp.user_id,
      ]);
      const profile = await ctx.dataSource
        .getRepository(EmployeeProfileEntity)
        .findOneByOrFail({ user_id: report.user_id });
      expect(profile.reports_to).toBeNull();
    });

    it('deletes notifications with their user (ON DELETE CASCADE)', async () => {
      const temp = await factory.user({ profile: false });
      await factory.notification({ userId: temp.user_id });
      await ctx.dataSource.query('DELETE FROM users WHERE user_id = ?', [
        temp.user_id,
      ]);
      expect(
        await ctx.dataSource
          .getRepository(NotificationEntity)
          .countBy({ user_id: temp.user_id }),
      ).toBe(0);
    });

    it('rejects a review for a plan or user that does not exist', async () => {
      const error = await failure(
        ctx.dataSource.getRepository(PerformanceReviewEntity).insert({
          plan_id: 999999,
          reviewed_user_id: org.employee.user_id,
        }),
      );
      expect(isForeignKey(error)).toBe(true);
    });
  });

  describe('service calls that hit a constraint (known bugs)', () => {
    // TODO: known bug. assigned_tasks.task_id references tasks with ON DELETE
    // NO ACTION, and TasksService.remove deletes the task row only, so every
    // task that has an assignee (all of them) fails with a 500.
    it.failing('deletes a task that has assignees', async () => {
      const task = await factory.task({
        assignedBy: org.manager.user_id,
        assignees: [{ userId: org.employee.user_id }],
      });
      await ctx.moduleRef
        .get(TasksService)
        .remove(task.task_id, org.manager.user_id, Role.MANAGER);
      const rows = await ctx.dataSource.query<unknown[]>(
        'SELECT 1 FROM tasks WHERE task_id = ?',
        [task.task_id],
      );
      expect(rows).toHaveLength(0);
    });

    it('confirms the task delete fails on the foreign key, not on a check', async () => {
      const task = await factory.task({
        assignedBy: org.manager.user_id,
        assignees: [{ userId: org.employee.user_id }],
      });
      const error = await failure(
        ctx.moduleRef
          .get(TasksService)
          .remove(task.task_id, org.manager.user_id, Role.MANAGER),
      );
      expect(isForeignKey(error)).toBe(true);
    });

    // TODO: known bug. Deleting a department that still has employees (or is
    // used by a plan) is not checked, so the FK error surfaces as a 500
    // instead of a 409 with a clear message.
    it.failing(
      'refuses to delete a department in use with an HTTP error',
      async () => {
        const error = await failure(
          ctx.moduleRef
            .get(DepartmentsService)
            .remove(org.engineering.department_id),
        );
        expect(error).toBeInstanceOf(HttpException);
      },
    );

    it('confirms the department delete fails on the foreign key', async () => {
      const error = await failure(
        ctx.moduleRef
          .get(DepartmentsService)
          .remove(org.engineering.department_id),
      );
      expect(isForeignKey(error)).toBe(true);
    });

    // TODO: known bug. An unknown department_id is not checked before the
    // insert, so the FK error surfaces as a 500 instead of a 400/404.
    it.failing(
      'rejects an employee for an unknown department with an HTTP error',
      async () => {
        const error = await failure(
          ctx.moduleRef.get(EmployeesService).create({
            first_name: 'New',
            last_name: 'Person',
            email: 'new.person@example.test',
            password: 'Secret123',
            department_id: 999999,
            position: 'QA',
            hire_date: '2026-01-01',
            basic_salary: 2000,
            employment_type: EmploymentType.FULL_TIME,
          }),
        );
        expect(error).toBeInstanceOf(HttpException);
      },
    );

    it('rolls the user row back when the profile insert fails', async () => {
      await failure(
        ctx.moduleRef.get(EmployeesService).create({
          first_name: 'New',
          last_name: 'Person',
          email: 'rolled.back@example.test',
          password: 'Secret123',
          department_id: 999999,
          position: 'QA',
          hire_date: '2026-01-01',
          basic_salary: 2000,
          employment_type: EmploymentType.FULL_TIME,
        }),
      );
      expect(
        await ctx.dataSource
          .getRepository(UserEntity)
          .countBy({ email: 'rolled.back@example.test' }),
      ).toBe(0);
    });

    it('refuses a second payslip for the same month sent with another day', async () => {
      const payroll = ctx.moduleRef.get(PayrollService);
      await factory.approvedLoan({
        userId: org.employee.user_id,
        amount: 600,
        months: 3,
        reviewedBy: org.hr.user_id,
      });
      const first = await payroll.generateForEmployee(
        org.employee.user_id,
        '2026-02-01',
      );
      const error = await failure(
        payroll.generateForEmployee(org.employee.user_id, '2026-02-15'),
      );

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(409);
      expect(first.salary_month).toBe('2026-02-01');
      expect(
        await ctx.dataSource.query(
          'SELECT COUNT(*) AS n FROM payroll_records WHERE user_id = ?',
          [org.employee.user_id],
        ),
      ).toEqual([{ n: '1' }]);
      expect(
        await ctx.dataSource.query(
          "SELECT COUNT(*) AS n FROM loan_repayments WHERE repayment_status = 'paid'",
        ),
      ).toEqual([{ n: '1' }]);
    });

    it('stores a mid-month request as the first day of the month', async () => {
      const payslip = await ctx.moduleRef
        .get(PayrollService)
        .generateForEmployee(org.employee2.user_id, '2026-03-20');
      expect(payslip.salary_month).toBe('2026-03-01');
    });
  });
});
