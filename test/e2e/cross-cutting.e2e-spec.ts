import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { Api, data, message } from '../support/e2e';

interface Page<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

describe('Cross-cutting behaviour (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let factory: Factory;
  let org: Org;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    factory = new Factory(ctx.dataSource);
    org = await factory.org();
    await api.prepare(org.hr, org.manager, org.employee, org.employee2);
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  describe('validation', () => {
    it('rejects fields that are not part of a form', async () => {
      const res = await api
        .by(org.hr, 'post', '/departments')
        .send({ department_name: 'Legal', budget: 1000 })
        .expect(400);
      expect(message(res)).toBe('property budget should not exist');
    });

    it('rejects unknown query parameters', async () => {
      await api.by(org.hr, 'get', '/departments?pagee=2').expect(400);
    });

    it('rejects a non-numeric id in the path', async () => {
      const res = await api.by(org.hr, 'get', '/employees/abc').expect(400);
      expect(message(res)).toBe(
        'Validation failed (numeric string is expected)',
      );
    });

    it('rejects a wrong type in the body', async () => {
      await api
        .by(org.hr, 'post', '/leave-types')
        .send({ type_name: 'Study', payment_type: 'paid', default_days: '10' })
        .expect(400);
    });
  });

  describe('pagination', () => {
    it.each([
      '/departments',
      '/employees',
      '/requests',
      '/tasks',
      '/notifications',
      '/activity-logs',
      '/leave-types',
      '/payroll',
      '/recruitment',
      '/performance/plans',
      '/performance/categories',
      '/leave-balances',
      '/attendance',
    ])('%s caps the page size at 100 and validates page', async (path) => {
      await api.by(org.hr, 'get', `${path}?limit=100`).expect(200);
      await api.by(org.hr, 'get', `${path}?limit=101`).expect(400);
      await api.by(org.hr, 'get', `${path}?limit=0`).expect(400);
      await api.by(org.hr, 'get', `${path}?page=0`).expect(400);
      await api.by(org.hr, 'get', `${path}?page=abc`).expect(400);
    });

    it('reports totals and pages, and an empty page past the end', async () => {
      const first = data<Page<unknown>>(
        await api.by(org.hr, 'get', '/employees?limit=3').expect(200),
      );
      expect(first).toMatchObject({
        total: 7,
        page: 1,
        limit: 3,
        totalPages: 3,
      });
      expect(first.data).toHaveLength(3);
      const last = data<Page<unknown>>(
        await api.by(org.hr, 'get', '/employees?limit=3&page=3').expect(200),
      );
      expect(last.data).toHaveLength(1);
      const beyond = data<Page<unknown>>(
        await api.by(org.hr, 'get', '/employees?limit=3&page=9').expect(200),
      );
      expect(beyond).toMatchObject({ data: [], total: 7 });
    });

    it('caps the org chart list at 100 too', async () => {
      await api
        .by(org.employee, 'get', '/org-chart/list?limit=101')
        .expect(400);
    });
  });

  describe('not found', () => {
    it.each([
      '/employees/999999',
      '/departments/999999',
      '/tasks/999999',
      '/requests/999999',
      '/leave-types/999999',
      '/leave-balances/999999',
      '/payroll/999999',
      '/recruitment/999999',
      '/performance/plans/999999',
      '/performance/reviews/999999',
      '/performance/categories/999999',
      '/org-chart/999999',
    ])('GET %s answers 404 with the error shape', async (path) => {
      const res = await api.by(org.hr, 'get', path).expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, path });
      expect(typeof (res.body as { message: unknown }).message).toBe('string');
    });
  });

  describe('notifications', () => {
    let ids: number[];

    beforeAll(async () => {
      ids = [];
      for (const read of [false, false, true]) {
        ids.push(
          (await factory.notification({ userId: org.employee.user_id, read }))
            .notification_id,
        );
      }
      ids.push(
        (await factory.notification({ userId: org.employee2.user_id }))
          .notification_id,
      );
    });

    it('lists only the own notifications, and the unread ones on demand', async () => {
      const all = data<Page<{ user_id: number }>>(
        await api.by(org.employee, 'get', '/notifications').expect(200),
      );
      expect(all.total).toBe(3);
      expect(all.data.every((n) => n.user_id === org.employee.user_id)).toBe(
        true,
      );
      const unread = data<Page<unknown>>(
        await api
          .by(org.employee, 'get', '/notifications?unreadOnly=true')
          .expect(200),
      );
      expect(unread.total).toBe(2);
    });

    it('counts unread notifications', async () => {
      const res = await api
        .by(org.employee, 'get', '/notifications/count')
        .expect(200);
      expect(data(res)).toEqual({ unread: 2 });
    });

    it('marks one as read, but never someone else’s', async () => {
      const res = await api
        .by(org.employee, 'patch', `/notifications/${ids[0]}/read`)
        .expect(200);
      expect(data(res)).toMatchObject({ is_read: true });
      await api
        .by(org.employee, 'patch', `/notifications/${ids[3]}/read`)
        .expect(403);
      await api
        .by(org.employee, 'patch', '/notifications/999999/read')
        .expect(404);
    });

    it('marks all as read', async () => {
      const res = await api
        .by(org.employee, 'patch', '/notifications/read-all')
        .expect(200);
      expect(data(res)).toEqual({ updated: 1 });
      expect(
        data(await api.by(org.employee, 'get', '/notifications/count')),
      ).toEqual({
        unread: 0,
      });
    });

    it('deletes one, then all read ones, never someone else’s', async () => {
      await api
        .by(org.employee, 'delete', `/notifications/${ids[3]}`)
        .expect(403);
      await api
        .by(org.employee, 'delete', `/notifications/${ids[0]}`)
        .expect(200);
      const res = await api
        .by(org.employee, 'delete', '/notifications/read')
        .expect(200);
      expect(data(res)).toEqual({ deleted: 2 });
      const left = data<Page<unknown>>(
        await api.by(org.employee2, 'get', '/notifications'),
      );
      expect(left.total).toBe(1);
    });
  });

  describe('departments and leave types (HR)', () => {
    it('creates, renames and deletes an empty department', async () => {
      const created = data<{ department_id: number }>(
        await api
          .by(org.hr, 'post', '/departments')
          .send({ department_name: 'Legal' })
          .expect(201),
      );
      await api
        .by(org.hr, 'put', `/departments/${created.department_id}`)
        .send({ department_name: 'Legal & Compliance' })
        .expect(200);
      await api
        .by(org.hr, 'delete', `/departments/${created.department_id}`)
        .expect(200);
      await api
        .by(org.hr, 'get', `/departments/${created.department_id}`)
        .expect(404);
    });

    it('refuses to delete a department in use with 409', async () => {
      const res = await api
        .by(org.hr, 'delete', `/departments/${org.engineering.department_id}`)
        .expect(409);
      expect(message(res)).toContain('still has');
      await api
        .by(org.hr, 'get', `/departments/${org.engineering.department_id}`)
        .expect(200);
    });

    it('rejects an unknown department manager with 400', async () => {
      const res = await api
        .by(org.hr, 'post', '/departments')
        .send({ department_name: 'Ghost', manager_id: 999999 })
        .expect(400);
      expect(message(res)).toBe('User #999999 does not exist');
    });

    it('manages leave types and refuses duplicate names', async () => {
      const body = {
        type_name: 'Study',
        payment_type: 'half_paid',
        default_days: 10,
      };
      const created = data<{ leave_type_id: number }>(
        await api.by(org.hr, 'post', '/leave-types').send(body).expect(201),
      );
      await api.by(org.hr, 'post', '/leave-types').send(body).expect(409);
      await api
        .by(org.hr, 'put', `/leave-types/${created.leave_type_id}`)
        .send({ default_days: 12 })
        .expect(200);
      const list = data<Page<{ type_name: string }>>(
        await api.by(org.employee, 'get', '/leave-types').expect(200),
      );
      expect(list.data.map((t) => t.type_name)).toContain('Study');
      await api
        .by(org.hr, 'delete', `/leave-types/${created.leave_type_id}`)
        .expect(200);
    });
  });

  describe('org chart', () => {
    it('shows the chart, the own circle and a searchable list', async () => {
      const chart = data<{ userId: number }>(
        await api.by(org.employee, 'get', '/org-chart').expect(200),
      );
      expect(chart.userId).toBe(org.hr.user_id);
      const circle = data<{
        manager: { userId: number };
        peers: { userId: number }[];
      }>(await api.by(org.employee, 'get', '/org-chart/me').expect(200));
      expect(circle.manager.userId).toBe(org.manager.user_id);
      expect(circle.peers.map((p) => p.userId)).toEqual([
        org.employee2.user_id,
      ]);
      const list = data<Page<{ userId: number }>>(
        await api.by(org.employee, 'get', '/org-chart/list?q=Majd').expect(200),
      );
      expect(list.data.map((p) => p.userId)).toEqual([org.manager.user_id]);
    });

    it('lets HR move people and refuses a cycle', async () => {
      await api
        .by(org.hr, 'put', `/org-chart/${org.employee2.user_id}/manager`)
        .send({ managerId: org.otherManager.user_id })
        .expect(200);
      const res = await api
        .by(org.hr, 'put', `/org-chart/${org.manager.user_id}/manager`)
        .send({ managerId: org.employee.user_id })
        .expect(400);
      expect(message(res)).toBe(
        'This change would create a cycle in the hierarchy',
      );
      await api
        .by(org.hr, 'put', `/org-chart/${org.manager.user_id}/manager`)
        .send({ managerId: 0 })
        .expect(400);
    });
  });
});
