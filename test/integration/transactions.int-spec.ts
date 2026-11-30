import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { waitFor } from '../support/wait-for';
import { Factory, Org } from '../support/factories';
import { RequestsService } from '../../src/modules/requests/requests.service';
import { PayrollService } from '../../src/modules/payroll/payroll.service';
import { RequestEntity } from '../../src/modules/requests/request.entity';
import { LeaveBalanceEntity } from '../../src/modules/leave-balances/leave-balance.entity';
import { LoanRepaymentEntity } from '../../src/modules/loan-repayments/loan-repayment.entity';
import { PayrollEntity } from '../../src/modules/payroll/payroll.entity';
import { NotificationEntity } from '../../src/modules/notifications/notification.entity';
import {
  NotificationType,
  PaymentType,
  RepaymentStatus,
  RequestStatus,
  RequestType,
} from '../../src/common/enums/enums';

describe('Transactions and rollback (integration)', () => {
  let ctx: TestContext;
  let factory: Factory;
  let org: Org;
  let requests: RequestsService;
  let payroll: PayrollService;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
    requests = ctx.moduleRef.get(RequestsService);
    payroll = ctx.moduleRef.get(PayrollService);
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

  const balanceOf = (userId: number, leaveTypeId: number) =>
    ctx.dataSource.getRepository(LeaveBalanceEntity).findOneByOrFail({
      user_id: userId,
      leave_type_id: leaveTypeId,
      year: 2026,
    });

  const requestOf = (id: number) =>
    ctx.dataSource
      .getRepository(RequestEntity)
      .findOneByOrFail({ request_id: id });

  describe('request review and leave balance', () => {
    let typeId: number;

    beforeEach(async () => {
      const type = await factory.leaveType({
        name: 'Annual',
        payment: PaymentType.PAID,
      });
      typeId = type.leave_type_id;
      await factory.leaveBalance({
        userId: org.employee.user_id,
        leaveTypeId: typeId,
        year: 2026,
        total: 5,
      });
    });

    const submit = (start: string, end: string) =>
      requests.create(org.employee.user_id, {
        request_type: RequestType.LEAVE,
        leave_type_id: typeId,
        start_date: start,
        end_date: end,
        reason: 'Trip',
      });

    it('deducts the balance and marks the request approved in one go', async () => {
      const request = await submit('2026-03-01', '2026-03-03');
      await requests.review(
        request.request_id,
        { status: RequestStatus.APPROVED },
        org.manager.user_id,
      );

      expect(
        Number((await balanceOf(org.employee.user_id, typeId)).used_days),
      ).toBe(3);
      expect(await requestOf(request.request_id)).toMatchObject({
        request_status: RequestStatus.APPROVED,
        reviewed_by: org.manager.user_id,
      });
    });

    it('rolls back the approval when the balance ran out after submission', async () => {
      const first = await submit('2026-03-01', '2026-03-03');
      const second = await submit('2026-04-01', '2026-04-03');
      await requests.review(
        first.request_id,
        { status: RequestStatus.APPROVED },
        org.hr.user_id,
      );
      // the first approval notifies the decision and the low balance (2 left)
      const notificationsBefore = await waitFor(async () => {
        const types = (
          await ctx.dataSource
            .getRepository(NotificationEntity)
            .findBy({ user_id: org.employee.user_id })
        ).map((n) => n.type);
        expect(types.sort()).toEqual(
          [
            NotificationType.LEAVE_BALANCE_LOW,
            NotificationType.REQUEST_REVIEWED,
          ].sort(),
        );
        return types.length;
      });

      await expect(
        requests.review(
          second.request_id,
          { status: RequestStatus.APPROVED },
          org.hr.user_id,
        ),
      ).rejects.toThrow('Insufficient balance. Requested 3 days, available 2.');

      expect(await requestOf(second.request_id)).toMatchObject({
        request_status: RequestStatus.PENDING,
        reviewed_by: null,
      });
      expect(
        Number((await balanceOf(org.employee.user_id, typeId)).used_days),
      ).toBe(3);
      expect(
        await ctx.dataSource
          .getRepository(NotificationEntity)
          .countBy({ user_id: org.employee.user_id }),
      ).toBe(notificationsBefore);
    });

    it('never over-spends when two approvals race for the last days', async () => {
      const first = await submit('2026-03-01', '2026-03-03');
      const second = await submit('2026-04-01', '2026-04-03');

      const results = await Promise.allSettled([
        requests.review(
          first.request_id,
          { status: RequestStatus.APPROVED },
          org.hr.user_id,
        ),
        requests.review(
          second.request_id,
          { status: RequestStatus.APPROVED },
          org.manager.user_id,
        ),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(
        Number((await balanceOf(org.employee.user_id, typeId)).used_days),
      ).toBe(3);
    });

    it('lets only one of two simultaneous reviews of the same request through', async () => {
      const request = await submit('2026-03-01', '2026-03-02');

      const results = await Promise.allSettled([
        requests.review(
          request.request_id,
          { status: RequestStatus.APPROVED },
          org.hr.user_id,
        ),
        requests.review(
          request.request_id,
          { status: RequestStatus.APPROVED },
          org.manager.user_id,
        ),
      ]);

      const rejected = results.filter((r) => r.status === 'rejected');
      expect(rejected).toHaveLength(1);
      expect(String(rejected[0].reason)).toContain('already been processed');
      expect(
        Number((await balanceOf(org.employee.user_id, typeId)).used_days),
      ).toBe(2);
    });

    it('does not touch the balance for an unpaid leave', async () => {
      const unpaid = await factory.leaveType({
        name: 'Unpaid',
        payment: PaymentType.UNPAID,
        defaultDays: 0,
      });
      const request = await requests.create(org.employee.user_id, {
        request_type: RequestType.LEAVE,
        leave_type_id: unpaid.leave_type_id,
        start_date: '2026-05-01',
        end_date: '2026-05-10',
        reason: 'Personal',
      });
      await requests.review(
        request.request_id,
        { status: RequestStatus.APPROVED },
        org.hr.user_id,
      );
      expect(
        Number((await balanceOf(org.employee.user_id, typeId)).used_days),
      ).toBe(0);
    });
  });

  describe('loans and payroll', () => {
    it('creates the repayment schedule when a loan is approved, and none when rejected', async () => {
      const approved = await requests.create(org.employee.user_id, {
        request_type: RequestType.LOAN,
        loan_amount: 1000,
        repayment_period: 3,
        reason: 'Car',
      });
      const rejected = await requests.create(org.employee2.user_id, {
        request_type: RequestType.LOAN,
        loan_amount: 500,
        repayment_period: 2,
        reason: 'Phone',
      });

      await requests.review(
        approved.request_id,
        { status: RequestStatus.APPROVED },
        org.hr.user_id,
      );
      await requests.review(
        rejected.request_id,
        { status: RequestStatus.REJECTED },
        org.hr.user_id,
      );

      const rows = await ctx.dataSource
        .getRepository(LoanRepaymentEntity)
        .find({
          order: { installment_no: 'ASC' },
        });
      expect(
        rows.map((r) => [r.request_id, r.installment_no, Number(r.amount)]),
      ).toEqual([
        [approved.request_id, 1, 333.33],
        [approved.request_id, 2, 333.33],
        [approved.request_id, 3, 333.34],
      ]);
      expect(
        rows.every((r) => r.repayment_status === RepaymentStatus.PENDING),
      ).toBe(true);
    });

    it('deducts the next instalment in each payroll and links it to the payslip', async () => {
      await factory.approvedLoan({
        userId: org.employee.user_id,
        amount: 900,
        months: 3,
        reviewedBy: org.hr.user_id,
      });

      const january = await payroll.generateForEmployee(
        org.employee.user_id,
        '2099-01-01',
      );
      const february = await payroll.generateForEmployee(
        org.employee.user_id,
        '2099-02-01',
      );

      expect(Number(january.deductions)).toBe(300);
      expect(Number(january.net_salary)).toBe(2700);
      const rows = await ctx.dataSource
        .getRepository(LoanRepaymentEntity)
        .find({
          order: { installment_no: 'ASC' },
        });
      expect(rows.map((r) => [r.repayment_status, r.payroll_id])).toEqual([
        [RepaymentStatus.PAID, january.payroll_id],
        [RepaymentStatus.PAID, february.payroll_id],
        [RepaymentStatus.PENDING, null],
      ]);
      await waitFor(async () => {
        const types = (
          await ctx.dataSource
            .getRepository(NotificationEntity)
            .findBy({ user_id: org.employee.user_id })
        ).map((n) => n.type);
        expect(
          types.filter((t) => t === NotificationType.LOAN_INSTALMENT_PAID),
        ).toHaveLength(2);
        expect(
          types.filter((t) => t === NotificationType.PAYSLIP_GENERATED),
        ).toHaveLength(2);
      });
    });

    it('rolls the instalment back when the payslip cannot be saved', async () => {
      await factory.approvedLoan({
        userId: org.employee.user_id,
        amount: 600,
        months: 2,
        reviewedBy: org.hr.user_id,
      });

      const results = await Promise.allSettled([
        payroll.generateForEmployee(org.employee.user_id, '2099-03-01'),
        payroll.generateForEmployee(org.employee.user_id, '2099-03-01'),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(
        await ctx.dataSource
          .getRepository(PayrollEntity)
          .countBy({ user_id: org.employee.user_id }),
      ).toBe(1);
      const paid = await ctx.dataSource
        .getRepository(LoanRepaymentEntity)
        .countBy({ repayment_status: RepaymentStatus.PAID });
      expect(paid).toBe(1);
    });

    it('bulk payroll skips an employee who already has a payslip and pays the rest', async () => {
      await factory.payroll({
        userId: org.employee.user_id,
        month: '2099-04-01',
      });
      await ctx.dataSource.query(
        'UPDATE users SET status = false WHERE user_id = ?',
        [org.outsider.user_id],
      );

      const result = (await payroll.generate({
        salary_month: '2099-04-01',
      })) as PayrollEntity[];

      const paidIds = result.map((p) => p.user_id).sort((a, b) => a - b);
      const expected = [
        org.hr,
        org.manager,
        org.employee2,
        org.otherManager,
        org.sameDeptPeer,
      ]
        .map((u) => u.user_id)
        .sort((a, b) => a - b);
      expect(paidIds).toEqual(expected);
    });
  });
});
