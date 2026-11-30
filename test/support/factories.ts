import * as bcrypt from 'bcrypt';
import { DataSource, DeepPartial, ObjectLiteral, EntityTarget } from 'typeorm';
import {
  AttendanceStatus,
  EmploymentType,
  NotificationType,
  PaymentType,
  PlanStatus,
  RecruitmentStatus,
  RepaymentStatus,
  RequestStatus,
  RequestType,
  ReviewStatus,
  Role,
  TaskPriority,
  TaskStatus,
} from '../../src/common/enums/enums';
import { UserEntity } from '../../src/modules/users/user.entity';
import { EmployeeProfileEntity } from '../../src/modules/employees/employee-profile.entity';
import { DepartmentEntity } from '../../src/modules/departments/department.entity';
import { LeaveTypeEntity } from '../../src/modules/leave-types/leave-type.entity';
import { LeaveBalanceEntity } from '../../src/modules/leave-balances/leave-balance.entity';
import { RequestEntity } from '../../src/modules/requests/request.entity';
import { AttendanceEntity } from '../../src/modules/attendance/attendance.entity';
import { TaskEntity } from '../../src/modules/tasks/task.entity';
import { AssignedTaskEntity } from '../../src/modules/tasks/assigned-task.entity';
import { LoanRepaymentEntity } from '../../src/modules/loan-repayments/loan-repayment.entity';
import { PayrollEntity } from '../../src/modules/payroll/payroll.entity';
import { CriteriaCategoryEntity } from '../../src/modules/performance/categories/criteria-category.entity';
import { EvaluationPlanEntity } from '../../src/modules/performance/plans/evaluation-plan.entity';
import { PlanCriterionEntity } from '../../src/modules/performance/plans/plan-criterion.entity';
import { PerformanceReviewEntity } from '../../src/modules/performance/reviews/performance-review.entity';
import { RecruitmentEntity } from '../../src/modules/recruitment/recruitment.entity';
import { NotificationEntity } from '../../src/modules/notifications/notification.entity';
import { buildSchedule } from '../../src/modules/loan-repayments/loan-repayment.helper';

/** Every seeded account uses this password. */
export const TEST_PASSWORD = 'Passw0rd!';

let passwordHash: string | null = null;
function hashedPassword(): string {
  // Cost 4 keeps the seeding fast; bcrypt.compare accepts any cost.
  passwordHash ??= bcrypt.hashSync(TEST_PASSWORD, 4);
  return passwordHash;
}

export interface UserOptions {
  role?: Role;
  firstName?: string;
  lastName?: string;
  email?: string;
  status?: boolean;
  /** false: account without an employee profile. */
  profile?: boolean;
  departmentId?: number | null;
  reportsTo?: number | null;
  position?: string;
  hireDate?: string;
  basicSalary?: number;
  employmentType?: EmploymentType;
  chatUserId?: string | null;
}

export interface SeededUser {
  user_id: number;
  email: string;
  role: Role;
  first_name: string;
  last_name: string;
  fullName: string;
}

/**
 * The org used by most tests.
 *
 *   hr (HR, root)
 *   ├── manager      (Engineering, department manager)
 *   │   ├── employee      (Engineering)
 *   │   └── employee2     (Engineering)
 *   └── otherManager (Sales, department manager)
 *       ├── outsider      (Sales)
 *       └── sameDeptPeer  (Engineering, but reports to otherManager)
 */
export interface Org {
  engineering: DepartmentEntity;
  sales: DepartmentEntity;
  hr: SeededUser;
  manager: SeededUser;
  employee: SeededUser;
  employee2: SeededUser;
  otherManager: SeededUser;
  outsider: SeededUser;
  sameDeptPeer: SeededUser;
}

export class Factory {
  private seq = 0;

  constructor(private readonly dataSource: DataSource) {}

  private next(): number {
    this.seq += 1;
    return this.seq;
  }

  private save<T extends ObjectLiteral>(
    target: EntityTarget<T>,
    data: DeepPartial<T>,
  ): Promise<T> {
    const repo = this.dataSource.getRepository(target);
    return repo.save(repo.create(data));
  }

  async department(
    name = `Dept ${this.next()}`,
    managerId?: number,
  ): Promise<DepartmentEntity> {
    return this.save(DepartmentEntity, {
      department_name: name,
      manager_id: managerId,
    });
  }

  async setDepartmentManager(departmentId: number, managerId: number) {
    await this.dataSource
      .getRepository(DepartmentEntity)
      .update(departmentId, { manager_id: managerId });
  }

  async user(options: UserOptions = {}): Promise<SeededUser> {
    const n = this.next();
    const role = options.role ?? Role.EMPLOYEE;
    const firstName = options.firstName ?? `${role}${n}`;
    const lastName = options.lastName ?? 'Test';

    const user = await this.save(UserEntity, {
      first_name: firstName,
      last_name: lastName,
      email: options.email ?? `${role}.${n}.${Date.now()}@example.test`,
      password: hashedPassword(),
      role,
      status: options.status ?? true,
      phone_number: '0599000000',
      chat_user_id: options.chatUserId ?? null,
    });

    if (options.profile !== false) {
      await this.save(EmployeeProfileEntity, {
        user_id: user.user_id,
        department_id: options.departmentId ?? undefined,
        reports_to: options.reportsTo ?? null,
        position: options.position ?? `${role} position`,
        hire_date: options.hireDate ?? '2020-01-01',
        employment_type: options.employmentType ?? EmploymentType.FULL_TIME,
        basic_salary: options.basicSalary ?? 3000,
      });
    }

    return {
      user_id: user.user_id,
      email: user.email,
      role,
      first_name: firstName,
      last_name: lastName,
      fullName: `${firstName} ${lastName}`,
    };
  }

  async org(): Promise<Org> {
    const hr = await this.user({ role: Role.HR_ADMIN, firstName: 'Hala' });
    const engineering = await this.department('Engineering');
    const sales = await this.department('Sales');

    const manager = await this.user({
      role: Role.MANAGER,
      firstName: 'Majd',
      departmentId: engineering.department_id,
      reportsTo: hr.user_id,
      basicSalary: 5000,
    });
    const otherManager = await this.user({
      role: Role.MANAGER,
      firstName: 'Omar',
      departmentId: sales.department_id,
      reportsTo: hr.user_id,
      basicSalary: 5000,
    });
    await this.setDepartmentManager(engineering.department_id, manager.user_id);
    await this.setDepartmentManager(sales.department_id, otherManager.user_id);
    engineering.manager_id = manager.user_id;
    sales.manager_id = otherManager.user_id;

    const employee = await this.user({
      firstName: 'Eyad',
      departmentId: engineering.department_id,
      reportsTo: manager.user_id,
    });
    const employee2 = await this.user({
      firstName: 'Ehab',
      departmentId: engineering.department_id,
      reportsTo: manager.user_id,
    });
    const outsider = await this.user({
      firstName: 'Osama',
      departmentId: sales.department_id,
      reportsTo: otherManager.user_id,
    });
    const sameDeptPeer = await this.user({
      firstName: 'Sami',
      departmentId: engineering.department_id,
      reportsTo: otherManager.user_id,
    });

    return {
      engineering,
      sales,
      hr,
      manager,
      employee,
      employee2,
      otherManager,
      outsider,
      sameDeptPeer,
    };
  }

  async leaveType(
    options: {
      name?: string;
      payment?: PaymentType;
      defaultDays?: number;
      serviceTiers?: boolean;
    } = {},
  ): Promise<LeaveTypeEntity> {
    return this.save(LeaveTypeEntity, {
      type_name: options.name ?? `Leave ${this.next()}`,
      payment_type: options.payment ?? PaymentType.PAID,
      default_days: options.defaultDays ?? 21,
      uses_service_tiers: options.serviceTiers ?? false,
    });
  }

  async leaveBalance(options: {
    userId: number;
    leaveTypeId: number;
    year: number;
    total?: number;
    carried?: number;
    used?: number;
    manual?: boolean;
  }): Promise<LeaveBalanceEntity> {
    return this.save(LeaveBalanceEntity, {
      user_id: options.userId,
      leave_type_id: options.leaveTypeId,
      year: options.year,
      total_days: options.total ?? 21,
      carried_over: options.carried ?? 0,
      used_days: options.used ?? 0,
      is_manual: options.manual ?? false,
    });
  }

  async leaveRequest(options: {
    userId: number;
    leaveTypeId: number;
    start: string;
    end: string;
    status?: RequestStatus;
    reviewedBy?: number;
  }): Promise<RequestEntity> {
    return this.save(RequestEntity, {
      user_id: options.userId,
      request_type: RequestType.LEAVE,
      leave_type_id: options.leaveTypeId,
      start_date: options.start,
      end_date: options.end,
      reason: 'Seeded leave',
      request_status: options.status ?? RequestStatus.PENDING,
      reviewed_by: options.reviewedBy,
    });
  }

  async simpleRequest(options: {
    userId: number;
    type?: RequestType;
    status?: RequestStatus;
  }): Promise<RequestEntity> {
    return this.save(RequestEntity, {
      user_id: options.userId,
      request_type: options.type ?? RequestType.PERMISSION,
      request_title:
        options.type === RequestType.CUSTOM ? 'Custom request' : undefined,
      reason: 'Seeded request',
      request_status: options.status ?? RequestStatus.PENDING,
    });
  }

  /** An approved loan with its repayment schedule, as the review flow makes it. */
  async approvedLoan(options: {
    userId: number;
    amount: number;
    months: number;
    reviewedBy: number;
    from?: Date;
  }): Promise<{ request: RequestEntity; installments: LoanRepaymentEntity[] }> {
    const request = await this.save(RequestEntity, {
      user_id: options.userId,
      request_type: RequestType.LOAN,
      loan_amount: options.amount,
      repayment_period: options.months,
      reason: 'Seeded loan',
      request_status: RequestStatus.APPROVED,
      reviewed_by: options.reviewedBy,
    });
    const installments: LoanRepaymentEntity[] = [];
    for (const row of buildSchedule(
      options.amount,
      options.months,
      options.from ?? new Date(),
    )) {
      installments.push(
        await this.save(LoanRepaymentEntity, {
          request_id: request.request_id,
          installment_no: row.installment_no,
          due_date: row.due_date,
          amount: row.amount,
          repayment_status: RepaymentStatus.PENDING,
        }),
      );
    }
    return { request, installments };
  }

  async attendance(options: {
    userId: number;
    date: string;
    checkIn?: string;
    checkOut?: string | null;
    status?: AttendanceStatus;
    hours?: number | null;
  }): Promise<AttendanceEntity> {
    return this.save(AttendanceEntity, {
      user_id: options.userId,
      attendance_date: options.date,
      check_in_time: options.checkIn ?? '08:00:00',
      check_out_time: options.checkOut ?? undefined,
      attendance_status: options.status ?? AttendanceStatus.PRESENT,
      working_hours: options.hours ?? undefined,
    });
  }

  async task(options: {
    assignedBy: number;
    assignees: { userId: number; completion?: number }[];
    title?: string;
    deadline?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
  }): Promise<TaskEntity> {
    const task = await this.save(TaskEntity, {
      assigned_by: options.assignedBy,
      task_title: options.title ?? `Task ${this.next()}`,
      description: 'Seeded task',
      deadline: options.deadline ?? '2030-01-01',
      task_priority: options.priority ?? TaskPriority.MEDIUM,
      task_status: options.status ?? TaskStatus.TODO,
    });
    for (const assignee of options.assignees) {
      await this.save(AssignedTaskEntity, {
        task_id: task.task_id,
        user_id: assignee.userId,
        completion_percentage: assignee.completion ?? 0,
      });
    }
    return task;
  }

  async payroll(options: {
    userId: number;
    month: string;
    basic?: number;
    bonuses?: number;
    deductions?: number;
  }): Promise<PayrollEntity> {
    const basic = options.basic ?? 3000;
    const bonuses = options.bonuses ?? 0;
    const deductions = options.deductions ?? 0;
    return this.save(PayrollEntity, {
      user_id: options.userId,
      salary_month: options.month,
      basic_salary: basic,
      bonuses,
      deductions,
      net_salary: basic + bonuses - deductions,
    });
  }

  async category(name = `Category ${this.next()}`, active = true) {
    return this.save(CriteriaCategoryEntity, {
      category_name: name,
      description: 'Seeded category',
      is_active: active,
    });
  }

  /** A plan with its criteria. Weights default to 60/40 on a 1-5 scale. */
  async plan(options: {
    createdBy: number;
    status?: PlanStatus;
    departmentId?: number;
    name?: string;
    criteria?: { weight: number; maxScore?: number }[];
    periodStart?: string;
    periodEnd?: string;
    submissionStart?: string;
    submissionEnd?: string;
  }): Promise<{ plan: EvaluationPlanEntity; criteria: PlanCriterionEntity[] }> {
    const category = await this.category();
    const plan = await this.save(EvaluationPlanEntity, {
      plan_name: options.name ?? `Plan ${this.next()}`,
      department_id: options.departmentId,
      created_by: options.createdBy,
      period_start: options.periodStart ?? '2026-01-01',
      period_end: options.periodEnd ?? '2026-12-31',
      submission_start: options.submissionStart ?? '2026-01-01',
      submission_end: options.submissionEnd ?? '2099-12-31',
      plan_status: options.status ?? PlanStatus.DRAFT,
    });
    const criteria: PlanCriterionEntity[] = [];
    const specs = options.criteria ?? [{ weight: 60 }, { weight: 40 }];
    for (const [index, spec] of specs.entries()) {
      criteria.push(
        await this.save(PlanCriterionEntity, {
          plan_id: plan.plan_id,
          category_id: category.category_id,
          criteria_text: `Criterion ${index + 1}`,
          weight: spec.weight,
          max_score: spec.maxScore ?? 5,
          display_order: index,
        }),
      );
    }
    return { plan, criteria };
  }

  async review(options: {
    planId: number;
    userId: number;
    status?: ReviewStatus;
    reviewedBy?: number;
    percentage?: number;
    totalScore?: number;
  }): Promise<PerformanceReviewEntity> {
    return this.save(PerformanceReviewEntity, {
      plan_id: options.planId,
      reviewed_user_id: options.userId,
      review_status: options.status ?? ReviewStatus.PENDING,
      reviewed_by: options.reviewedBy,
      final_percentage: options.percentage,
      total_score: options.totalScore,
      submitted_at:
        options.status === ReviewStatus.SUBMITTED ? new Date() : undefined,
    });
  }

  async application(
    options: {
      name?: string;
      position?: string;
      status?: RecruitmentStatus;
      cvFile?: string;
      submittedAt?: Date;
      interviewAt?: Date | null;
      meetingUrl?: string | null;
    } = {},
  ): Promise<RecruitmentEntity> {
    const n = this.next();
    const saved = await this.save(RecruitmentEntity, {
      applicant_name: options.name ?? `Applicant ${n}`,
      email: `applicant.${n}@example.test`,
      phone_number: '0599111222',
      cv_file: options.cvFile ?? `missing-${n}.pdf`,
      applied_position: options.position ?? 'Backend Developer',
      application_status: options.status ?? RecruitmentStatus.PENDING,
      interview_at: options.interviewAt ?? null,
      meeting_url: options.meetingUrl ?? null,
    });
    if (options.submittedAt) {
      await this.dataSource.query(
        'UPDATE recruitment SET submission_date = ? WHERE application_id = ?',
        [options.submittedAt, saved.application_id],
      );
    }
    return saved;
  }

  async notification(options: {
    userId: number;
    read?: boolean;
    type?: NotificationType;
    title?: string;
  }): Promise<NotificationEntity> {
    return this.save(NotificationEntity, {
      user_id: options.userId,
      type: options.type ?? NotificationType.TASK_ASSIGNED,
      title: options.title ?? 'Seeded notification',
      message: 'Seeded message',
      is_read: options.read ?? false,
    });
  }
}
