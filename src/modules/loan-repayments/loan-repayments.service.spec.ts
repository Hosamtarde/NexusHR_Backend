import { NotFoundException } from '@nestjs/common';
import { LoanRepaymentsService } from './loan-repayments.service';
import { RepaymentStatus } from '../../common/enums/enums';
import { chainStub, repoStub, RepoStub } from '../../../test/support/unit';

describe('LoanRepaymentsService', () => {
  let repo: RepoStub;
  let txRepo: RepoStub;
  let manager: { getRepository: () => RepoStub };
  let service: LoanRepaymentsService;

  beforeEach(() => {
    repo = repoStub();
    txRepo = repoStub();
    manager = { getRepository: () => txRepo };
    service = new LoanRepaymentsService(repo as never);
  });

  afterEach(() => jest.useRealTimers());

  describe('generateSchedule', () => {
    it('splits the loan into monthly instalments that add up exactly', async () => {
      jest.useFakeTimers({ now: new Date('2026-05-15T10:00:00Z') });
      await service.generateSchedule(
        manager as never,
        {
          request_id: 12,
          loan_amount: '1000.00',
          repayment_period: 3,
        } as never,
      );

      const rows = txRepo.save.mock.calls[0][0] as {
        request_id: number;
        installment_no: number;
        due_date: string;
        amount: number;
        repayment_status: RepaymentStatus;
      }[];
      expect(rows).toEqual([
        {
          request_id: 12,
          installment_no: 1,
          due_date: '2026-06-30',
          amount: 333.33,
          repayment_status: RepaymentStatus.PENDING,
        },
        {
          request_id: 12,
          installment_no: 2,
          due_date: '2026-07-31',
          amount: 333.33,
          repayment_status: RepaymentStatus.PENDING,
        },
        {
          request_id: 12,
          installment_no: 3,
          due_date: '2026-08-31',
          amount: 333.34,
          repayment_status: RepaymentStatus.PENDING,
        },
      ]);
      const total = rows.reduce((sum, row) => sum + row.amount, 0);
      expect(Math.round(total * 100) / 100).toBe(1000);
    });
  });

  describe('consumeNextInstallment', () => {
    it('returns 0 when the employee has nothing pending', async () => {
      txRepo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: null }).builder,
      );
      await expect(
        service.consumeNextInstallment(manager as never, 7, null),
      ).resolves.toBe(0);
      expect(txRepo.save).not.toHaveBeenCalled();
    });

    it('marks the oldest pending instalment paid, locked, and returns its amount', async () => {
      const next = {
        request_id: 12,
        installment_no: 2,
        amount: '333.33',
        repayment_status: RepaymentStatus.PENDING,
        paid_at: null as Date | null,
        payroll_id: null as number | null,
      };
      const chain = chainStub({ getOne: next });
      txRepo.createQueryBuilder.mockReturnValue(chain.builder);

      await expect(
        service.consumeNextInstallment(manager as never, 7, 90),
      ).resolves.toBe(333.33);

      expect(next.repayment_status).toBe(RepaymentStatus.PAID);
      expect(next.paid_at).toBeInstanceOf(Date);
      expect(next.payroll_id).toBe(90);
      expect(chain.argsOf('setLock')).toEqual([['pessimistic_write']]);
      expect(chain.argsOf('orderBy')).toEqual([['repayment.due_date', 'ASC']]);
    });

    it('leaves payroll_id empty when the payroll does not exist yet', async () => {
      const next = { amount: 100, payroll_id: null };
      txRepo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: next }).builder,
      );
      await service.consumeNextInstallment(manager as never, 7, null);
      expect(next.payroll_id).toBeNull();
    });
  });

  describe('attachPayroll', () => {
    it('links the instalment that was just paid to the new payroll', async () => {
      const justPaid = { payroll_id: null as number | null };
      txRepo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: justPaid }).builder,
      );
      await service.attachPayroll(manager as never, 7, 55);
      expect(justPaid.payroll_id).toBe(55);
    });

    it('does nothing when there is no unlinked paid instalment', async () => {
      txRepo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: null }).builder,
      );
      await service.attachPayroll(manager as never, 7, 55);
      expect(txRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findByLoan', () => {
    it('returns 404 when the loan has no schedule', async () => {
      await expect(service.findByLoan(12)).rejects.toThrow(NotFoundException);
    });

    it('summarises paid and remaining amounts', async () => {
      repo.find.mockResolvedValue([
        {
          installment_no: 1,
          due_date: '2026-06-30',
          amount: '400.00',
          repayment_status: RepaymentStatus.PAID,
          paid_at: new Date(),
          payroll_id: 3,
        },
        {
          installment_no: 2,
          due_date: '2026-07-31',
          amount: '400.00',
          repayment_status: RepaymentStatus.PENDING,
          paid_at: null,
          payroll_id: null,
        },
        {
          installment_no: 3,
          due_date: '2026-08-31',
          amount: '400.00',
          repayment_status: RepaymentStatus.PENDING,
          paid_at: null,
          payroll_id: null,
        },
      ]);

      const result = await service.findByLoan(12);

      expect(result).toMatchObject({
        request_id: 12,
        loan_amount: 1200,
        installments_total: 3,
        installments_paid: 1,
        paid_amount: 400,
        remaining_amount: 800,
        is_settled: false,
        next_due_date: '2026-07-31',
      });
      expect(result.installments[0]).toMatchObject({
        amount: 400,
        payroll_id: 3,
      });
    });
  });
});
