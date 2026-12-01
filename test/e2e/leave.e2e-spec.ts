import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import {
  NotificationType,
  PaymentType,
  RequestStatus,
} from '../../src/common/enums/enums';

interface Balance {
  leave_type_id: number;
  total_days: number;
  used_days: number;
  available_days: number;
}

describe('Leave flow (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let annualId: number;
  let unpaidId: number;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    const factory = new Factory(ctx.dataSource);
    org = await factory.org();
    annualId = (
      await factory.leaveType({ name: 'Annual', payment: PaymentType.PAID })
    ).leave_type_id;
    unpaidId = (
      await factory.leaveType({
        name: 'Unpaid',
        payment: PaymentType.UNPAID,
        defaultDays: 0,
      })
    ).leave_type_id;
    for (const user of [org.employee, org.sameDeptPeer]) {
      await factory.leaveBalance({
        userId: user.user_id,
        leaveTypeId: annualId,
        year: 2026,
        total: 5,
      });
    }
    await api.prepare(
      org.hr,
      org.manager,
      org.otherManager,
      org.employee,
      org.employee2,
      org.sameDeptPeer,
    );
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const submitLeave = (
    user: SeededUser,
    start: string,
    end: string,
    leaveTypeId = annualId,
  ) =>
    api.by(user, 'post', '/requests').send({
      request_type: 'leave',
      leave_type_id: leaveTypeId,
      start_date: start,
      end_date: end,
      reason: 'Family',
    });

  const submitPermission = (user: SeededUser) =>
    api
      .by(user, 'post', '/requests')
      .send({ request_type: 'permission', reason: 'Bank' });

  const review = (reviewer: SeededUser, id: number, status: string) =>
    api.by(reviewer, 'put', `/requests/${id}/review`).send({ status });

  const idOf = (res: { body: unknown }) =>
    data<{ request_id: number }>(res as never).request_id;

  const annualBalance = async () => {
    const res = await api
      .by(org.employee, 'get', '/leave-balances/me?year=2026')
      .expect(200);
    return data<Balance[]>(res).find((b) => b.leave_type_id === annualId)!;
  };

  const notificationTypes = async (user: SeededUser) => {
    await settle();
    const res = await api
      .by(user, 'get', '/notifications?limit=50')
      .expect(200);
    return data<{ data: { type: string }[] }>(res).data.map((n) => n.type);
  };

  describe('approve path', () => {
    let requestId: number;

    it('the employee submits a leave within the balance', async () => {
      const res = await submitLeave(
        org.employee,
        '2026-03-01',
        '2026-03-03',
      ).expect(201);
      expect(data(res)).toMatchObject({
        request_status: RequestStatus.PENDING,
        user_id: org.employee.user_id,
      });
      requestId = idOf(res);
    });

    it('the manager is notified', async () => {
      expect(await notificationTypes(org.manager)).toContain(
        NotificationType.REQUEST_SUBMITTED,
      );
      const count = await api
        .by(org.manager, 'get', '/notifications/count')
        .expect(200);
      expect(data<{ unread: number }>(count).unread).toBeGreaterThanOrEqual(1);
    });

    it('the manager sees it in the team list', async () => {
      const res = await api.by(org.manager, 'get', '/requests').expect(200);
      const ids = data<{ data: { request_id: number }[] }>(res).data.map(
        (r) => r.request_id,
      );
      expect(ids).toContain(requestId);
    });

    it('the manager in scope approves and the 3 days are deducted', async () => {
      const res = await review(org.manager, requestId, 'approved').expect(200);
      expect(data(res)).toMatchObject({
        request_status: RequestStatus.APPROVED,
        reviewed_by: org.manager.user_id,
      });
      expect(await annualBalance()).toMatchObject({
        total_days: 5,
        used_days: 3,
        available_days: 2,
      });
    });

    it('the employee gets the decision and a low-balance warning', async () => {
      const types = await notificationTypes(org.employee);
      expect(types).toEqual(
        expect.arrayContaining([
          NotificationType.REQUEST_REVIEWED,
          NotificationType.LEAVE_BALANCE_LOW,
        ]),
      );
      expect(
        ctx.mails.some(
          (m) =>
            m.template === 'request-reviewed' && m.to === org.employee.email,
        ),
      ).toBe(true);
    });

    it('cannot be reviewed a second time', async () => {
      const res = await review(org.manager, requestId, 'rejected').expect(400);
      expect(message(res)).toBe('This request has already been processed');
    });

    it('cannot be deleted once processed', async () => {
      await api
        .by(org.employee, 'delete', `/requests/${requestId}`)
        .expect(400);
    });
  });

  it('a rejected leave leaves the balance untouched', async () => {
    const before = await annualBalance();
    const created = await submitLeave(
      org.employee,
      '2026-04-01',
      '2026-04-01',
    ).expect(201);
    await review(org.manager, idOf(created), 'rejected').expect(200);
    expect(await annualBalance()).toEqual(before);
  });

  it('refuses a leave longer than what is left', async () => {
    const res = await submitLeave(
      org.employee,
      '2026-05-01',
      '2026-05-03',
    ).expect(400);
    expect(message(res)).toBe(
      'Insufficient balance. Requested 3 days, available 2.',
    );
  });

  it('refuses an end date before the start date', async () => {
    await submitLeave(org.employee, '2026-05-03', '2026-05-01').expect(400);
  });

  it('accepts and approves unpaid leave without touching the balance', async () => {
    const before = await annualBalance();
    const created = await submitLeave(
      org.employee,
      '2026-06-01',
      '2026-06-10',
      unpaidId,
    ).expect(201);
    await review(org.hr, idOf(created), 'approved').expect(200);
    expect(await annualBalance()).toEqual(before);
  });

  it('forbids a manager from reviewing their own request', async () => {
    const own = await submitPermission(org.manager).expect(201);
    const res = await review(org.manager, idOf(own), 'approved').expect(403);
    expect(message(res)).toBe('You cannot review your own request');
    await review(org.hr, idOf(own), 'approved').expect(200);
  });

  it('forbids a department head from reviewing someone outside the reporting line', async () => {
    // sameDeptPeer works in Engineering but reports to otherManager
    const created = await submitLeave(
      org.sameDeptPeer,
      '2026-03-10',
      '2026-03-10',
    ).expect(201);
    const res = await review(org.manager, idOf(created), 'approved').expect(
      403,
    );
    expect(message(res)).toBe('This employee does not report to you');
    await review(org.otherManager, idOf(created), 'approved').expect(200);
  });

  it('forbids an employee from reading or deleting a colleague request', async () => {
    const created = await submitPermission(org.employee2).expect(201);
    await api.by(org.employee, 'get', `/requests/${idOf(created)}`).expect(403);
    await api
      .by(org.employee, 'delete', `/requests/${idOf(created)}`)
      .expect(403);
    await api
      .by(org.employee2, 'delete', `/requests/${idOf(created)}`)
      .expect(200);
  });

  it('returns 404 for a request that does not exist', async () => {
    await review(org.hr, 999999, 'approved').expect(404);
  });

  it('rejects a review that sets the status to pending', async () => {
    const created = await submitPermission(org.employee2).expect(201);
    const res = await review(org.manager, idOf(created), 'pending').expect(400);
    expect(message(res)).toBe(
      'status must be one of the following values: approved, rejected',
    );
    const stored = await api
      .by(org.employee2, 'get', `/requests/${idOf(created)}`)
      .expect(200);
    expect(data(stored)).toMatchObject({
      request_status: 'pending',
      reviewed_by: null,
    });
  });

  it('answers an invalid year with 400 on every endpoint that reads it', async () => {
    for (const year of ['abc', '1999', '2026.5']) {
      const res = await api
        .by(org.employee, 'get', `/leave-balances/me?year=${year}`)
        .expect(400);
      expect(message(res)).toBe(
        'year must be a whole number between 2000 and 2100',
      );
    }
    await api
      .by(org.hr, 'post', '/leave-balances/calculate?year=abc')
      .expect(400);
    await api.by(org.hr, 'get', '/leave-balances?year=abc').expect(400);
    await api
      .by(org.employee, 'get', '/leave-balances/me?year=2026')
      .expect(200);
  });
});
