import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { In } from 'typeorm';
import { RequestsService } from './requests.service';
import {
  PaymentType,
  RequestStatus,
  RequestType,
  Role,
} from '../../common/enums/enums';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';
import { repoStub, RepoStub } from '../../../test/support/unit';

const PAID = {
  leave_type_id: 1,
  type_name: 'Annual',
  payment_type: PaymentType.PAID,
};
const UNPAID = {
  leave_type_id: 2,
  type_name: 'Unpaid',
  payment_type: PaymentType.UNPAID,
};
const HALF = {
  leave_type_id: 3,
  type_name: 'Half',
  payment_type: PaymentType.HALF_PAID,
};
const TYPES = new Map([
  [1, PAID],
  [2, UNPAID],
  [3, HALF],
]);

describe('RequestsService', () => {
  let repo: RepoStub;
  let txRepo: RepoStub;
  let events: { name: string; payload: Record<string, unknown> }[];
  let available: number | null;
  let consumed: {
    userId: number;
    typeId: number;
    year: number;
    days: number;
  }[];
  let remainingAfter: number;
  let schedules: number[];
  let subtree: number[];
  let reviewerRole: Role;
  let service: RequestsService;

  beforeEach(() => {
    repo = repoStub();
    txRepo = repoStub();
    events = [];
    available = 10;
    consumed = [];
    remainingAfter = 7;
    schedules = [];
    subtree = [];
    reviewerRole = Role.MANAGER;

    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );

    const leaveTypes = {
      findOne: (id: number) => {
        const type = TYPES.get(id);
        if (!type) throw new NotFoundException(`Leave type #${id} not found`);
        return Promise.resolve(type);
      },
    };
    const leaveBalances = {
      getAvailableDays: () => Promise.resolve(available),
      consumeDays: (
        _manager: unknown,
        userId: number,
        typeId: number,
        year: number,
        days: number,
      ) => {
        consumed.push({ userId, typeId, year, days });
        return Promise.resolve(remainingAfter);
      },
    };
    const manager = {
      getRepository: () => txRepo,
      query: () => Promise.resolve([{ role: reviewerRole }]),
    };
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
    };
    const loans = {
      generateSchedule: (_m: unknown, request: { request_id: number }) => {
        schedules.push(request.request_id);
        return Promise.resolve();
      },
    };
    const orgChart = {
      getSubtreeIds: () => Promise.resolve(subtree),
      isInSubtree: (_root: number, id: number) =>
        Promise.resolve(subtree.includes(id)),
    };

    repo.save.mockImplementation((value: object) =>
      Promise.resolve({ request_id: 50, ...value }),
    );
    txRepo.save.mockImplementation((value: unknown) => Promise.resolve(value));

    service = new RequestsService(
      repo as never,
      leaveTypes as never,
      leaveBalances as never,
      dataSource as never,
      loans as never,
      emitter,
      orgChart as never,
    );
  });

  const leave = (overrides: Record<string, unknown> = {}) => ({
    request_type: RequestType.LEAVE,
    leave_type_id: 1,
    start_date: '2026-03-01',
    end_date: '2026-03-05',
    reason: 'Family trip',
    ...overrides,
  });

  describe('create', () => {
    it('saves a leave within the balance as pending and notifies', async () => {
      const saved = await service.create(7, leave());

      expect(saved).toMatchObject({
        user_id: 7,
        request_status: RequestStatus.PENDING,
      });
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.REQUEST_SUBMITTED,
          payload: {
            requestId: 50,
            employeeId: 7,
            requestType: RequestType.LEAVE,
          },
        },
      ]);
    });

    it('rejects a leave longer than the available balance', async () => {
      available = 4;
      await expect(service.create(7, leave() as never)).rejects.toThrow(
        'Insufficient balance. Requested 5 days, available 4.',
      );
      expect(repo.save).not.toHaveBeenCalled();
      expect(events).toEqual([]);
    });

    it('accepts a leave that uses exactly the remaining balance', async () => {
      available = 5;
      await expect(service.create(7, leave() as never)).resolves.toBeDefined();
    });

    it('rejects an end date before the start date', async () => {
      await expect(
        service.create(7, leave({ end_date: '2026-02-27' }) as never),
      ).rejects.toThrow('end_date must not be before start_date');
    });

    it('asks the employee to contact HR when no balance row exists', async () => {
      available = null;
      await expect(service.create(7, leave() as never)).rejects.toThrow(
        'No leave balance has been calculated for "Annual" in 2026. Please contact HR.',
      );
    });

    it('does not check the balance for unpaid leave', async () => {
      available = 0;
      await expect(
        service.create(7, leave({ leave_type_id: 2 }) as never),
      ).resolves.toMatchObject({ request_status: RequestStatus.PENDING });
    });

    it('still checks the balance for half-paid leave', async () => {
      available = 1;
      await expect(
        service.create(7, leave({ leave_type_id: 3 }) as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an unknown leave type', async () => {
      await expect(
        service.create(7, leave({ leave_type_id: 99 }) as never),
      ).rejects.toThrow(NotFoundException);
    });

    it('does not run leave checks for loans', async () => {
      available = null;
      const saved = await service.create(7, {
        request_type: RequestType.LOAN,
        loan_amount: 1200,
        repayment_period: 6,
        reason: 'Car repair',
      });
      expect(saved).toMatchObject({ request_type: RequestType.LOAN });
    });
  });

  describe('findAll scope', () => {
    const whereOf = () =>
      (
        repo.findAndCount.mock.calls[0] as [
          { where: unknown; skip: number; take: number },
        ]
      )[0];

    it('HR sees every request', async () => {
      await service.findAll(1, Role.HR_ADMIN, { page: 2, limit: 10 });
      expect(whereOf()).toMatchObject({ where: {}, skip: 10, take: 10 });
    });

    it('a manager sees the whole reporting subtree', async () => {
      subtree = [5, 6, 7];
      await service.findAll(5, Role.MANAGER, { page: 1, limit: 10 });
      expect(whereOf().where).toEqual({ user_id: In([5, 6, 7]) });
    });

    it('a manager without a profile falls back to own requests', async () => {
      subtree = [];
      await service.findAll(5, Role.MANAGER, { page: 1, limit: 10 });
      expect(whereOf().where).toEqual({ user_id: 5 });
    });

    it('an employee sees only own requests', async () => {
      await service.findAll(7, Role.EMPLOYEE, { page: 1, limit: 10 });
      expect(whereOf().where).toEqual({ user_id: 7 });
    });

    it('returns totals and page count', async () => {
      repo.findAndCount.mockResolvedValue([[{ request_id: 1 }], 21]);
      await expect(
        service.findAll(7, Role.EMPLOYEE, { page: 1, limit: 10 }),
      ).resolves.toMatchObject({ total: 21, totalPages: 3 });
    });
  });

  describe('findOne', () => {
    beforeEach(() => {
      repo.findOne.mockResolvedValue({ request_id: 9, user_id: 7 });
    });

    it('returns 404 for an unknown request', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOne(9, 7, Role.EMPLOYEE)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lets the owner read it', async () => {
      await expect(service.findOne(9, 7, Role.EMPLOYEE)).resolves.toMatchObject(
        {
          request_id: 9,
        },
      );
    });

    it('forbids another employee', async () => {
      await expect(service.findOne(9, 8, Role.EMPLOYEE)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('lets a manager read requests in scope only', async () => {
      subtree = [7];
      await expect(service.findOne(9, 5, Role.MANAGER)).resolves.toBeDefined();
      subtree = [];
      await expect(service.findOne(9, 5, Role.MANAGER)).rejects.toThrow(
        'You do not have access to this request',
      );
    });
  });

  describe('review', () => {
    const pending = (overrides: Record<string, unknown> = {}) => ({
      request_id: 9,
      user_id: 7,
      request_type: RequestType.LEAVE,
      leave_type_id: 1,
      start_date: '2026-03-01',
      end_date: '2026-03-03',
      request_status: RequestStatus.PENDING,
      ...overrides,
    });

    it('returns 404 for an unknown request', async () => {
      txRepo.findOne.mockResolvedValue(null);
      await expect(
        service.review(9, { status: RequestStatus.APPROVED }, 1),
      ).rejects.toThrow(NotFoundException);
    });

    it('refuses a request that was already processed', async () => {
      txRepo.findOne.mockResolvedValue(
        pending({ request_status: RequestStatus.APPROVED }),
      );
      await expect(
        service.review(9, { status: RequestStatus.REJECTED }, 1),
      ).rejects.toThrow('This request has already been processed');
    });

    it('forbids a manager from reviewing their own request', async () => {
      txRepo.findOne.mockResolvedValue(pending({ user_id: 5 }));
      await expect(
        service.review(9, { status: RequestStatus.APPROVED }, 5),
      ).rejects.toThrow('You cannot review your own request');
    });

    it('forbids a manager from reviewing outside the reporting line', async () => {
      txRepo.findOne.mockResolvedValue(pending());
      subtree = [];
      await expect(
        service.review(9, { status: RequestStatus.APPROVED }, 5),
      ).rejects.toThrow('This employee does not report to you');
      expect(consumed).toEqual([]);
    });

    it('uses the role stored in the database: HR reviews outside any subtree', async () => {
      reviewerRole = Role.HR_ADMIN;
      subtree = [];
      txRepo.findOne.mockResolvedValue(pending());
      await expect(
        service.review(9, { status: RequestStatus.APPROVED }, 1),
      ).resolves.toMatchObject({ reviewed_by: 1 });
    });

    it('approves a paid leave in scope and deducts the inclusive day count', async () => {
      subtree = [7];
      txRepo.findOne.mockResolvedValue(pending());

      const saved = await service.review(
        9,
        { status: RequestStatus.APPROVED },
        5,
      );

      expect(saved).toMatchObject({
        request_status: RequestStatus.APPROVED,
        reviewed_by: 5,
      });
      expect(consumed).toEqual([{ userId: 7, typeId: 1, year: 2026, days: 3 }]);
      expect(events.map((event) => event.name)).toEqual([
        NOTIFICATION_EVENTS.REQUEST_REVIEWED,
      ]);
      expect(events[0].payload).toMatchObject({
        approved: true,
        reviewerId: 5,
      });
    });

    it('warns the employee when 3 days or fewer remain', async () => {
      reviewerRole = Role.HR_ADMIN;
      remainingAfter = 3;
      txRepo.findOne.mockResolvedValue(pending());

      await service.review(9, { status: RequestStatus.APPROVED }, 1);

      expect(events.map((event) => event.name)).toEqual([
        NOTIFICATION_EVENTS.REQUEST_REVIEWED,
        NOTIFICATION_EVENTS.LEAVE_BALANCE_LOW,
      ]);
      expect(events[1].payload).toEqual({
        userId: 7,
        typeName: 'Annual',
        remainingDays: 3,
      });
    });

    it('does not warn with 4 days left', async () => {
      reviewerRole = Role.HR_ADMIN;
      remainingAfter = 4;
      txRepo.findOne.mockResolvedValue(pending());
      await service.review(9, { status: RequestStatus.APPROVED }, 1);
      expect(events).toHaveLength(1);
    });

    it('does not deduct an approved unpaid leave', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(pending({ leave_type_id: 2 }));
      await service.review(9, { status: RequestStatus.APPROVED }, 1);
      expect(consumed).toEqual([]);
    });

    it('does not deduct a rejected leave', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(pending());
      const saved = await service.review(
        9,
        { status: RequestStatus.REJECTED },
        1,
      );
      expect(saved.request_status).toBe(RequestStatus.REJECTED);
      expect(consumed).toEqual([]);
      expect(events[0].payload).toMatchObject({ approved: false });
    });

    it('lets a balance error abort the approval', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(pending());
      const failing = service as unknown as {
        leaveBalancesService: { consumeDays: () => Promise<number> };
      };
      failing.leaveBalancesService.consumeDays = () =>
        Promise.reject(new BadRequestException('Insufficient balance.'));

      await expect(
        service.review(9, { status: RequestStatus.APPROVED }, 1),
      ).rejects.toThrow('Insufficient balance.');
      expect(txRepo.save).not.toHaveBeenCalled();
      expect(events).toEqual([]);
    });

    it('generates the repayment schedule when a loan is approved', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(
        pending({ request_type: RequestType.LOAN, request_id: 33 }),
      );
      await service.review(33, { status: RequestStatus.APPROVED }, 1);
      expect(schedules).toEqual([33]);
    });

    it('does not generate a schedule for a rejected loan', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(
        pending({ request_type: RequestType.LOAN }),
      );
      await service.review(9, { status: RequestStatus.REJECTED }, 1);
      expect(schedules).toEqual([]);
    });

    // TODO: known bug. ReviewRequestDto accepts status "pending", so a
    // reviewer can "review" a request back to pending: it stays open but now
    // carries reviewed_by. See docs/TESTING.md, "Known bugs and gaps".
    it.failing('rejects a review whose status is pending', async () => {
      reviewerRole = Role.HR_ADMIN;
      txRepo.findOne.mockResolvedValue(pending());
      await expect(
        service.review(9, { status: RequestStatus.PENDING }, 1),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('deletes a pending request of the owner and tells the approvers', async () => {
      repo.findOne.mockResolvedValue({
        request_id: 9,
        user_id: 7,
        request_type: RequestType.PERMISSION,
        request_status: RequestStatus.PENDING,
      });

      await expect(service.remove(9, 7, Role.EMPLOYEE)).resolves.toEqual({
        message: 'Request #9 has been deleted',
      });
      expect(events[0]).toEqual({
        name: NOTIFICATION_EVENTS.REQUEST_CANCELLED,
        payload: {
          requestId: 9,
          employeeId: 7,
          requestType: RequestType.PERMISSION,
        },
      });
    });

    it('refuses to delete a processed request', async () => {
      repo.findOne.mockResolvedValue({
        request_id: 9,
        user_id: 7,
        request_status: RequestStatus.APPROVED,
      });
      await expect(service.remove(9, 7, Role.EMPLOYEE)).rejects.toThrow(
        'Only pending requests can be deleted. This request has already been approved.',
      );
      expect(repo.remove).not.toHaveBeenCalled();
    });

    it('forbids deleting a colleague request', async () => {
      repo.findOne.mockResolvedValue({
        request_id: 9,
        user_id: 7,
        request_status: RequestStatus.PENDING,
      });
      await expect(service.remove(9, 8, Role.EMPLOYEE)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('returns 404 for an unknown request', async () => {
      await expect(service.remove(9, 7, Role.EMPLOYEE)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('leave days for payroll', () => {
    beforeEach(() => {
      repo.find.mockResolvedValue([
        { start_date: '2026-11-03', end_date: '2026-11-05', leaveType: UNPAID },
        { start_date: '2026-10-30', end_date: '2026-11-01', leaveType: HALF },
        { start_date: '2026-11-10', end_date: '2026-11-12', leaveType: PAID },
        { start_date: '2026-12-01', end_date: '2026-12-02', leaveType: UNPAID },
      ]);
    });

    it('counts unpaid and half-paid days that fall inside the month', async () => {
      await expect(service.getLeaveDaysInMonth(7, '2026-11')).resolves.toEqual({
        unpaidDays: 3,
        halfPaidDays: 1,
      });
    });

    it('lists every approved leave date inside the month, of any pay type', async () => {
      const dates = await service.getApprovedLeaveDates(7, '2026-11');
      expect([...dates].sort()).toEqual([
        '2026-11-01',
        '2026-11-03',
        '2026-11-04',
        '2026-11-05',
        '2026-11-10',
        '2026-11-11',
        '2026-11-12',
      ]);
    });
  });
});
