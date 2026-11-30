import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { In } from 'typeorm';
import { AttendanceService } from './attendance.service';
import { AttendanceStatus, Role } from '../../common/enums/enums';
import { repoStub, RepoStub } from '../../../test/support/unit';

/** Local wall-clock time, the way the service reads it. */
const at = (time: string) => {
  const [h, m, s] = time.split(':').map(Number);
  return new Date(2026, 10, 30, h, m, s ?? 0);
};

describe('AttendanceService', () => {
  let repo: RepoStub;
  let subtree: number[];
  let service: AttendanceService;

  beforeEach(() => {
    repo = repoStub();
    subtree = [];
    const orgChart = {
      getSubtreeIds: () => Promise.resolve(subtree),
      isInSubtree: (_root: number, id: number) =>
        Promise.resolve(subtree.includes(id)),
    };
    service = new AttendanceService(repo as never, orgChart as never);
  });

  afterEach(() => jest.useRealTimers());

  describe('checkIn', () => {
    it.each([
      ['07:55:00', AttendanceStatus.PRESENT],
      ['08:00:00', AttendanceStatus.PRESENT],
      ['08:15:00', AttendanceStatus.PRESENT],
      ['08:15:01', AttendanceStatus.LATE],
      ['10:30:00', AttendanceStatus.LATE],
    ])('checking in at %s is %s (15 minute grace)', async (time, status) => {
      jest.useFakeTimers({ now: at(time) });
      const record = await service.checkIn(7);
      expect(record).toMatchObject({
        user_id: 7,
        attendance_date: '2026-11-30',
        check_in_time: time,
        attendance_status: status,
      });
    });

    it('refuses a second check-in on the same day', async () => {
      repo.findOne.mockResolvedValue({ attendance_id: 1 });
      await expect(service.checkIn(7)).rejects.toThrow(
        'You have already checked in today',
      );
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('checkOut', () => {
    it('stores the check-out time and the hours worked', async () => {
      jest.useFakeTimers({ now: at('16:45:00') });
      repo.findOne.mockResolvedValue({
        user_id: 7,
        check_in_time: '08:15:00',
        check_out_time: null,
      });

      const record = await service.checkOut(7);

      expect(record).toMatchObject({
        check_out_time: '16:45:00',
        working_hours: 8.5,
      });
    });

    it('refuses a check-out without a check-in', async () => {
      await expect(service.checkOut(7)).rejects.toThrow(
        'You have not checked in today',
      );
    });

    it('refuses a second check-out', async () => {
      repo.findOne.mockResolvedValue({
        check_in_time: '08:00:00',
        check_out_time: '16:00:00',
      });
      await expect(service.checkOut(7)).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAll scope', () => {
    const where = () =>
      (repo.findAndCount.mock.calls[0][0] as { where: unknown }).where;

    it('HR sees everyone', async () => {
      await service.findAll(1, Role.HR_ADMIN, { page: 1, limit: 10 });
      expect(where()).toEqual({});
    });

    it('a manager sees the reporting subtree', async () => {
      subtree = [5, 7, 8];
      await service.findAll(5, Role.MANAGER, { page: 1, limit: 10 });
      expect(where()).toEqual({ user_id: In([5, 7, 8]) });
    });

    it('a manager without a subtree sees only own records', async () => {
      await service.findAll(5, Role.MANAGER, { page: 1, limit: 10 });
      expect(where()).toEqual({ user_id: 5 });
    });

    it('orders by date then user so pages are stable', async () => {
      await service.findAll(1, Role.HR_ADMIN, { page: 3, limit: 20 });
      expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
        order: { attendance_date: 'DESC', user_id: 'ASC' },
        skip: 40,
        take: 20,
      });
    });
  });

  describe('findByEmployee', () => {
    it('lets HR read anyone', async () => {
      await expect(
        service.findByEmployee(9, 1, Role.HR_ADMIN, { page: 1, limit: 10 }),
      ).resolves.toMatchObject({ total: 0 });
    });

    it('lets a manager read someone in the subtree', async () => {
      subtree = [9];
      await expect(
        service.findByEmployee(9, 5, Role.MANAGER, { page: 1, limit: 10 }),
      ).resolves.toBeDefined();
    });

    it('forbids a manager outside the subtree', async () => {
      await expect(
        service.findByEmployee(9, 5, Role.MANAGER, { page: 1, limit: 10 }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('forbids an employee reading a colleague', async () => {
      await expect(
        service.findByEmployee(9, 7, Role.EMPLOYEE, { page: 1, limit: 10 }),
      ).rejects.toThrow('You do not have access to this attendance record');
    });
  });

  describe('getAttendedDates', () => {
    it('returns the set of dates with a record in the month', async () => {
      repo.find.mockResolvedValue([
        { attendance_date: '2026-11-02' },
        { attendance_date: '2026-11-03' },
      ]);
      const dates = await service.getAttendedDates(7, '2026-11');
      expect([...dates]).toEqual(['2026-11-02', '2026-11-03']);
      const where = (
        repo.find.mock.calls[0][0] as {
          where: { attendance_date: { value: string[] } };
        }
      ).where;
      expect(where.attendance_date.value).toEqual(['2026-11-01', '2026-11-30']);
    });
  });
});
