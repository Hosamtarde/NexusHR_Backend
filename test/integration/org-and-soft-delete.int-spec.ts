import {
  createIntegrationContext,
  settle,
  TestContext,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser, TEST_PASSWORD } from '../support/factories';
import { OrgChartService } from '../../src/modules/org-chart/org-chart.service';
import { EmployeesService } from '../../src/modules/employees/employees.service';
import { AuthService } from '../../src/modules/auth/auth.service';
import { DashboardService } from '../../src/modules/reports/services/dashboard.service';
import { LeaveBalancesService } from '../../src/modules/leave-balances/leave-balances.service';
import { PlansService } from '../../src/modules/performance/plans/plans.service';
import { RecipientsService } from '../../src/modules/notifications/recipients.service';
import { RequestsService } from '../../src/modules/requests/requests.service';
import { UserEntity } from '../../src/modules/users/user.entity';
import { PerformanceReviewEntity } from '../../src/modules/performance/reviews/performance-review.entity';
import { LeaveBalanceEntity } from '../../src/modules/leave-balances/leave-balance.entity';
import { Role } from '../../src/common/enums/enums';

const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
const idsOf = (...users: SeededUser[]) => sorted(users.map((u) => u.user_id));

describe('Org chart and soft delete (integration)', () => {
  let ctx: TestContext;
  let factory: Factory;
  let org: Org;
  let orgChart: OrgChartService;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
    orgChart = ctx.moduleRef.get(OrgChartService);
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

  describe('org chart queries (recursive CTE)', () => {
    it('returns a manager subtree including the manager', async () => {
      expect(sorted(await orgChart.getSubtreeIds(org.manager.user_id))).toEqual(
        idsOf(org.manager, org.employee, org.employee2),
      );
      expect(
        sorted(await orgChart.getSubtreeIds(org.otherManager.user_id)),
      ).toEqual(idsOf(org.otherManager, org.outsider, org.sameDeptPeer));
    });

    it('decides scope by reporting line, not by department', async () => {
      expect(
        await orgChart.isInSubtree(org.manager.user_id, org.employee.user_id),
      ).toBe(true);
      expect(
        await orgChart.isInSubtree(
          org.manager.user_id,
          org.sameDeptPeer.user_id,
        ),
      ).toBe(false);
      expect(
        await orgChart.isInSubtree(org.hr.user_id, org.sameDeptPeer.user_id),
      ).toBe(true);
      expect(
        await orgChart.isInSubtree(org.employee.user_id, org.manager.user_id),
      ).toBe(false);
    });

    it('follows the chain up to the root', async () => {
      const chain = await orgChart.getAncestors(org.employee.user_id);
      expect(chain.map((p) => [p.userId, p.depth])).toEqual([
        [org.manager.user_id, 1],
        [org.hr.user_id, 2],
      ]);
    });

    it('stops at 10 levels below the root', async () => {
      let parent = org.employee;
      const chain: SeededUser[] = [];
      for (let level = 0; level < 11; level += 1) {
        parent = await factory.user({ reportsTo: parent.user_id });
        chain.push(parent);
      }
      // employee is at depth 2 under hr; the chain adds depths 3..13
      const ids = await orgChart.getSubtreeIds(org.hr.user_id);
      expect(ids).toContain(chain[7].user_id); // depth 10
      expect(ids).not.toContain(chain[8].user_id); // depth 11
    });

    it('builds the chart two levels deep from the root, with report counts', async () => {
      const tree = await orgChart.getChart();
      expect(tree.userId).toBe(org.hr.user_id);
      expect(tree.directReportsCount).toBe(2);
      const manager = tree.children.find(
        (c) => c.userId === org.manager.user_id,
      )!;
      expect(sorted(manager.children.map((c) => c.userId))).toEqual(
        idsOf(org.employee, org.employee2),
      );
      expect(manager.directReportsCount).toBe(2);
    });

    it('filters, counts and orders the list root first', async () => {
      const all = await orgChart.getList({ page: 1, limit: 3 });
      expect(all.total).toBe(7);
      expect(all.totalPages).toBe(3);
      expect(all.data[0].userId).toBe(org.hr.user_id);

      const byName = await orgChart.getList({ q: 'Eyad' });
      expect(byName.data.map((p) => p.userId)).toEqual([org.employee.user_id]);
      expect(byName.data[0]).toMatchObject({
        managerId: org.manager.user_id,
        managerName: org.manager.fullName,
        departmentName: 'Engineering',
      });

      const byDepartment = await orgChart.getList({
        departmentId: org.engineering.department_id,
      });
      expect(byDepartment.total).toBe(4);

      const byManager = await orgChart.getList({
        managerId: org.otherManager.user_id,
      });
      expect(sorted(byManager.data.map((p) => p.userId))).toEqual(
        idsOf(org.outsider, org.sameDeptPeer),
      );
    });

    it('moves an employee, and blocks cycles and a second root, in the database', async () => {
      await orgChart.changeManager(
        org.employee.user_id,
        org.otherManager.user_id,
      );
      expect(
        await orgChart.isInSubtree(
          org.otherManager.user_id,
          org.employee.user_id,
        ),
      ).toBe(true);

      await expect(
        orgChart.changeManager(org.manager.user_id, org.employee2.user_id),
      ).rejects.toThrow('cycle');
      await expect(
        orgChart.changeManager(org.manager.user_id, null),
      ).rejects.toThrow('already has a root');
    });
  });

  describe('soft delete (status = false)', () => {
    let employees: EmployeesService;

    beforeEach(async () => {
      employees = ctx.moduleRef.get(EmployeesService);
      await employees.remove(org.employee.user_id);
    });

    it('keeps the user and profile rows, only switching the status off', async () => {
      const user = await ctx.dataSource
        .getRepository(UserEntity)
        .findOneByOrFail({ user_id: org.employee.user_id });
      expect(user.status).toBe(false);
      await expect(
        employees.findOne(org.employee.user_id),
      ).resolves.toMatchObject({
        user_id: org.employee.user_id,
      });
    });

    it('blocks the login', async () => {
      await expect(
        ctx.moduleRef
          .get(AuthService)
          .login({ email: org.employee.email, password: TEST_PASSWORD }),
      ).rejects.toThrow('Account is inactive');
    });

    it('hides the employee card', async () => {
      await expect(employees.findCard(org.employee.user_id)).rejects.toThrow(
        'not found',
      );
    });

    it('drops the employee from the dashboard head count', async () => {
      const report = await ctx.moduleRef
        .get(DashboardService)
        .build({ departmentIds: null, userIds: null });
      const engineering = report.rows.find(
        (r) => r.department === 'Engineering',
      );
      expect(engineering?.employees).toBe(3); // manager, employee2, sameDeptPeer
    });

    it('skips the employee when yearly leave balances are calculated', async () => {
      await factory.leaveType({ name: 'Annual' });
      await ctx.moduleRef.get(LeaveBalancesService).calculateForYear(2026);
      expect(
        await ctx.dataSource
          .getRepository(LeaveBalanceEntity)
          .countBy({ user_id: org.employee.user_id }),
      ).toBe(0);
      expect(
        await ctx.dataSource
          .getRepository(LeaveBalanceEntity)
          .countBy({ user_id: org.employee2.user_id }),
      ).toBe(1);
    });

    it('leaves the employee out of a new performance plan', async () => {
      const { plan } = await factory.plan({
        createdBy: org.hr.user_id,
        departmentId: org.engineering.department_id,
        criteria: [{ weight: 100 }],
      });
      await ctx.moduleRef.get(PlansService).activate(plan.plan_id);
      const reviewed = (
        await ctx.dataSource
          .getRepository(PerformanceReviewEntity)
          .findBy({ plan_id: plan.plan_id })
      ).map((r) => r.reviewed_user_id);
      expect(sorted(reviewed)).toEqual(
        idsOf(org.manager, org.employee2, org.sameDeptPeer),
      );
    });

    it('stops sending notifications to a deactivated HR admin', async () => {
      const secondHr = await factory.user({ role: Role.HR_ADMIN });
      await employees.remove(secondHr.user_id);
      expect(
        await ctx.moduleRef.get(RecipientsService).getHrAdminIds(),
      ).toEqual([org.hr.user_id]);
    });

    it('keeps the request history visible to HR', async () => {
      await factory.simpleRequest({ userId: org.employee.user_id });
      const page = await ctx.moduleRef
        .get(RequestsService)
        .findAll(org.hr.user_id, Role.HR_ADMIN, { page: 1, limit: 10 });
      expect(page.data.map((r) => r.user_id)).toContain(org.employee.user_id);
    });

    it('hides deactivated employees from the org chart list', async () => {
      const list = await orgChart.getList({ managerId: org.manager.user_id });
      expect(list.data.map((p) => p.userId)).toEqual([org.employee2.user_id]);
      expect(list.total).toBe(1);
      const manager = (await orgChart.getList({ q: 'Majd' })).data[0];
      expect(manager.directReportsCount).toBe(1);
    });

    it('hides them from the tree and its report counts', async () => {
      const tree = await orgChart.getChart(org.manager.user_id);
      expect(tree.children.map((c) => c.userId)).toEqual([
        org.employee2.user_id,
      ]);
      expect(tree.directReportsCount).toBe(1);
    });

    it('hides them from the circle of a colleague', async () => {
      const circle = await orgChart.getCircle(org.employee2.user_id);
      expect(circle.peers).toEqual([]);
    });

    it('keeps them in the reporting line used for permissions', async () => {
      expect(await orgChart.getSubtreeIds(org.manager.user_id)).toContain(
        org.employee.user_id,
      );
    });
  });
});
