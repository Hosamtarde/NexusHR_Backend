import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeaveBalancesService } from '../../src/modules/leave-balances/leave-balances.service';
import { PayrollService } from '../../src/modules/payroll/payroll.service';
import { PlansService } from '../../src/modules/performance/plans/plans.service';
import { PaymentType } from '../../src/common/enums/enums';
import { repoStub } from '../support/unit';

type Row = Record<string, unknown>;

interface FindOptions {
  where?: Row;
  order?: Record<string, 'ASC' | 'DESC'>;
  skip?: number;
  take?: number;
}

/**
 * An in-memory table that answers find/findAndCount the way TypeORM does for
 * plain equality filters, ordering on columns, skip and take. The tests check
 * the rows that come back, not the options that were passed.
 */
function memoryRepo(rows: Row[]) {
  const query = ({ where = {}, order = {} }: FindOptions) => {
    const matched = rows.filter((row) =>
      Object.entries(where).every(([key, value]) => row[key] === value),
    );
    return [...matched].sort((a, b) => {
      for (const [key, direction] of Object.entries(order)) {
        const left = a[key] as number | string;
        const right = b[key] as number | string;
        if (left === right) continue;
        const sign = direction === 'DESC' ? -1 : 1;
        return left < right ? -sign : sign;
      }
      return 0;
    });
  };
  return {
    find: (options: FindOptions) => Promise.resolve(query(options)),
    findAndCount: (options: FindOptions) => {
      const all = query(options);
      const start = options.skip ?? 0;
      const end = options.take === undefined ? undefined : start + options.take;
      return Promise.resolve([all.slice(start, end), all.length]);
    },
  };
}

describe('Paginated lists', () => {
  describe('PayrollService.findAll', () => {
    const payslips = Array.from({ length: 23 }, (_, i) => ({
      payroll_id: i + 1,
      user_id: 100 + (i % 3),
    }));
    const service = new PayrollService(
      memoryRepo(payslips) as never,
      repoStub() as never,
      repoStub() as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      new EventEmitter2(),
    );

    it('returns the newest payslips first', async () => {
      const page = await service.findAll({ page: 1, limit: 5 });
      expect(page.data.map((p) => p.payroll_id)).toEqual([23, 22, 21, 20, 19]);
      expect(page).toMatchObject({
        total: 23,
        page: 1,
        limit: 5,
        totalPages: 5,
      });
    });

    it('returns the remainder on the last page', async () => {
      const page = await service.findAll({ page: 5, limit: 5 });
      expect(page.data.map((p) => p.payroll_id)).toEqual([3, 2, 1]);
    });

    it('returns an empty page past the end, with the real totals', async () => {
      const page = await service.findAll({ page: 9, limit: 5 });
      expect(page.data).toEqual([]);
      expect(page.total).toBe(23);
      expect(page.totalPages).toBe(5);
    });
  });

  describe('PlansService.findAll', () => {
    const plans = [
      { plan_id: 1, created_at: new Date('2026-01-10') },
      { plan_id: 2, created_at: new Date('2026-03-01') },
      { plan_id: 3, created_at: new Date('2026-02-15') },
    ];
    const service = new PlansService(
      memoryRepo(plans) as never,
      repoStub() as never,
      {} as never,
      new EventEmitter2(),
    );

    it('orders the plans by creation date, newest first', async () => {
      const page = await service.findAll({ page: 1, limit: 10 });
      expect(page.data.map((p) => p.plan_id)).toEqual([2, 3, 1]);
      expect(page.totalPages).toBe(1);
    });

    it('splits the plans into pages', async () => {
      const page = await service.findAll({ page: 2, limit: 2 });
      expect(page.data.map((p) => p.plan_id)).toEqual([1]);
      expect(page).toMatchObject({ total: 3, totalPages: 2 });
    });
  });

  describe('LeaveBalancesService lists', () => {
    const annual = { type_name: 'Annual', payment_type: PaymentType.PAID };
    const sick = { type_name: 'Sick', payment_type: PaymentType.HALF_PAID };
    // decimal columns come back from MySQL as strings
    const balances = [
      {
        balance_id: 1,
        user_id: 7,
        leave_type_id: 1,
        leaveType: annual,
        year: 2025,
        total_days: '14.00',
        carried_over: '0.00',
        used_days: '14.00',
        is_manual: false,
      },
      {
        balance_id: 2,
        user_id: 7,
        leave_type_id: 2,
        leaveType: sick,
        year: 2026,
        total_days: '10.00',
        carried_over: '0.00',
        used_days: '2.50',
        is_manual: false,
      },
      {
        balance_id: 3,
        user_id: 7,
        leave_type_id: 1,
        leaveType: annual,
        year: 2026,
        total_days: '21.00',
        carried_over: '4.00',
        used_days: '3.00',
        is_manual: true,
      },
      {
        balance_id: 4,
        user_id: 8,
        leave_type_id: 1,
        leaveType: annual,
        year: 2026,
        total_days: '14.00',
        carried_over: '0.00',
        used_days: '0.00',
        is_manual: false,
      },
    ];
    const service = new LeaveBalancesService(
      memoryRepo(balances) as never,
      repoStub() as never,
      repoStub() as never,
    );

    it('gives one user their balances of the year with the days as numbers', async () => {
      const mine = await service.findByUser(7, 2026);
      expect(mine).toEqual([
        expect.objectContaining({
          balance_id: 3,
          type_name: 'Annual',
          payment_type: PaymentType.PAID,
          total_days: 21,
          carried_over: 4,
          used_days: 3,
          available_days: 22,
          is_manual: true,
        }),
        expect.objectContaining({
          balance_id: 2,
          type_name: 'Sick',
          used_days: 2.5,
          available_days: 7.5,
        }),
      ]);
    });

    it('does not return the balances of another year or another user', async () => {
      const mine = await service.findByUser(7, 2026);
      expect(mine.map((b) => b.balance_id)).not.toContain(1);
      expect(mine.map((b) => b.balance_id)).not.toContain(4);
    });

    it('returns an empty list for a year without balances', async () => {
      await expect(service.findByUser(7, 2019)).resolves.toEqual([]);
    });

    it('lists every balance of a year for HR, by user and then leave type', async () => {
      const page = await service.findAll({ page: 1, limit: 10 }, 2026);
      expect(page.data.map((b) => b.balance_id)).toEqual([3, 2, 4]);
      expect(page.total).toBe(3);
    });

    it('lists every year, newest first, when no year is given', async () => {
      const page = await service.findAll({ page: 1, limit: 10 });
      expect(page.data.map((b) => b.year)).toEqual([2026, 2026, 2026, 2025]);
      expect(page.data[3]).toMatchObject({ balance_id: 1, available_days: 0 });
    });
  });
});
