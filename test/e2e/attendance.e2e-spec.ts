import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import { AttendanceStatus } from '../../src/common/enums/enums';

/** Monday 7 December 2026, local time (TZ from .env.test). */
const at = (time: string) => {
  const [h, m, s] = time.split(':').map(Number);
  return new Date(2026, 11, 7, h, m, s ?? 0);
};
const DAY = '2026-12-07';

interface Row {
  user_id: number;
  attendance_date: string;
  check_in_time: string;
  check_out_time: string | null;
  attendance_status: string;
  working_hours: number | null;
}

describe('Attendance (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    // Only Date is faked; timers, sockets and the database run normally.
    jest.useFakeTimers({
      now: at('07:00:00'),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  });

  afterAll(async () => {
    jest.useRealTimers();
    await settle();
    await ctx.close();
  });

  /** Moves the clock, then signs the users in again (tokens last 15 minutes). */
  const clock = async (date: Date, ...users: SeededUser[]) => {
    jest.setSystemTime(date);
    api.forget();
    await api.prepare(...users);
  };

  const checkIn = async (user: SeededUser, time: string, status: number) => {
    await clock(at(time), user);
    return api.by(user, 'post', '/attendance/check-in').expect(status);
  };

  const checkOut = async (user: SeededUser, time: string, status: number) => {
    await clock(at(time), user);
    return api.by(user, 'post', '/attendance/check-out').expect(status);
  };

  it('checks in on time before the end of the 15 minute grace period', async () => {
    const res = await checkIn(org.employee, '08:10:00', 201);
    expect(data<Row>(res)).toMatchObject({
      user_id: org.employee.user_id,
      attendance_date: DAY,
      check_in_time: '08:10:00',
      attendance_status: AttendanceStatus.PRESENT,
    });
  });

  it('still counts 08:15:00 exactly as on time', async () => {
    const res = await checkIn(org.sameDeptPeer, '08:15:00', 201);
    expect(data<Row>(res).attendance_status).toBe(AttendanceStatus.PRESENT);
  });

  it('marks a check-in after the grace period as late', async () => {
    const res = await checkIn(org.employee2, '08:15:01', 201);
    expect(data<Row>(res).attendance_status).toBe(AttendanceStatus.LATE);
  });

  it('refuses a second check-in on the same day', async () => {
    const res = await checkIn(org.employee, '09:00:00', 400);
    expect(message(res)).toBe('You have already checked in today');
  });

  it('computes the working hours on check-out', async () => {
    const res = await checkOut(org.employee, '16:40:00', 201);
    expect(data<Row>(res)).toMatchObject({
      check_out_time: '16:40:00',
      working_hours: 8.5,
    });
  });

  it('refuses a second check-out', async () => {
    const res = await checkOut(org.employee, '17:00:00', 400);
    expect(message(res)).toBe('You have already checked out today');
  });

  it('refuses a check-out without a check-in', async () => {
    const res = await checkOut(org.outsider, '17:00:00', 400);
    expect(message(res)).toBe('You have not checked in today');
  });

  it('starts a new day the next morning', async () => {
    await clock(new Date(2026, 11, 8, 7, 55), org.employee);
    const res = await api
      .by(org.employee, 'post', '/attendance/check-in')
      .expect(201);
    expect(data<Row>(res).attendance_date).toBe('2026-12-08');
  });

  describe('reading attendance', () => {
    beforeAll(() => clock(at('18:00:00'), org.hr, org.manager, org.employee));

    const ids = (res: { body: unknown }) =>
      [
        ...new Set(
          data<{ data: Row[] }>(res as never).data.map((r) => r.user_id),
        ),
      ].sort((a, b) => a - b);

    it('shows a manager only the reporting subtree', async () => {
      const res = await api.by(org.manager, 'get', '/attendance').expect(200);
      expect(ids(res)).toEqual(
        [org.employee.user_id, org.employee2.user_id].sort((a, b) => a - b),
      );
    });

    it('shows HR everyone', async () => {
      const res = await api.by(org.hr, 'get', '/attendance').expect(200);
      expect(ids(res)).toContain(org.sameDeptPeer.user_id);
      expect(data<{ total: number }>(res).total).toBe(4);
    });

    it('lets a manager open a team member, not someone outside the team', async () => {
      await api
        .by(org.manager, 'get', `/attendance/employee/${org.employee.user_id}`)
        .expect(200);
      const res = await api
        .by(
          org.manager,
          'get',
          `/attendance/employee/${org.sameDeptPeer.user_id}`,
        )
        .expect(403);
      expect(message(res)).toBe(
        'You do not have access to this attendance record',
      );
    });

    it('does not let an employee read attendance lists, not even a colleague', async () => {
      await api.by(org.employee, 'get', '/attendance').expect(403);
      await api
        .by(
          org.employee,
          'get',
          `/attendance/employee/${org.employee2.user_id}`,
        )
        .expect(403);
    });

    it('lets an employee read their own attendance, nobody else', async () => {
      const res = await api
        .by(org.employee, 'get', `/attendance/employee/${org.employee.user_id}`)
        .expect(200);
      const rows = data<{ data: Row[] }>(res).data;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.user_id === org.employee.user_id)).toBe(true);
      const denied = await api
        .by(org.employee, 'get', `/attendance/employee/${org.manager.user_id}`)
        .expect(403);
      expect(message(denied)).toBe(
        'You do not have access to this attendance record',
      );
    });

    it('validates the page size', async () => {
      await api.by(org.hr, 'get', '/attendance?limit=101').expect(400);
      await api.by(org.hr, 'get', '/attendance?limit=100').expect(200);
    });
  });
});
