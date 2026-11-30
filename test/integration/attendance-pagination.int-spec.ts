import { HttpException } from '@nestjs/common';
import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { AttendanceService } from '../../src/modules/attendance/attendance.service';
import { RequestsService } from '../../src/modules/requests/requests.service';
import { EmployeesService } from '../../src/modules/employees/employees.service';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { AttendanceEntity } from '../../src/modules/attendance/attendance.entity';
import { getToday } from '../../src/common/utils/date.util';
import { NotificationType, Role } from '../../src/common/enums/enums';

describe('Attendance and pagination (integration)', () => {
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

  describe('attendance', () => {
    let attendance: AttendanceService;

    beforeEach(() => {
      attendance = ctx.moduleRef.get(AttendanceService);
    });

    it('stores today with the check-in time, then the hours on check-out', async () => {
      await attendance.checkIn(org.employee.user_id);
      const out = await attendance.checkOut(org.employee.user_id);

      const row = await ctx.dataSource
        .getRepository(AttendanceEntity)
        .findOneByOrFail({ user_id: org.employee.user_id });
      expect(row.attendance_date).toBe(getToday());
      expect(row.check_in_time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
      expect(row.check_out_time).toBe(out.check_out_time);
      expect(typeof row.working_hours).toBe('number');
    });

    it('refuses a second check-in and a second check-out on the same day', async () => {
      await attendance.checkIn(org.employee.user_id);
      await expect(attendance.checkIn(org.employee.user_id)).rejects.toThrow(
        'already checked in',
      );
      await attendance.checkOut(org.employee.user_id);
      await expect(attendance.checkOut(org.employee.user_id)).rejects.toThrow(
        'already checked out',
      );
      expect(
        await ctx.dataSource.getRepository(AttendanceEntity).countBy({
          user_id: org.employee.user_id,
        }),
      ).toBe(1);
    });

    it('keeps one row even when two check-ins arrive together', async () => {
      await Promise.allSettled([
        attendance.checkIn(org.employee.user_id),
        attendance.checkIn(org.employee.user_id),
      ]);
      expect(
        await ctx.dataSource.getRepository(AttendanceEntity).countBy({
          user_id: org.employee.user_id,
        }),
      ).toBe(1);
    });

    // TODO: known bug. Two simultaneous check-ins both pass the "already
    // checked in" lookup; the unique key stops the second insert, but the
    // error reaches the client as a 500 instead of the 400 message.
    it.failing(
      'answers a simultaneous second check-in with 400, not a database error',
      async () => {
        const results = await Promise.allSettled([
          attendance.checkIn(org.employee.user_id),
          attendance.checkIn(org.employee.user_id),
        ]);
        const rejected = results.find((r) => r.status === 'rejected');
        expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
          HttpException,
        );
      },
    );

    it('reads only the dates inside the salary month', async () => {
      for (const date of [
        '2026-10-31',
        '2026-11-01',
        '2026-11-15',
        '2026-11-30',
        '2026-12-01',
      ]) {
        await factory.attendance({ userId: org.employee.user_id, date });
      }
      const dates = await attendance.getAttendedDates(
        org.employee.user_id,
        '2026-11',
      );
      expect([...dates].sort()).toEqual([
        '2026-11-01',
        '2026-11-15',
        '2026-11-30',
      ]);
    });

    it('limits a manager to the reporting subtree with exact totals', async () => {
      for (const user of [
        org.employee,
        org.employee2,
        org.outsider,
        org.sameDeptPeer,
      ]) {
        await factory.attendance({ userId: user.user_id, date: '2026-11-02' });
        await factory.attendance({ userId: user.user_id, date: '2026-11-03' });
      }
      const page = await attendance.findAll(org.manager.user_id, Role.MANAGER, {
        page: 1,
        limit: 3,
      });
      expect(page.total).toBe(4);
      expect(page.totalPages).toBe(2);
      expect(page.data.map((r) => [r.attendance_date, r.user_id])).toEqual([
        ['2026-11-03', org.employee.user_id],
        ['2026-11-03', org.employee2.user_id],
        ['2026-11-02', org.employee.user_id],
      ]);
    });
  });

  describe('pagination', () => {
    const pageThrough = async <T>(
      fetch: (
        page: number,
      ) => Promise<{ data: T[]; total: number; totalPages: number }>,
    ) => {
      const first = await fetch(1);
      const all = [...first.data];
      for (let page = 2; page <= first.totalPages; page += 1) {
        all.push(...(await fetch(page)).data);
      }
      return { all, total: first.total, totalPages: first.totalPages };
    };

    it('walks every request exactly once, newest first, even with equal timestamps', async () => {
      for (let i = 0; i < 23; i += 1) {
        await factory.simpleRequest({ userId: org.employee.user_id });
      }
      const service = ctx.moduleRef.get(RequestsService);
      const { all, total, totalPages } = await pageThrough((page) =>
        service.findAll(org.hr.user_id, Role.HR_ADMIN, { page, limit: 10 }),
      );

      const ids = all.map((r) => r.request_id);
      expect(total).toBe(23);
      expect(totalPages).toBe(3);
      expect(new Set(ids).size).toBe(23);
      expect(ids).toEqual([...ids].sort((a, b) => b - a));
    });

    it('returns an empty page past the end with the real total', async () => {
      await factory.simpleRequest({ userId: org.employee.user_id });
      const page = await ctx.moduleRef
        .get(RequestsService)
        .findAll(org.employee.user_id, Role.EMPLOYEE, { page: 4, limit: 10 });
      expect(page).toMatchObject({
        data: [],
        total: 1,
        totalPages: 1,
        page: 4,
      });
    });

    it('pages employees by id', async () => {
      const service = ctx.moduleRef.get(EmployeesService);
      const { all, total } = await pageThrough((page) =>
        service.findAll({ page, limit: 3 }),
      );
      const ids = all.map((p) => p.user_id);
      expect(total).toBe(7);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
      expect(all[0].user.email).toEqual(expect.any(String));
      expect(all[0].user.password).toBeUndefined();
    });

    // TODO: known bug. NotificationsService.findMine orders by created_at
    // only. Rows written by one createMany share the same timestamp, so the
    // page boundaries are not stable: some rows repeat, others never show.
    it.failing(
      'walks every notification once when many share the same timestamp',
      async () => {
        const notifications = ctx.moduleRef.get(NotificationsService);
        await notifications.createMany(
          Array.from({ length: 25 }, (_, i) => ({
            user_id: org.employee.user_id,
            type: NotificationType.TASK_ASSIGNED,
            title: `n${i}`,
            message: 'm',
          })),
        );
        const { all, total } = await pageThrough((page) =>
          notifications.findMine(org.employee.user_id, { page, limit: 10 }),
        );
        expect(total).toBe(25);
        expect(new Set(all.map((n) => n.notification_id)).size).toBe(25);
      },
    );
  });
});
