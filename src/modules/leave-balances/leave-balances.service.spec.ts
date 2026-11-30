import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LeaveBalancesService } from './leave-balances.service';
import { PaymentType } from '../../common/enums/enums';
import { repoStub, RepoStub } from '../../../test/support/unit';

interface Row {
  balance_id?: number;
  user_id: number;
  leave_type_id: number;
  year: number;
  total_days: number | string;
  carried_over: number | string;
  used_days: number | string;
  is_manual: boolean;
}

describe('LeaveBalancesService', () => {
  let balances: RepoStub;
  let profiles: RepoStub;
  let types: RepoStub;
  let service: LeaveBalancesService;
  let saved: Row[];

  beforeEach(() => {
    balances = repoStub();
    profiles = repoStub();
    types = repoStub();
    saved = [];
    balances.save.mockImplementation((rows: Row | Row[]) => {
      saved.push(...(Array.isArray(rows) ? rows : [rows]));
      return Promise.resolve(rows);
    });
    service = new LeaveBalancesService(
      balances as never,
      profiles as never,
      types as never,
    );
  });

  describe('presentation', () => {
    it('computes available days from decimal strings', async () => {
      balances.findOne.mockResolvedValue({
        balance_id: 4,
        user_id: 7,
        leave_type_id: 1,
        leaveType: { type_name: 'Annual', payment_type: PaymentType.PAID },
        year: 2026,
        total_days: '21.0',
        carried_over: '2.5',
        used_days: '4.0',
        is_manual: false,
      });

      await expect(service.findOnePresented(4)).resolves.toMatchObject({
        type_name: 'Annual',
        total_days: 21,
        carried_over: 2.5,
        used_days: 4,
        available_days: 19.5,
      });
    });

    it('returns 404 for an unknown balance', async () => {
      await expect(service.findOne(4)).rejects.toThrow(NotFoundException);
    });

    it('filters the HR list by year when one is given', async () => {
      await service.findAll({ page: 1, limit: 10 }, 2025);
      expect(balances.findAndCount.mock.calls[0][0]).toMatchObject({
        where: { year: 2025 },
      });
      await service.findAll({ page: 1, limit: 10 });
      expect(balances.findAndCount.mock.calls[1][0]).toMatchObject({
        where: {},
      });
    });
  });

  describe('manual update', () => {
    it('applies only the given fields and marks the row manual', async () => {
      balances.findOne.mockResolvedValue({
        balance_id: 4,
        user_id: 7,
        total_days: 21,
        carried_over: 0,
        used_days: 3,
        is_manual: false,
      });

      const result = await service.update(4, { used_days: 5 });

      expect(result).toMatchObject({
        total_days: 21,
        used_days: 5,
        available_days: 16,
        is_manual: true,
      });
    });
  });

  describe('getAvailableDays', () => {
    it('returns null when the year has no balance row', async () => {
      await expect(service.getAvailableDays(7, 1, 2026)).resolves.toBeNull();
    });

    it('includes the carried-over days', async () => {
      balances.findOne.mockResolvedValue({
        total_days: '14.0',
        carried_over: '10.0',
        used_days: '1.5',
      });
      await expect(service.getAvailableDays(7, 1, 2026)).resolves.toBe(22.5);
    });
  });

  describe('calculateForYear', () => {
    const annual = {
      leave_type_id: 1,
      type_name: 'Annual',
      default_days: 21,
      uses_service_tiers: true,
    };
    const sick = {
      leave_type_id: 2,
      type_name: 'Sick',
      default_days: 14,
      uses_service_tiers: false,
    };
    const profile = (userId: number, hireDate: string, status = true) => ({
      user_id: userId,
      hire_date: hireDate,
      user: { status },
    });

    beforeEach(() => {
      types.find.mockResolvedValue([annual, sick]);
    });

    it('creates a row per active employee and leave type, using the service tiers', async () => {
      profiles.find.mockResolvedValue([
        profile(1, '2026-07-01'), // hired this year: 14 * 6 / 12 = 7
        profile(2, '2023-01-01'), // 4 years of service: 21
        profile(3, '2019-01-01'), // 8 years: 26
      ]);

      const summary = await service.calculateForYear(2026);

      expect(summary).toEqual({
        year: 2026,
        created: 6,
        updated: 0,
        skippedManual: 0,
        skippedNotHired: 0,
      });
      const annualRows = saved.filter((row) => row.leave_type_id === 1);
      expect(annualRows.map((row) => [row.user_id, row.total_days])).toEqual([
        [1, 7],
        [2, 21],
        [3, 26],
      ]);
      const sickRows = saved.filter((row) => row.leave_type_id === 2);
      expect(sickRows.every((row) => row.total_days === 14)).toBe(true);
    });

    it('carries over unused tiered days up to the cap of 10, never for flat types', async () => {
      profiles.find.mockResolvedValue([
        profile(2, '2023-01-01'),
        profile(3, '2019-01-01'),
      ]);
      balances.find.mockResolvedValue([
        // 2025: user 2 left 15 unused -> capped at 10
        {
          user_id: 2,
          leave_type_id: 1,
          year: 2025,
          total_days: 21,
          carried_over: 0,
          used_days: 6,
        },
        // 2025: user 3 overspent (manual fix) -> nothing carried, not negative
        {
          user_id: 3,
          leave_type_id: 1,
          year: 2025,
          total_days: 21,
          carried_over: 0,
          used_days: 25,
        },
        // flat type with leftovers is not carried
        {
          user_id: 2,
          leave_type_id: 2,
          year: 2025,
          total_days: 14,
          carried_over: 0,
          used_days: 0,
        },
      ]);

      await service.calculateForYear(2026);

      const carried = (userId: number, typeId: number) =>
        saved.find(
          (row) => row.user_id === userId && row.leave_type_id === typeId,
        )?.carried_over;
      expect(carried(2, 1)).toBe(10);
      expect(carried(3, 1)).toBe(0);
      expect(carried(2, 2)).toBe(0);
    });

    it('recalculates existing rows in place but leaves manual rows alone', async () => {
      profiles.find.mockResolvedValue([profile(2, '2023-01-01')]);
      const existing = {
        user_id: 2,
        leave_type_id: 1,
        year: 2026,
        total_days: 5,
        carried_over: 0,
        used_days: 3,
        is_manual: false,
      };
      const manual = {
        user_id: 2,
        leave_type_id: 2,
        year: 2026,
        total_days: 99,
        carried_over: 0,
        used_days: 0,
        is_manual: true,
      };
      balances.find.mockResolvedValue([existing, manual]);

      const summary = await service.calculateForYear(2026);

      expect(summary).toMatchObject({
        created: 0,
        updated: 1,
        skippedManual: 1,
      });
      expect(existing).toMatchObject({ total_days: 21, used_days: 3 });
      expect(manual.total_days).toBe(99);
      expect(saved).not.toContain(manual);
    });

    it('skips inactive employees and those hired after the year', async () => {
      profiles.find.mockResolvedValue([
        profile(1, '2027-02-01'),
        profile(2, '2020-01-01', false),
      ]);

      const summary = await service.calculateForYear(2026);

      expect(summary).toMatchObject({ created: 0, skippedNotHired: 1 });
      expect(balances.save).not.toHaveBeenCalled();
    });
  });

  describe('consumeDays', () => {
    const managerWith = (row: Row | null) => ({
      getRepository: () => ({
        findOne: () => Promise.resolve(row),
        save: (value: Row) => {
          saved.push(value);
          return Promise.resolve(value);
        },
      }),
    });
    const row = (): Row => ({
      balance_id: 4,
      user_id: 7,
      leave_type_id: 1,
      year: 2026,
      total_days: '21.0',
      carried_over: '0.0',
      used_days: '15.0',
      is_manual: false,
    });

    it('adds the days to used_days and returns what remains', async () => {
      const balance = row();
      await expect(
        service.consumeDays(managerWith(balance) as never, 7, 1, 2026, 4),
      ).resolves.toBe(2);
      expect(balance.used_days).toBe(19);
    });

    it('allows using the balance down to zero', async () => {
      await expect(
        service.consumeDays(managerWith(row()) as never, 7, 1, 2026, 6),
      ).resolves.toBe(0);
    });

    it('refuses to go below zero', async () => {
      await expect(
        service.consumeDays(managerWith(row()) as never, 7, 1, 2026, 7),
      ).rejects.toThrow('Insufficient balance. Requested 7 days, available 6.');
      expect(saved).toEqual([]);
    });

    it('refuses when the year has no balance row', async () => {
      await expect(
        service.consumeDays(managerWith(null) as never, 7, 1, 2026, 1),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
