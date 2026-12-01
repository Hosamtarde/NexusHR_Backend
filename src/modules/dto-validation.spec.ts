import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateRequestDto } from './requests/dto/create-request.dto';
import { ReviewRequestDto } from './requests/dto/review-request.dto';
import { CreateEmployeeDto } from './employees/dto/create-employee.dto';
import { UpdateEmployeeDto } from './employees/dto/update-employee.dto';
import { CreateTaskDto } from './tasks/dto/create-task.dto';
import { UpdateCompletionDto } from './tasks/dto/update-completion.dto';
import { UpdateTaskStatusDto } from './tasks/dto/update-task-status.dto';
import { CreatePlanDto } from './performance/plans/dto/create-plan.dto';
import { SubmitReviewDto } from './performance/reviews/dto/submit-review.dto';
import { CreateCategoryDto } from './performance/categories/dto/create-category.dto';
import { ChangeManagerDto } from './org-chart/dto/change-manager.dto';
import { OrgListQueryDto } from './org-chart/dto/org-list-query.dto';
import { LoginDto } from './auth/dto/login.dto';
import { RefreshTokenDto } from './auth/dto/refresh-token.dto';
import { ChangePasswordDto } from './users/dto/change-password.dto';
import { SetPasswordDto } from './users/dto/set-password.dto';
import { UpdateProfileDto } from './users/dto/update-profile.dto';
import { UpdateRoleDto } from './users/dto/update-role.dto';
import { ApplyDto } from './recruitment/dto/apply.dto';
import { ScheduleInterviewDto } from './recruitment/dto/schedule-interview.dto';
import { UpdateApplicationStatusDto } from './recruitment/dto/update-status.dto';
import { UpdateLeaveBalanceDto } from './leave-balances/dto/update-leave-balance.dto';
import { QueryLeaveBalancesDto } from './leave-balances/dto/query-leave-balances.dto';
import { CreateLeaveTypeDto } from './leave-types/dto/create-leave-type.dto';
import { GeneratePayrollDto } from './payroll/dto/generate-payroll.dto';
import { UpdatePayrollDto } from './payroll/dto/update-payroll.dto';
import { QueryNotificationsDto } from './notifications/dto/query-notifications.dto';
import { CreateNotificationDto } from './notifications/dto/create-notification.dto';
import { CreateDepartmentDto } from './departments/dto/create-department.dto';
import { UpdateDepartmentDto } from './departments/dto/update-department.dto';

type Ctor = new () => object;

/** Property names that fail validation, nested ones as "parent.child". */
async function invalid(dto: Ctor, plain: Record<string, unknown>) {
  const errors = await validate(plainToInstance(dto, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const names: string[] = [];
  const walk = (list: typeof errors, prefix: string) => {
    for (const error of list) {
      const name = prefix ? `${prefix}.${error.property}` : error.property;
      if (error.constraints) names.push(name);
      if (error.children?.length) walk(error.children, name);
    }
  };
  walk(errors, '');
  return names.sort();
}

describe('request validation', () => {
  describe('CreateRequestDto', () => {
    const base = { reason: 'Because' };

    it('needs a leave type and both dates for a leave', async () => {
      expect(
        await invalid(CreateRequestDto, { ...base, request_type: 'leave' }),
      ).toEqual(['end_date', 'leave_type_id', 'start_date']);
      expect(
        await invalid(CreateRequestDto, {
          ...base,
          request_type: 'leave',
          leave_type_id: 1,
          start_date: '2026-03-01',
          end_date: '2026-03-02',
        }),
      ).toEqual([]);
    });

    it('needs a positive amount and a whole number of months for a loan', async () => {
      expect(
        await invalid(CreateRequestDto, {
          ...base,
          request_type: 'loan',
          loan_amount: 0,
          repayment_period: 1.5,
        }),
      ).toEqual(['loan_amount', 'repayment_period']);
    });

    it('needs a 3+ character title only for a custom request', async () => {
      expect(
        await invalid(CreateRequestDto, {
          ...base,
          request_type: 'custom',
          request_title: 'ab',
        }),
      ).toEqual(['request_title']);
      expect(
        await invalid(CreateRequestDto, {
          ...base,
          request_type: 'permission',
        }),
      ).toEqual([]);
    });

    it('rejects an unknown type, a missing reason and unknown fields', async () => {
      expect(
        await invalid(CreateRequestDto, { request_type: 'bonus', user_id: 3 }),
      ).toEqual(['reason', 'request_type', 'user_id']);
    });
  });

  it('ReviewRequestDto only accepts a decision: approved or rejected', async () => {
    for (const status of ['maybe', 'pending']) {
      expect(await invalid(ReviewRequestDto, { status })).toEqual(['status']);
    }
    for (const status of ['approved', 'rejected']) {
      expect(await invalid(ReviewRequestDto, { status })).toEqual([]);
    }
  });

  describe('CreateEmployeeDto', () => {
    const valid = {
      first_name: 'Rana',
      last_name: 'Saleh',
      email: 'rana@example.test',
      password: 'Secret1',
      position: 'QA',
      hire_date: '2026-01-15',
      basic_salary: 2800,
      employment_type: 'full_time',
    };

    it('accepts a complete employee', async () => {
      expect(await invalid(CreateEmployeeDto, valid)).toEqual([]);
    });

    it('rejects a bad email, short password, negative salary and unknown type', async () => {
      expect(
        await invalid(CreateEmployeeDto, {
          ...valid,
          email: 'nope',
          password: '12345',
          basic_salary: -1,
          employment_type: 'intern',
          hire_date: '15/01/2026',
        }),
      ).toEqual([
        'basic_salary',
        'email',
        'employment_type',
        'hire_date',
        'password',
      ]);
    });

    it('cannot set the role through the employee form', async () => {
      expect(
        await invalid(CreateEmployeeDto, { ...valid, role: 'hr_admin' }),
      ).toEqual(['role']);
    });

    it('accepts a partial update', async () => {
      expect(await invalid(UpdateEmployeeDto, { basic_salary: 3000 })).toEqual(
        [],
      );
    });
  });

  describe('tasks', () => {
    it('needs at least one assignee with integer ids', async () => {
      const base = {
        task_title: 'T',
        description: 'D',
        deadline: '2026-12-01',
        task_priority: 'high',
      };
      expect(
        await invalid(CreateTaskDto, { ...base, assigned_user_ids: [] }),
      ).toEqual(['assigned_user_ids']);
      expect(
        await invalid(CreateTaskDto, { ...base, assigned_user_ids: ['7'] }),
      ).toEqual(['assigned_user_ids']);
      expect(
        await invalid(CreateTaskDto, { ...base, assigned_user_ids: [7] }),
      ).toEqual([]);
    });

    it('keeps completion between 0 and 100', async () => {
      expect(
        await invalid(UpdateCompletionDto, { completion_percentage: 101 }),
      ).toEqual(['completion_percentage']);
      expect(
        await invalid(UpdateCompletionDto, { completion_percentage: -1 }),
      ).toEqual(['completion_percentage']);
      expect(
        await invalid(UpdateCompletionDto, { completion_percentage: 100 }),
      ).toEqual([]);
    });

    it('accepts only known task statuses', async () => {
      expect(await invalid(UpdateTaskStatusDto, { status: 'done' })).toEqual([
        'status',
      ]);
      expect(
        await invalid(UpdateTaskStatusDto, { status: 'cancelled' }),
      ).toEqual([]);
    });
  });

  describe('performance', () => {
    const plan = {
      plan_name: 'Q4',
      period_start: '2026-10-01',
      period_end: '2026-12-31',
      submission_start: '2027-01-01',
      submission_end: '2027-01-10',
      criteria: [{ category_id: 1, criteria_text: 'Accuracy', weight: 100 }],
    };

    it('accepts a plan with valid criteria', async () => {
      expect(await invalid(CreatePlanDto, plan)).toEqual([]);
    });

    it('validates every criterion and the date format', async () => {
      expect(
        await invalid(CreatePlanDto, {
          ...plan,
          period_start: '2026-10-01T00:00:00Z',
          criteria: [
            { category_id: 1, criteria_text: '', weight: 0, max_score: 11 },
          ],
        }),
      ).toEqual([
        'criteria.0.criteria_text',
        'criteria.0.max_score',
        'criteria.0.weight',
        'period_start',
      ]);
    });

    it('needs at least one criterion', async () => {
      expect(await invalid(CreatePlanDto, { ...plan, criteria: [] })).toEqual([
        'criteria',
      ]);
    });

    it('needs scores of at least 1 on a review', async () => {
      expect(
        await invalid(SubmitReviewDto, {
          scores: [{ criteria_id: 1, score: 0 }],
        }),
      ).toEqual(['scores.0.score']);
      expect(await invalid(SubmitReviewDto, { scores: [] })).toEqual([
        'scores',
      ]);
    });

    it('needs a category name', async () => {
      expect(await invalid(CreateCategoryDto, { category_name: '' })).toEqual([
        'category_name',
      ]);
    });
  });

  describe('org chart', () => {
    it('accepts null to detach a manager, but not zero', async () => {
      expect(await invalid(ChangeManagerDto, { managerId: null })).toEqual([]);
      expect(await invalid(ChangeManagerDto, { managerId: 0 })).toEqual([
        'managerId',
      ]);
    });

    it('caps the list page size at 100', async () => {
      expect(await invalid(OrgListQueryDto, { limit: '101' })).toEqual([
        'limit',
      ]);
      expect(
        await invalid(OrgListQueryDto, { limit: '100', departmentId: '2' }),
      ).toEqual([]);
    });
  });

  describe('auth and users', () => {
    it('validates the login form', async () => {
      expect(await invalid(LoginDto, { email: 'x', password: '123' })).toEqual([
        'email',
        'password',
      ]);
      expect(await invalid(RefreshTokenDto, { refresh_token: '' })).toEqual([
        'refresh_token',
      ]);
    });

    it('needs 8+ characters for a new password, set by the user or by HR', async () => {
      expect(
        await invalid(ChangePasswordDto, {
          current_password: 'x',
          new_password: 'short',
        }),
      ).toEqual(['new_password']);
      expect(
        await invalid(SetPasswordDto, { new_password: '1234567' }),
      ).toEqual(['new_password']);
      expect(
        await invalid(SetPasswordDto, { new_password: '12345678' }),
      ).toEqual([]);
    });

    it('checks the phone format and does not let users change their own role', async () => {
      expect(
        await invalid(UpdateProfileDto, { phone_number: 'call me' }),
      ).toEqual(['phone_number']);
      expect(await invalid(UpdateProfileDto, { role: 'hr_admin' })).toEqual([
        'role',
      ]);
      expect(await invalid(UpdateRoleDto, { role: 'admin' })).toEqual(['role']);
    });
  });

  describe('recruitment', () => {
    it('validates the public application form', async () => {
      expect(
        await invalid(ApplyDto, {
          applicant_name: '',
          email: 'x',
          applied_position: 'QA',
        }),
      ).toEqual(['applicant_name', 'email']);
    });

    it('needs an ISO date for an interview and a known status', async () => {
      expect(
        await invalid(ScheduleInterviewDto, { interview_at: 'tomorrow' }),
      ).toEqual(['interview_at']);
      expect(
        await invalid(UpdateApplicationStatusDto, { status: 'hired' }),
      ).toEqual(['status']);
    });
  });

  describe('leave and payroll', () => {
    it('allows half days on a balance but not more decimals', async () => {
      expect(await invalid(UpdateLeaveBalanceDto, { used_days: 2.5 })).toEqual(
        [],
      );
      expect(await invalid(UpdateLeaveBalanceDto, { used_days: 2.25 })).toEqual(
        ['used_days'],
      );
      expect(await invalid(UpdateLeaveBalanceDto, { total_days: 366 })).toEqual(
        ['total_days'],
      );
    });

    it('keeps the balance year in range', async () => {
      expect(await invalid(QueryLeaveBalancesDto, { year: '1999' })).toEqual([
        'year',
      ]);
      expect(await invalid(QueryLeaveBalancesDto, { year: '2026' })).toEqual(
        [],
      );
    });

    it('validates a leave type', async () => {
      expect(
        await invalid(CreateLeaveTypeDto, {
          type_name: 'X',
          payment_type: 'partly',
          default_days: 400,
        }),
      ).toEqual(['default_days', 'payment_type', 'type_name']);
    });

    it('validates payroll generation and edits', async () => {
      expect(
        await invalid(GeneratePayrollDto, {
          salary_month: '2026-13-01',
          bonuses: -5,
        }),
      ).toEqual(['bonuses', 'salary_month']);
      expect(await invalid(UpdatePayrollDto, { deductions: 10.555 })).toEqual([
        'deductions',
      ]);
    });
  });

  describe('notifications and departments', () => {
    it('reads unreadOnly from the query string', () => {
      const dto = plainToInstance(QueryNotificationsDto, {
        unreadOnly: 'true',
      });
      expect(dto.unreadOnly).toBe(true);
      expect(
        plainToInstance(QueryNotificationsDto, { unreadOnly: 'no' }).unreadOnly,
      ).toBe(false);
    });

    it('validates an internal notification', async () => {
      expect(
        await invalid(CreateNotificationDto, {
          user_id: 1,
          type: 'x',
          title: '',
          message: 'm',
        }),
      ).toEqual(['title', 'type']);
    });

    it('validates a department', async () => {
      expect(
        await invalid(CreateDepartmentDto, { department_name: '' }),
      ).toEqual(['department_name']);
      expect(await invalid(UpdateDepartmentDto, { manager_id: 'x' })).toEqual([
        'manager_id',
      ]);
    });
  });
});
