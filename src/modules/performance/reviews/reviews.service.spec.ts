import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ReviewsService } from './reviews.service';
import { PlanStatus, ReviewStatus, Role } from '../../../common/enums/enums';
import { NOTIFICATION_EVENTS } from '../../../common/events/notification-events';
import { chainStub, repoStub, RepoStub } from '../../../../test/support/unit';

const HR = { user_id: 1, role: Role.HR_ADMIN };
const MANAGER = { user_id: 2, role: Role.MANAGER };
const OTHER_MANAGER = { user_id: 3, role: Role.MANAGER };

describe('ReviewsService', () => {
  let reviews: RepoStub;
  let review: Record<string, unknown> | null;
  let plan: Record<string, unknown> | null;
  let departmentManagerId: number | null;
  let managed: number[];
  let saved: Record<string, unknown>[];
  let scoreRows: Record<string, unknown>[];
  let events: { name: string; payload: Record<string, unknown> }[];
  let service: ReviewsService;

  const criteria = [
    {
      criteria_id: 11,
      criteria_text: 'Accuracy',
      max_score: 5,
      weight: '60.00',
    },
    { criteria_id: 12, criteria_text: 'Speed', max_score: 10, weight: '40.00' },
  ];

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 10, 30, 12, 0, 0) });
    reviews = repoStub();
    review = {
      review_id: 5,
      plan_id: 3,
      reviewed_user_id: 7,
      review_status: ReviewStatus.PENDING,
    };
    plan = {
      plan_id: 3,
      plan_name: 'Q4',
      plan_status: PlanStatus.ACTIVE,
      submission_start: '2026-11-01',
      submission_end: '2026-12-15',
    };
    departmentManagerId = 2;
    managed = [7, 8];
    saved = [];
    scoreRows = [];
    events = [];

    reviews.findOne.mockImplementation(() =>
      Promise.resolve(review ? { ...review } : null),
    );

    const manager = {
      findOne: (entity: { name: string }) => {
        if (entity.name === 'PerformanceReviewEntity') {
          return Promise.resolve(review);
        }
        if (entity.name === 'EvaluationPlanEntity') {
          return Promise.resolve(plan);
        }
        return Promise.resolve({
          user_id: 7,
          department:
            departmentManagerId === null
              ? null
              : { manager_id: departmentManagerId },
        });
      },
      find: () => Promise.resolve(criteria),
      delete: () => Promise.resolve(),
      create: (_entity: unknown, value: Record<string, unknown>) => value,
      save: (value: Record<string, unknown> | Record<string, unknown>[]) => {
        if (Array.isArray(value)) scoreRows.push(...value);
        else saved.push({ ...value });
        return Promise.resolve(value);
      },
    };
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
      createQueryBuilder: () =>
        chainStub({ getRawMany: managed.map((id) => ({ user_id: id })) })
          .builder,
      getRepository: () => ({
        findOne: () =>
          Promise.resolve({ first_name: 'Eyad', last_name: 'Test' }),
      }),
    };
    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    service = new ReviewsService(
      reviews as never,
      dataSource as never,
      emitter,
    );
  });

  afterEach(() => jest.useRealTimers());

  const scores = [
    { criteria_id: 11, score: 4 },
    { criteria_id: 12, score: 5, note: 'ok' },
  ];

  describe('submit', () => {
    it('computes the weighted percentage and stores the scores', async () => {
      await service.submit(5, { scores, reviewer_comment: 'Good' }, MANAGER);

      // 4/5*60 + 5/10*40 = 48 + 20 = 68
      expect(saved[0]).toMatchObject({
        review_status: ReviewStatus.SUBMITTED,
        reviewed_by: 2,
        total_score: 9,
        final_percentage: 68,
        reviewer_comment: 'Good',
      });
      expect(saved[0].submitted_at).toBeInstanceOf(Date);
      expect(scoreRows).toEqual([
        { review_id: 5, criteria_id: 11, score: 4, note: undefined },
        { review_id: 5, criteria_id: 12, score: 5, note: 'ok' },
      ]);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.REVIEW_SUBMITTED,
          payload: {
            reviewId: 5,
            planName: 'Q4',
            reviewedUserId: 7,
            percentage: 68,
          },
        },
      ]);
    });

    it('gives 100% for full marks on every criterion', async () => {
      await service.submit(
        5,
        {
          scores: [
            { criteria_id: 11, score: 5 },
            { criteria_id: 12, score: 10 },
          ],
        },
        HR,
      );
      expect(saved[0].final_percentage).toBe(100);
    });

    it('lets HR review anyone', async () => {
      departmentManagerId = null;
      await expect(service.submit(5, { scores }, HR)).resolves.toBeDefined();
    });

    it('forbids a manager of another department', async () => {
      await expect(
        service.submit(5, { scores }, OTHER_MANAGER),
      ).rejects.toThrow(
        'You can only review employees in the department you manage',
      );
    });

    it('forbids a department manager from reviewing themselves', async () => {
      review!.reviewed_user_id = 2;
      await expect(service.submit(5, { scores }, MANAGER)).rejects.toThrow(
        'A department manager is reviewed by HR, not by themselves',
      );
    });

    it('leaves employees of a department without a manager to HR', async () => {
      departmentManagerId = null;
      await expect(service.submit(5, { scores }, MANAGER)).rejects.toThrow(
        'This employee has no department manager, so only HR can review them',
      );
    });

    it('refuses a review that was already submitted', async () => {
      review!.review_status = ReviewStatus.SUBMITTED;
      await expect(service.submit(5, { scores }, MANAGER)).rejects.toThrow(
        'This review has already been submitted',
      );
    });

    it.each([
      [
        { plan_status: PlanStatus.CLOSED },
        'Reviews can only be submitted while the plan is active',
      ],
      [
        { submission_start: '2026-12-01' },
        'Submission for this plan opens on 2026-12-01',
      ],
      [
        { submission_end: '2026-11-29' },
        'Submission for this plan closed on 2026-11-29',
      ],
    ])('respects the submission window %j', async (overrides, message) => {
      Object.assign(plan!, overrides);
      await expect(service.submit(5, { scores }, MANAGER)).rejects.toThrow(
        message,
      );
      expect(saved).toEqual([]);
    });

    it.each([
      [
        [{ criteria_id: 11, score: 4 }],
        'Every criterion must be scored. Missing: Speed',
      ],
      [
        [...scores, { criteria_id: 99, score: 1 }],
        'Criterion #99 does not belong to this plan',
      ],
      [
        [
          { criteria_id: 11, score: 6 },
          { criteria_id: 12, score: 1 },
        ],
        'Score 6 is above the maximum of 5 for "Accuracy"',
      ],
      [
        [...scores, { criteria_id: 11, score: 1 }],
        'Criterion #11 was scored twice',
      ],
    ])('rejects invalid scores %#', async (items, message) => {
      await expect(
        service.submit(5, { scores: items }, MANAGER),
      ).rejects.toThrow(message);
    });

    it('returns 404 for an unknown review', async () => {
      review = null;
      await expect(service.submit(5, { scores }, HR)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('reopen', () => {
    beforeEach(() => {
      review = {
        ...review,
        review_status: ReviewStatus.SUBMITTED,
        reviewed_by: 2,
        total_score: 9,
        final_percentage: 68,
        submitted_at: new Date(),
      };
    });

    it('clears the result and tells the previous reviewer', async () => {
      await service.reopen(5, 1);

      expect(saved[0]).toMatchObject({
        review_status: ReviewStatus.PENDING,
        reviewed_by: null,
        total_score: null,
        final_percentage: null,
        submitted_at: null,
      });
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.REVIEW_REOPENED,
          payload: {
            reviewId: 5,
            planName: 'Q4',
            reviewerId: 2,
            employeeName: 'Eyad Test',
          },
        },
      ]);
    });

    it('refuses to reopen a pending review', async () => {
      review!.review_status = ReviewStatus.PENDING;
      await expect(service.reopen(5, 1)).rejects.toThrow(BadRequestException);
    });

    it('refuses to reopen once the submission window closed', async () => {
      plan!.submission_end = '2026-11-01';
      await expect(service.reopen(5, 1)).rejects.toThrow(
        'Submission for this plan closed on 2026-11-01',
      );
    });

    it('refuses to reopen in a closed plan', async () => {
      plan!.plan_status = PlanStatus.CLOSED;
      await expect(service.reopen(5, 1)).rejects.toThrow(
        'Reviews can only be submitted while the plan is active',
      );
    });
  });

  describe('reading', () => {
    it('lets the employee read their own submitted review only', async () => {
      const employee = { user_id: 7, role: Role.EMPLOYEE };
      await expect(service.findOne(5, employee)).rejects.toThrow(
        'This review has not been submitted yet',
      );
      review!.review_status = ReviewStatus.SUBMITTED;
      await expect(service.findOne(5, employee)).resolves.toBeDefined();
    });

    it('forbids a colleague and a manager who does not manage the employee', async () => {
      review!.review_status = ReviewStatus.SUBMITTED;
      await expect(
        service.findOne(5, { user_id: 8, role: Role.EMPLOYEE }),
      ).rejects.toThrow('This review is not yours to read');
      managed = [];
      await expect(service.findOne(5, OTHER_MANAGER)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('lets the department manager read it', async () => {
      await expect(service.findOne(5, MANAGER)).resolves.toBeDefined();
    });

    it('returns 404 for an unknown review', async () => {
      review = null;
      await expect(service.findOne(5, HR)).rejects.toThrow(NotFoundException);
    });

    it('lists pending reviews of active plans, limited to the managed employees', async () => {
      reviews.find.mockResolvedValue([
        { reviewed_user_id: 7, plan: { plan_status: PlanStatus.ACTIVE } },
        { reviewed_user_id: 9, plan: { plan_status: PlanStatus.ACTIVE } },
        { reviewed_user_id: 8, plan: { plan_status: PlanStatus.CLOSED } },
      ]);
      const forManager = await service.findPendingFor(MANAGER);
      expect(forManager.map((r) => r.reviewed_user_id)).toEqual([7]);
      const forHr = await service.findPendingFor(HR);
      expect(forHr.map((r) => r.reviewed_user_id)).toEqual([7, 9]);
    });

    it('forbids a manager from the history of someone they do not manage', async () => {
      await expect(service.findForEmployee(9, MANAGER)).rejects.toThrow(
        'You can only see the history of employees in the department you manage',
      );
      await expect(service.findForEmployee(7, MANAGER)).resolves.toEqual([]);
      await expect(service.findForEmployee(9, HR)).resolves.toEqual([]);
    });

    it('shows an employee only their submitted reviews', async () => {
      await service.findMine(7);
      expect(reviews.find.mock.calls[0][0]).toMatchObject({
        where: { reviewed_user_id: 7, review_status: ReviewStatus.SUBMITTED },
      });
    });
  });
});
