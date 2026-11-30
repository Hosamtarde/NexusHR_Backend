import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PlansService } from './plans.service';
import { PlanStatus, ReviewStatus } from '../../../common/enums/enums';
import { NOTIFICATION_EVENTS } from '../../../common/events/notification-events';
import { chainStub, repoStub, RepoStub } from '../../../../test/support/unit';

describe('PlansService', () => {
  let plans: RepoStub;
  let categories: RepoStub;
  let plan: Record<string, unknown>;
  let criteria: { weight: number | string }[];
  let inScope: { user_id: number }[];
  let reviewers: { manager_id: number }[];
  let written: { entity: string; value: unknown }[];
  let deleted: unknown[];
  let events: { name: string; payload: Record<string, unknown> }[];
  let service: PlansService;

  const dates = {
    period_start: '2026-10-01',
    period_end: '2026-12-31',
    submission_start: '2027-01-01',
    submission_end: '2027-01-10',
  };

  beforeEach(() => {
    plans = repoStub();
    categories = repoStub();
    plan = {
      plan_id: 3,
      plan_name: 'Q4',
      plan_status: PlanStatus.DRAFT,
      ...dates,
    };
    criteria = [{ weight: '60.00' }, { weight: '40.00' }];
    inScope = [{ user_id: 7 }, { user_id: 8 }];
    reviewers = [{ manager_id: 2 }];
    written = [];
    deleted = [];
    events = [];

    plans.findOne.mockImplementation(() => Promise.resolve({ ...plan }));
    categories.find.mockResolvedValue([
      { category_id: 1, is_active: true, category_name: 'Quality' },
    ]);

    const manager = {
      create: (entity: { name: string }, value: Record<string, unknown>) => ({
        __entity: entity.name,
        ...value,
      }),
      save: (first: unknown, second?: unknown) => {
        const value = second ?? first;
        const rows = Array.isArray(value) ? value : [value];
        for (const row of rows as Record<string, unknown>[]) {
          if (row.__entity === 'EvaluationPlanEntity') row.plan_id = 3;
          const entity =
            typeof row.__entity === 'string' ? row.__entity : 'plan';
          written.push({ entity, value: row });
        }
        return Promise.resolve(value);
      },
      delete: (_entity: unknown, where: unknown) => {
        deleted.push(where);
        return Promise.resolve();
      },
      findOne: () => Promise.resolve(plan ? { ...plan } : null),
      find: () => Promise.resolve(criteria),
      createQueryBuilder: () => chainStub({ getRawMany: inScope }).builder,
    };
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
      createQueryBuilder: () => chainStub({ getRawMany: reviewers }).builder,
    };
    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    service = new PlansService(
      plans as never,
      categories as never,
      dataSource as never,
      emitter,
    );
  });

  const createDto = (overrides: Record<string, unknown> = {}) => ({
    plan_name: 'Q4',
    ...dates,
    criteria: [
      { category_id: 1, criteria_text: 'Accuracy', weight: 60 },
      { category_id: 1, criteria_text: 'Speed', weight: 40, max_score: 10 },
    ],
    ...overrides,
  });

  describe('create', () => {
    it('stores a draft plan with criteria in order and default max score 5', async () => {
      await service.create(createDto(), 1);

      const savedPlan = written.find(
        (w) => w.entity === 'EvaluationPlanEntity',
      );
      expect(savedPlan?.value).toMatchObject({
        plan_status: PlanStatus.DRAFT,
        created_by: 1,
      });
      const rows = written
        .filter((w) => w.entity === 'PlanCriterionEntity')
        .map((w) => w.value);
      expect(rows).toMatchObject([
        { plan_id: 3, weight: 60, max_score: 5, display_order: 0 },
        { plan_id: 3, weight: 40, max_score: 10, display_order: 1 },
      ]);
    });

    it.each([
      [
        { period_end: '2026-09-30' },
        'period_end must not be before period_start',
      ],
      [
        { submission_end: '2026-12-31' },
        'submission_end must not be before submission_start',
      ],
      [
        { submission_start: '2026-09-01', submission_end: '2026-09-02' },
        'Submission cannot open before the period',
      ],
    ])('rejects inconsistent dates %j', async (overrides, message) => {
      await expect(
        service.create(createDto(overrides) as never, 1),
      ).rejects.toThrow(message);
      expect(written).toEqual([]);
    });

    it('rejects unknown categories', async () => {
      categories.find.mockResolvedValue([]);
      await expect(service.create(createDto() as never, 1)).rejects.toThrow(
        'Unknown criteria categories: 1',
      );
    });

    it('rejects inactive categories', async () => {
      categories.find.mockResolvedValue([
        { category_id: 1, is_active: false, category_name: 'Old' },
      ]);
      await expect(service.create(createDto() as never, 1)).rejects.toThrow(
        'These categories are no longer active: Old',
      );
    });
  });

  describe('activate', () => {
    it('creates one pending review per employee in scope and notifies the reviewers', async () => {
      await service.activate(3);

      const reviews = written
        .filter((w) => w.entity === 'PerformanceReviewEntity')
        .map((w) => w.value);
      expect(reviews).toMatchObject([
        {
          plan_id: 3,
          reviewed_user_id: 7,
          review_status: ReviewStatus.PENDING,
        },
        {
          plan_id: 3,
          reviewed_user_id: 8,
          review_status: ReviewStatus.PENDING,
        },
      ]);
      expect(
        written.some(
          (w) =>
            (w.value as { plan_status?: string }).plan_status ===
            PlanStatus.ACTIVE,
        ),
      ).toBe(true);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.PLAN_ACTIVATED,
          payload: {
            planId: 3,
            planName: 'Q4',
            reviewerIds: [2],
            reviewCount: 2,
          },
        },
      ]);
    });

    it('accepts weights that total 100 with decimals', async () => {
      criteria = [
        { weight: '33.33' },
        { weight: '33.33' },
        { weight: '33.34' },
      ];
      await expect(service.activate(3)).resolves.toBeDefined();
    });

    it('refuses weights that do not total 100', async () => {
      criteria = [{ weight: 60 }, { weight: 30 }];
      await expect(service.activate(3)).rejects.toThrow(
        'Criteria weights must total 100. Current total: 90.00.',
      );
      expect(written).toEqual([]);
    });

    it('refuses a plan without criteria', async () => {
      criteria = [];
      await expect(service.activate(3)).rejects.toThrow(
        'A plan needs at least one criterion',
      );
    });

    it('refuses a plan with nobody to review', async () => {
      inScope = [];
      await expect(service.activate(3)).rejects.toThrow(
        'No active employees fall within this plan',
      );
    });

    it('refuses a plan that is not a draft', async () => {
      plan.plan_status = PlanStatus.ACTIVE;
      await expect(service.activate(3)).rejects.toThrow(
        'Only a draft plan can be activated. This plan is already active.',
      );
    });

    it('returns 404 for an unknown plan', async () => {
      plan = null as unknown as Record<string, unknown>;
      await expect(service.activate(3)).rejects.toThrow(NotFoundException);
    });
  });

  describe('close', () => {
    it('closes an active plan', async () => {
      plan.plan_status = PlanStatus.ACTIVE;
      await service.close(3);
      expect(plans.save.mock.calls[0][0]).toMatchObject({
        plan_status: PlanStatus.CLOSED,
      });
    });

    it.each([PlanStatus.DRAFT, PlanStatus.CLOSED])(
      'refuses to close a %s plan',
      async (status) => {
        plan.plan_status = status;
        await expect(service.close(3)).rejects.toThrow(BadRequestException);
      },
    );
  });

  describe('update and remove', () => {
    it('replaces the criteria of a draft', async () => {
      await service.update(3, {
        criteria: [{ category_id: 1, criteria_text: 'Only', weight: 100 }],
      });
      expect(deleted).toEqual([{ plan_id: 3 }]);
      const rows = written
        .filter((w) => w.entity === 'PlanCriterionEntity')
        .map((w) => w.value);
      expect(rows).toMatchObject([{ plan_id: 3, weight: 100, max_score: 5 }]);
    });

    it('checks dates against the stored ones when only one is sent', async () => {
      await expect(
        service.update(3, { period_end: '2026-01-01' }),
      ).rejects.toThrow('period_end must not be before period_start');
    });

    it('refuses to edit or delete a plan once it is active', async () => {
      plan.plan_status = PlanStatus.ACTIVE;
      await expect(service.update(3, {})).rejects.toThrow(
        'Only a draft plan can be edited',
      );
      await expect(service.remove(3)).rejects.toThrow(
        'Only a draft plan can be deleted',
      );
    });

    it('deletes a draft', async () => {
      await expect(service.remove(3)).resolves.toEqual({
        message: 'Evaluation plan #3 has been deleted',
      });
    });
  });
});
