import { ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PayrollService } from './payroll.service';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';
import { repoStub, RepoStub, stubFn } from '../../../test/support/unit';

describe('PayrollService', () => {
  let payrollRepo: RepoStub;
  let profilesRepo: RepoStub;
  let txPayroll: RepoStub;
  let txProfiles: RepoStub;
  let events: { name: string; payload: Record<string, unknown> }[];
  let loanAmount: number;
  let leaveDays: { unpaidDays: number; halfPaidDays: number };
  let attended: Set<string>;
  let onLeave: Set<string>;
  let attachedTo: number[];
  let service: PayrollService;

  beforeEach(() => {
    payrollRepo = repoStub();
    profilesRepo = repoStub();
    txPayroll = repoStub();
    txProfiles = repoStub();
    events = [];
    loanAmount = 0;
    leaveDays = { unpaidDays: 0, halfPaidDays: 0 };
    attended = new Set();
    onLeave = new Set();
    attachedTo = [];

    txProfiles.findOne.mockResolvedValue({
      user_id: 7,
      basic_salary: '3000.00',
      hire_date: '2020-01-01',
    });
    txPayroll.save.mockImplementation((value: object) =>
      Promise.resolve({ payroll_id: 80, ...value }),
    );

    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    const manager = {
      getRepository: (entity: { name: string }) =>
        entity.name === 'EmployeeProfileEntity' ? txProfiles : txPayroll,
    };
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
    };
    const loans = {
      consumeNextInstallment: () => Promise.resolve(loanAmount),
      attachPayroll: (_m: unknown, _userId: number, payrollId: number) => {
        attachedTo.push(payrollId);
        return Promise.resolve();
      },
    };
    const requests = {
      getLeaveDaysInMonth: () => Promise.resolve(leaveDays),
      getApprovedLeaveDates: () => Promise.resolve(onLeave),
    };
    const attendance = {
      getAttendedDates: () => Promise.resolve(attended),
    };

    service = new PayrollService(
      payrollRepo as never,
      profilesRepo as never,
      repoStub() as never,
      dataSource as never,
      loans as never,
      requests as never,
      attendance as never,
      emitter,
    );
  });

  // A past month, so absence counting covers the whole month.
  const MONTH = '2026-02-01';
  /** Every working day of February 2026 (Fri/Sat are the weekend). */
  const allWorkingDaysOfFebruary = () => {
    const days = new Set<string>();
    for (let d = 1; d <= 28; d += 1) {
      const date = new Date(Date.UTC(2026, 1, d));
      if (![5, 6].includes(date.getUTCDay())) {
        days.add(date.toISOString().slice(0, 10));
      }
    }
    return days;
  };

  describe('generateForEmployee', () => {
    beforeEach(() => {
      attended = allWorkingDaysOfFebruary();
    });

    it('pays the basic salary plus bonuses with full attendance and no loan', async () => {
      const payroll = await service.generateForEmployee(7, MONTH, 250);
      expect(payroll).toMatchObject({
        user_id: 7,
        basic_salary: 3000,
        bonuses: 250,
        deductions: 0,
        net_salary: 3250,
        salary_month: MONTH,
      });
    });

    it('deducts the loan instalment and links it to the payslip', async () => {
      loanAmount = 333.33;
      const payroll = await service.generateForEmployee(7, MONTH);
      expect(payroll).toMatchObject({
        deductions: 333.33,
        net_salary: 2666.67,
      });
      expect(attachedTo).toEqual([80]);
      expect(events.map((event) => event.name)).toEqual([
        NOTIFICATION_EVENTS.PAYSLIP_GENERATED,
        NOTIFICATION_EVENTS.LOAN_INSTALMENT_PAID,
      ]);
      expect(events[1].payload).toEqual({
        userId: 7,
        salaryMonth: MONTH,
        amount: 333.33,
      });
    });

    it('deducts a full day per unpaid leave day and half a day per half-paid day', async () => {
      leaveDays = { unpaidDays: 2, halfPaidDays: 3 };
      // daily rate = 3000 / 30 = 100; 2*100 + 3*50 = 350
      const payroll = await service.generateForEmployee(7, MONTH);
      expect(payroll).toMatchObject({ deductions: 350, net_salary: 2650 });
    });

    it('deducts a day for every working day without attendance or leave', async () => {
      attended = allWorkingDaysOfFebruary();
      attended.delete('2026-02-02');
      attended.delete('2026-02-03');
      attended.delete('2026-02-04');
      onLeave = new Set(['2026-02-04']); // covered by an approved leave
      const payroll = await service.generateForEmployee(7, MONTH);
      expect(payroll).toMatchObject({ deductions: 200, net_salary: 2800 });
    });

    it('combines every deduction source, rounded to cents', async () => {
      loanAmount = 100.005;
      leaveDays = { unpaidDays: 1, halfPaidDays: 1 };
      const payroll = await service.generateForEmployee(7, MONTH);
      // 100.005 + 100 + 50 = 250.005 -> 250.01
      expect(payroll.deductions).toBe(250.01);
      expect(payroll.net_salary).toBe(2749.99);
    });

    it('does not count absences before the hire date', async () => {
      txProfiles.findOne.mockResolvedValue({
        user_id: 7,
        basic_salary: 3000,
        hire_date: '2026-02-26',
      });
      attended = new Set(['2026-02-26']);
      const payroll = await service.generateForEmployee(7, MONTH);
      // only Feb 26 (Thu) and nothing else is in the window: no absence
      expect(payroll.deductions).toBe(0);
    });

    it('does not count absences for a future month', async () => {
      attended = new Set();
      const payroll = await service.generateForEmployee(7, '2099-01-01');
      expect(payroll.deductions).toBe(0);
    });

    it('returns 404 for an employee without a profile', async () => {
      txProfiles.findOne.mockResolvedValue(null);
      await expect(service.generateForEmployee(7, MONTH)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('refuses a second payslip for the same month with 409', async () => {
      txPayroll.findOne.mockResolvedValue({ payroll_id: 1 });
      await expect(service.generateForEmployee(7, MONTH)).rejects.toThrow(
        new ConflictException(
          `Payroll for this employee already generated for ${MONTH}`,
        ),
      );
      expect(events).toEqual([]);
    });

    it('stores any day of the month as the first day of that month', async () => {
      const payroll = await service.generateForEmployee(7, '2026-02-15');
      expect(payroll.salary_month).toBe('2026-02-01');
      expect(events[0].payload).toMatchObject({ salaryMonth: '2026-02-01' });
    });

    it('looks for an existing payslip over the whole calendar month', async () => {
      await service.generateForEmployee(7, '2026-02-15');
      const where = (
        txPayroll.findOne.mock.calls[0][0] as {
          where: { salary_month: { type: string; value: string[] } };
        }
      ).where;
      expect(where.salary_month.type).toBe('between');
      expect(where.salary_month.value).toEqual(['2026-02-01', '2026-02-28']);
    });

    it('turns a duplicate key from a simultaneous request into 409', async () => {
      txPayroll.save.mockRejectedValue(
        new QueryFailedError('INSERT', [], { code: 'ER_DUP_ENTRY' } as never),
      );
      await expect(service.generateForEmployee(7, MONTH)).rejects.toThrow(
        ConflictException,
      );
      expect(events).toEqual([]);
    });

    it('announces the payslip with the net salary', async () => {
      await service.generateForEmployee(7, MONTH);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.PAYSLIP_GENERATED,
          payload: {
            payrollId: 80,
            userId: 7,
            salaryMonth: MONTH,
            netSalary: 3000,
          },
        },
      ]);
    });
  });

  describe('generate', () => {
    it('generates for one employee when user_id is given', async () => {
      attended = allWorkingDaysOfFebruary();
      const result = await service.generate({
        salary_month: MONTH,
        user_id: 7,
        bonuses: 10,
      });
      expect(result).toMatchObject({ user_id: 7, net_salary: 3010 });
    });

    it('runs for every active employee and skips the ones that fail', async () => {
      attended = allWorkingDaysOfFebruary();
      profilesRepo.find.mockResolvedValue([
        { user_id: 7, user: { status: true } },
        { user_id: 8, user: { status: true } },
        { user_id: 9, user: { status: false } },
      ]);
      txPayroll.findOne.mockImplementation(
        ({ where }: { where: { user_id: number } }) =>
          Promise.resolve(where.user_id === 8 ? { payroll_id: 1 } : null),
      );

      const result = (await service.generate({ salary_month: MONTH })) as {
        user_id: number;
      }[];

      expect(result.map((row) => row.user_id)).toEqual([7]);
    });
  });

  describe('reads and edits', () => {
    it('returns 404 when the employee has no payslips at all', async () => {
      await expect(
        service.findByEmployee(7, { page: 1, limit: 10 }),
      ).rejects.toThrow('No payroll records found for user #7');
    });

    it('returns an empty page past the last one instead of 404', async () => {
      payrollRepo.findAndCount.mockResolvedValue([[], 3]);
      await expect(
        service.findByEmployee(7, { page: 5, limit: 10 }),
      ).resolves.toMatchObject({ data: [], total: 3 });
    });

    it('recomputes the net salary when HR edits bonuses or deductions', async () => {
      payrollRepo.findOne.mockResolvedValue({
        payroll_id: 3,
        basic_salary: '3000.00',
        bonuses: '0.00',
        deductions: '100.00',
      });
      const saved = await service.update(3, { bonuses: 500 });
      expect(saved).toMatchObject({ bonuses: 500, net_salary: 3400 });
    });

    it('returns 404 for an unknown payslip', async () => {
      await expect(service.findOne(3)).rejects.toThrow(NotFoundException);
      await expect(service.remove(3)).rejects.toThrow(NotFoundException);
    });

    it('deletes a payslip that paid no loan instalment', async () => {
      payrollRepo.findOne.mockResolvedValue({ payroll_id: 3, user_id: 7 });
      payrollRepo.manager.count = stubFn(() => Promise.resolve(0));
      await expect(service.remove(3)).resolves.toEqual({
        message: 'Payroll record #3 deleted successfully',
      });
    });

    it('refuses with 409 to delete a payslip that paid a loan instalment', async () => {
      payrollRepo.findOne.mockResolvedValue({ payroll_id: 3, user_id: 7 });
      payrollRepo.manager.count = stubFn(() => Promise.resolve(1));
      await expect(service.remove(3)).rejects.toThrow(
        new ConflictException(
          'Payroll record #3 paid a loan instalment and cannot be deleted',
        ),
      );
      expect(payrollRepo.remove).not.toHaveBeenCalled();
    });
  });
});
