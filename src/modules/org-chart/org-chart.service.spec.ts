import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrgChartService } from './org-chart.service';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';

interface Person {
  user_id: number;
  reports_to: number | null;
  first_name: string;
}

/**
 * The SQL itself (recursive CTEs) is exercised against MySQL in the
 * integration tests. Here a tiny SQL router answers each statement from an
 * in-memory tree, so the service logic around it can be checked.
 */
describe('OrgChartService', () => {
  let people: Person[];
  let events: { name: string; payload: Record<string, unknown> }[];
  let service: OrgChartService;

  const subtreeOf = (root: number): number[] => {
    const ids = [root];
    for (let i = 0; i < ids.length; i += 1) {
      for (const person of people) {
        if (person.reports_to === ids[i]) ids.push(person.user_id);
      }
    }
    return people.some((p) => p.user_id === root) ? ids : [];
  };

  const row = (p: Person, depth = 0) => ({
    ...p,
    last_name: 'T',
    role: 'employee',
    position: 'Dev',
    department_name: 'Eng',
    depth,
  });

  const query = (sql: string, params: unknown[] = []): Promise<unknown[]> => {
    const s = sql.replace(/\s+/g, ' ');
    if (s.includes('WHERE reports_to IS NULL ORDER BY user_id LIMIT 1')) {
      return Promise.resolve(
        people.filter((p) => p.reports_to === null).slice(0, 1),
      );
    }
    if (s.includes('SELECT user_id FROM subtree WHERE user_id = ?')) {
      const [root, , candidate] = params as number[];
      return Promise.resolve(
        subtreeOf(root).includes(candidate) ? [{ user_id: candidate }] : [],
      );
    }
    if (s.includes('SELECT user_id FROM subtree')) {
      return Promise.resolve(
        subtreeOf(params[0] as number).map((id) => ({ user_id: id })),
      );
    }
    if (s.includes('WITH RECURSIVE subtree')) {
      return Promise.resolve(
        subtreeOf(params[0] as number).map((id) =>
          row(people.find((p) => p.user_id === id)!),
        ),
      );
    }
    if (s.includes('WITH RECURSIVE chain')) {
      const chain: unknown[] = [];
      let current = people.find((p) => p.user_id === params[0]);
      let depth = 0;
      while (current?.reports_to) {
        depth += 1;
        current = people.find((p) => p.user_id === current!.reports_to);
        if (current) chain.push(row(current, depth));
      }
      return Promise.resolve(chain);
    }
    if (s.includes('GROUP BY p.reports_to') && s.includes('manager_id')) {
      const counts = new Map<number, number>();
      for (const p of people) {
        if (p.reports_to && (params as number[]).includes(p.reports_to)) {
          counts.set(p.reports_to, (counts.get(p.reports_to) ?? 0) + 1);
        }
      }
      return Promise.resolve(
        [...counts].map(([manager_id, total]) => ({
          manager_id,
          total: String(total),
        })),
      );
    }
    if (s.includes('FOR UPDATE')) {
      return Promise.resolve(people.filter((p) => p.user_id === params[0]));
    }
    if (
      s.startsWith('SELECT user_id FROM employee_profiles WHERE user_id = ?')
    ) {
      return Promise.resolve(people.filter((p) => p.user_id === params[0]));
    }
    if (s.includes('reports_to IS NULL AND user_id <> ?')) {
      return Promise.resolve(
        people.filter((p) => p.reports_to === null && p.user_id !== params[0]),
      );
    }
    if (s.startsWith('UPDATE employee_profiles SET reports_to')) {
      const person = people.find((p) => p.user_id === params[1])!;
      person.reports_to = params[0] as number | null;
      return Promise.resolve([]);
    }
    if (s.includes("CONCAT(first_name, ' ', last_name) AS full_name")) {
      return Promise.resolve(
        (params as number[]).map((id) => ({
          user_id: id,
          full_name: `Person ${id}`,
        })),
      );
    }
    if (s.includes('WHERE p.user_id = ?')) {
      return Promise.resolve(
        people.filter((p) => p.user_id === params[0]).map((p) => row(p)),
      );
    }
    if (s.includes('WHERE p.reports_to <=> ?')) {
      return Promise.resolve(
        people
          .filter((p) => p.reports_to === params[0] && p.user_id !== params[1])
          .map((p) => row(p)),
      );
    }
    if (s.includes('WHERE p.reports_to = ?')) {
      return Promise.resolve(
        people.filter((p) => p.reports_to === params[0]).map((p) => row(p)),
      );
    }
    if (s.startsWith('SELECT COUNT(*) AS total')) {
      return Promise.resolve([{ total: String(people.length) }]);
    }
    if (s.includes('LIMIT')) {
      return Promise.resolve(
        people.map((p) => ({
          ...row(p),
          manager_name: null,
          direct_reports: '0',
        })),
      );
    }
    throw new Error(`unexpected SQL: ${s.slice(0, 80)}`);
  };

  beforeEach(() => {
    people = [
      { user_id: 1, reports_to: null, first_name: 'Hala' },
      { user_id: 2, reports_to: 1, first_name: 'Majd' },
      { user_id: 3, reports_to: 2, first_name: 'Eyad' },
      { user_id: 4, reports_to: 2, first_name: 'Ehab' },
      { user_id: 5, reports_to: 1, first_name: 'Omar' },
    ];
    events = [];
    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    const dataSource = {
      query,
      transaction: (work: (m: { query: typeof query }) => Promise<unknown>) =>
        work({ query }),
    };
    service = new OrgChartService(dataSource as never, emitter);
  });

  describe('getChart', () => {
    it('starts from the root and nests direct reports', async () => {
      const tree = await service.getChart();
      expect(tree.userId).toBe(1);
      expect(tree.children.map((child) => child.userId)).toEqual([2, 5]);
      expect(tree.children[0].children.map((c) => c.userId)).toEqual([3, 4]);
      expect(tree.directReportsCount).toBe(2);
    });

    it('returns 404 for a branch of an unknown user', async () => {
      await expect(service.getChart(99)).rejects.toThrow(NotFoundException);
    });

    it('returns 404 when the chart has no root', async () => {
      people = [{ user_id: 2, reports_to: 9, first_name: 'X' }];
      await expect(service.getChart()).rejects.toThrow(
        'The organisation chart has no root',
      );
    });
  });

  describe('subtree checks', () => {
    it('lists the whole subtree including the root', async () => {
      await expect(service.getSubtreeIds(2)).resolves.toEqual([2, 3, 4]);
    });

    it('answers whether someone is below a manager', async () => {
      await expect(service.isInSubtree(2, 4)).resolves.toBe(true);
      await expect(service.isInSubtree(2, 5)).resolves.toBe(false);
      await expect(service.isInSubtree(3, 2)).resolves.toBe(false);
    });
  });

  describe('getCircle', () => {
    it('returns self, manager, peers, reports and the chain to the root', async () => {
      const circle = await service.getCircle(3);
      expect(circle.self.userId).toBe(3);
      expect(circle.manager?.userId).toBe(2);
      expect(circle.peers.map((p) => p.userId)).toEqual([4]);
      expect(circle.directReports).toEqual([]);
      expect(circle.chain.map((p) => [p.userId, p.depth])).toEqual([
        [2, 1],
        [1, 2],
      ]);
    });

    it('has no manager for the root', async () => {
      const circle = await service.getCircle(1);
      expect(circle.manager).toBeNull();
      expect(circle.directReports.map((p) => p.userId)).toEqual([2, 5]);
    });

    it('returns 404 for someone without a profile', async () => {
      await expect(service.getCircle(42)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getList', () => {
    it('clamps the page size to 1..100 and reports totals', async () => {
      const result = await service.getList({ page: 1, limit: 500 });
      expect(result).toMatchObject({
        page: 1,
        limit: 100,
        total: 5,
        totalPages: 1,
      });

      const fallback = await service.getList({});
      expect(fallback).toMatchObject({ page: 1, limit: 20 });
    });
  });

  describe('changeManager', () => {
    it('moves an employee and notifies everyone involved', async () => {
      const result = await service.changeManager(3, 5);

      expect(result).toEqual({ userId: 3, previousManagerId: 2, managerId: 5 });
      expect(people.find((p) => p.user_id === 3)!.reports_to).toBe(5);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.MANAGER_CHANGED,
          payload: {
            userId: 3,
            employeeName: 'Person 3',
            managerId: 5,
            managerName: 'Person 5',
            previousManagerId: 2,
          },
        },
      ]);
    });

    it('does not notify when nothing changed', async () => {
      await service.changeManager(3, 2);
      expect(events).toEqual([]);
    });

    it('refuses a change that would create a cycle', async () => {
      await expect(service.changeManager(2, 3)).rejects.toThrow(
        'This change would create a cycle in the hierarchy',
      );
      await expect(service.changeManager(2, 2)).rejects.toThrow(
        BadRequestException,
      );
      expect(people.find((p) => p.user_id === 2)!.reports_to).toBe(1);
    });

    it('refuses a manager without an employee profile', async () => {
      await expect(service.changeManager(3, 99)).rejects.toThrow(
        'The new manager has no employee profile',
      );
    });

    it('refuses a second root', async () => {
      await expect(service.changeManager(3, null)).rejects.toThrow(
        'The hierarchy already has a root',
      );
    });

    it('allows detaching the only root again', async () => {
      await expect(service.changeManager(1, null)).resolves.toMatchObject({
        managerId: null,
      });
    });

    it('returns 404 for someone without a profile', async () => {
      await expect(service.changeManager(42, 2)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
