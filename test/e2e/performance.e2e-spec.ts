import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import {
  NotificationType,
  PlanStatus,
  ReviewStatus,
} from '../../src/common/enums/enums';

interface Plan {
  plan_id: number;
  plan_status: string;
  criteria: { criteria_id: number; weight: string; max_score: number }[];
}

interface Review {
  review_id: number;
  reviewed_user_id: number;
  review_status: string;
  final_percentage: string | null;
  total_score: string | null;
}

describe('Performance reviews (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let qualityId: number;
  let speedId: number;
  let plan: Plan;
  let reviews: Review[];

  const reviewOf = (user: SeededUser) =>
    reviews.find((r) => r.reviewed_user_id === user.user_id)!;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    await api.prepare(
      org.hr,
      org.manager,
      org.otherManager,
      org.employee,
      org.employee2,
    );
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const planBody = (weights: [number, number]) => ({
    plan_name: 'Engineering 2026',
    department_id: org.engineering.department_id,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    submission_start: '2026-01-01',
    submission_end: '2099-12-31',
    criteria: [
      {
        category_id: qualityId,
        criteria_text: 'Quality of work',
        weight: weights[0],
      },
      {
        category_id: speedId,
        criteria_text: 'Delivery speed',
        weight: weights[1],
        max_score: 10,
      },
    ],
  });

  const submit = (
    reviewer: SeededUser,
    review: Review,
    scores: [number, number],
  ) =>
    api
      .by(reviewer, 'put', `/performance/reviews/${review.review_id}/submit`)
      .send({
        reviewer_comment: 'Solid work',
        scores: plan.criteria.map((c, i) => ({
          criteria_id: c.criteria_id,
          score: scores[i],
        })),
      });

  describe('categories', () => {
    it('HR creates categories; names are unique', async () => {
      const create = (name: string) =>
        api
          .by(org.hr, 'post', '/performance/categories')
          .send({ category_name: name });
      qualityId = data<{ category_id: number }>(
        await create('Quality').expect(201),
      ).category_id;
      speedId = data<{ category_id: number }>(
        await create('Speed').expect(201),
      ).category_id;
      await create('Quality').expect(409);
    });

    it('anyone signed in can list the active categories', async () => {
      const res = await api
        .by(org.employee, 'get', '/performance/categories')
        .expect(200);
      expect(data<{ total: number }>(res).total).toBe(2);
    });
  });

  describe('plans', () => {
    it('refuses to activate a plan whose weights do not total 100', async () => {
      const draft = data<Plan>(
        await api
          .by(org.hr, 'post', '/performance/plans')
          .send(planBody([50, 30]))
          .expect(201),
      );
      const res = await api
        .by(org.hr, 'patch', `/performance/plans/${draft.plan_id}/activate`)
        .expect(400);
      expect(message(res)).toBe(
        'Criteria weights must total 100. Current total: 80.00.',
      );
      await api
        .by(org.hr, 'delete', `/performance/plans/${draft.plan_id}`)
        .expect(200);
    });

    it('refuses inconsistent dates', async () => {
      await api
        .by(org.hr, 'post', '/performance/plans')
        .send({ ...planBody([60, 40]), period_end: '2025-12-31' })
        .expect(400);
    });

    it('creates a draft with ordered criteria', async () => {
      const res = await api
        .by(org.hr, 'post', '/performance/plans')
        .send(planBody([60, 40]))
        .expect(201);
      plan = data<Plan>(res);
      expect(plan.plan_status).toBe(PlanStatus.DRAFT);
      expect(plan.criteria.map((c) => [Number(c.weight), c.max_score])).toEqual(
        [
          [60, 5],
          [40, 10],
        ],
      );
    });

    it('activating creates one pending review per active employee of the department', async () => {
      const res = await api
        .by(org.hr, 'patch', `/performance/plans/${plan.plan_id}/activate`)
        .expect(200);
      expect(data<Plan>(res).plan_status).toBe(PlanStatus.ACTIVE);

      const pending = await api
        .by(org.hr, 'get', '/performance/reviews/pending')
        .expect(200);
      reviews = data<Review[]>(pending);
      expect(
        reviews.map((r) => r.reviewed_user_id).sort((a, b) => a - b),
      ).toEqual(
        [org.manager, org.employee, org.employee2, org.sameDeptPeer]
          .map((u) => u.user_id)
          .sort((a, b) => a - b),
      );
    });

    it('tells the department manager that reviews are waiting', async () => {
      await settle();
      const res = await api
        .by(org.manager, 'get', '/notifications')
        .expect(200);
      expect(
        data<{ data: { type: string }[] }>(res).data.map((n) => n.type),
      ).toContain(NotificationType.REVIEW_PENDING);
    });

    it('can no longer be edited or deleted once active', async () => {
      await api
        .by(org.hr, 'put', `/performance/plans/${plan.plan_id}`)
        .send({ plan_name: 'Renamed' })
        .expect(400);
      await api
        .by(org.hr, 'delete', `/performance/plans/${plan.plan_id}`)
        .expect(400);
    });
  });

  describe('reviews', () => {
    it('the department manager sees the team reviews waiting, not their own', async () => {
      const res = await api
        .by(org.manager, 'get', '/performance/reviews/pending')
        .expect(200);
      const ids = data<Review[]>(res).map((r) => r.reviewed_user_id);
      expect(ids).toContain(org.employee.user_id);
      expect(ids).not.toContain(org.manager.user_id);
    });

    it('rejects a score above the maximum and a missing criterion', async () => {
      const over = await submit(
        org.manager,
        reviewOf(org.employee),
        [6, 5],
      ).expect(400);
      expect(message(over)).toBe(
        'Score 6 is above the maximum of 5 for "Quality of work"',
      );
      const missing = await api
        .by(
          org.manager,
          'put',
          `/performance/reviews/${reviewOf(org.employee).review_id}/submit`,
        )
        .send({
          scores: [{ criteria_id: plan.criteria[0].criteria_id, score: 3 }],
        })
        .expect(400);
      expect(message(missing)).toBe(
        'Every criterion must be scored. Missing: Delivery speed',
      );
    });

    it('the manager submits: 4/5 on 60% and 5/10 on 40% give 68%', async () => {
      const res = await submit(
        org.manager,
        reviewOf(org.employee),
        [4, 5],
      ).expect(200);
      expect(data<Review>(res)).toMatchObject({
        review_status: ReviewStatus.SUBMITTED,
        total_score: '9.00',
        final_percentage: '68.00',
      });
    });

    it('cannot be submitted twice', async () => {
      const res = await submit(
        org.manager,
        reviewOf(org.employee),
        [5, 10],
      ).expect(400);
      expect(message(res)).toContain('already been submitted');
    });

    it('the employee reads their own result, but not a colleague pending review', async () => {
      const mine = await api
        .by(org.employee, 'get', '/performance/reviews/me')
        .expect(200);
      expect(
        data<Review[]>(mine).map((r) => Number(r.final_percentage)),
      ).toEqual([68]);
      await api
        .by(
          org.employee,
          'get',
          `/performance/reviews/${reviewOf(org.employee2).review_id}`,
        )
        .expect(403);
      await settle();
      const notes = await api
        .by(org.employee, 'get', '/notifications')
        .expect(200);
      expect(
        data<{ data: { type: string }[] }>(notes).data.map((n) => n.type),
      ).toContain(NotificationType.REVIEW_SUBMITTED);
    });

    it('a manager cannot review themselves or another department', async () => {
      await submit(org.manager, reviewOf(org.manager), [3, 3]).expect(403);
      await submit(org.otherManager, reviewOf(org.employee2), [3, 3]).expect(
        403,
      );
      await submit(org.hr, reviewOf(org.manager), [5, 8]).expect(200);
    });

    it('HR reopens a review; the result is cleared and the reviewer told', async () => {
      const res = await api
        .by(
          org.hr,
          'patch',
          `/performance/reviews/${reviewOf(org.employee).review_id}/reopen`,
        )
        .expect(200);
      expect(data<Review>(res)).toMatchObject({
        review_status: ReviewStatus.PENDING,
        final_percentage: null,
        total_score: null,
      });
      await settle();
      const notes = await api
        .by(org.manager, 'get', '/notifications')
        .expect(200);
      expect(
        data<{ data: { type: string }[] }>(notes).data.map((n) => n.type),
      ).toContain(NotificationType.REVIEW_REOPENED);
    });

    it('the reopened review can be submitted again', async () => {
      const res = await submit(
        org.manager,
        reviewOf(org.employee),
        [5, 10],
      ).expect(200);
      expect(Number(data<Review>(res).final_percentage)).toBe(100);
    });

    it('a pending review cannot be reopened', async () => {
      await api
        .by(
          org.hr,
          'patch',
          `/performance/reviews/${reviewOf(org.employee2).review_id}/reopen`,
        )
        .expect(400);
    });
  });

  describe('closing', () => {
    it('closes the plan; nothing can be submitted or reopened afterwards', async () => {
      await api
        .by(org.hr, 'patch', `/performance/plans/${plan.plan_id}/close`)
        .expect(200);
      const res = await submit(
        org.manager,
        reviewOf(org.employee2),
        [3, 3],
      ).expect(400);
      expect(message(res)).toBe(
        'Reviews can only be submitted while the plan is active. This plan is closed.',
      );
      await api
        .by(
          org.hr,
          'patch',
          `/performance/reviews/${reviewOf(org.employee).review_id}/reopen`,
        )
        .expect(400);
      await api
        .by(org.hr, 'patch', `/performance/plans/${plan.plan_id}/close`)
        .expect(400);
    });

    it('deactivated categories cannot be used in new plans', async () => {
      await api
        .by(org.hr, 'delete', `/performance/categories/${speedId}`)
        .expect(200);
      const res = await api
        .by(org.hr, 'post', '/performance/plans')
        .send(planBody([60, 40]))
        .expect(400);
      expect(message(res)).toBe('These categories are no longer active: Speed');
    });
  });
});
