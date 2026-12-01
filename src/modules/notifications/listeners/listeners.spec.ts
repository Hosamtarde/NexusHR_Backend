import { Logger } from '@nestjs/common';
import { RequestsListener } from './requests.listener';
import { TasksListener } from './tasks.listener';
import { PerformanceListener } from './performance.listener';
import { PayrollListener } from './payroll.listener';
import { MiscListener } from './misc.listener';
import { EmailListener } from './email.listener';
import { InterviewListener } from './interview.listener';
import { InterviewReminderListener } from './interview-reminder.listener';
import {
  NotificationType,
  RequestType,
  TaskStatus,
} from '../../../common/enums/enums';
import type { CreateNotificationDto } from '../dto/create-notification.dto';

/** Collects what the listeners would store, instead of a database. */
class NotificationsSink {
  stored: CreateNotificationDto[] = [];
  fail = false;

  create(item: CreateNotificationDto) {
    if (this.fail) return Promise.reject(new Error('db down'));
    this.stored.push(item);
    return Promise.resolve(item);
  }

  createMany(items: CreateNotificationDto[]) {
    if (this.fail) return Promise.reject(new Error('db down'));
    this.stored.push(...items);
    return Promise.resolve(items);
  }
}

class MailSink {
  sent: {
    to: string;
    subject: string;
    template: string;
    context: Record<string, unknown>;
  }[] = [];

  send(
    to: string,
    subject: string,
    template: string,
    context: Record<string, unknown>,
  ) {
    this.sent.push({ to, subject, template, context });
    return Promise.resolve();
  }
}

const recipients = {
  getApproverIds: () => Promise.resolve([2]),
  getHrAdminIds: () => Promise.resolve([1, 4]),
  getName: (id: number) => Promise.resolve(`User ${id}`),
  getContact: (id: number) =>
    Promise.resolve(
      id === 404 ? null : { name: `User ${id}`, email: `u${id}@example.test` },
    ),
};

describe('notification listeners', () => {
  let sink: NotificationsSink;
  let mail: MailSink;

  beforeEach(() => {
    sink = new NotificationsSink();
    mail = new MailSink();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('RequestsListener', () => {
    const listener = () =>
      new RequestsListener(sink as never, recipients as never);

    it('tells the approvers about a new request', async () => {
      await listener().onSubmitted({
        requestId: 9,
        employeeId: 7,
        requestType: RequestType.LEAVE,
      });
      expect(sink.stored).toEqual([
        {
          user_id: 2,
          type: NotificationType.REQUEST_SUBMITTED,
          title: 'New request awaiting your decision',
          message: 'User 7 submitted a leave request.',
          link: '/requests/9',
        },
      ]);
    });

    it('tells the employee the decision and who made it', async () => {
      await listener().onReviewed({
        requestId: 9,
        employeeId: 7,
        requestType: RequestType.LOAN,
        reviewerId: 2,
        approved: false,
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 7,
        type: NotificationType.REQUEST_REVIEWED,
        title: 'Your request was rejected',
        message: 'User 2 rejected your loan request.',
      });
    });

    it('tells the approvers a request was withdrawn', async () => {
      await listener().onCancelled({
        requestId: 9,
        employeeId: 7,
        requestType: RequestType.PERMISSION,
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 2,
        type: NotificationType.REQUEST_CANCELLED,
      });
    });

    it('never throws when storing fails', async () => {
      sink.fail = true;
      await expect(
        listener().onSubmitted({
          requestId: 9,
          employeeId: 7,
          requestType: RequestType.CUSTOM,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('TasksListener', () => {
    const listener = () =>
      new TasksListener(sink as never, recipients as never);

    it('tells every assignee about a new task', async () => {
      await listener().onAssigned({
        taskId: 4,
        title: 'Report',
        userIds: [7, 8],
        assignedBy: 2,
      });
      expect(sink.stored.map((n) => n.user_id)).toEqual([7, 8]);
      expect(sink.stored[0].message).toBe(
        'User 2 assigned you the task "Report".',
      );
    });

    it.each([
      [TaskStatus.IN_PROGRESS, 'in progress'],
      [TaskStatus.COMPLETED, 'completed'],
      [TaskStatus.CANCELLED, 'cancelled'],
    ])('uses a readable label for status %s', async (status, label) => {
      await listener().onStatusChanged({
        taskId: 4,
        title: 'Report',
        userIds: [7],
        status,
      });
      expect(sink.stored[0].message).toBe(`The task "Report" is now ${label}.`);
    });

    it('uses a readable label for the to-do status', async () => {
      await listener().onStatusChanged({
        taskId: 4,
        title: 'Report',
        userIds: [7],
        status: TaskStatus.TODO,
      });
      expect(sink.stored[0].message).toBe('The task "Report" is now to do.');
    });

    it('tells the assigner when everyone finished', async () => {
      await listener().onCompleted({
        taskId: 4,
        title: 'Report',
        assignerId: 2,
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 2,
        type: NotificationType.TASK_COMPLETED,
      });
    });

    it('never throws when storing fails', async () => {
      sink.fail = true;
      await expect(
        listener().onCompleted({ taskId: 4, title: 'R', assignerId: 2 }),
      ).resolves.toBeUndefined();
      await expect(
        listener().onAssigned({
          taskId: 4,
          title: 'R',
          userIds: [7],
          assignedBy: 2,
        }),
      ).resolves.toBeUndefined();
      await expect(
        listener().onStatusChanged({
          taskId: 4,
          title: 'R',
          userIds: [7],
          status: 'x',
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('PerformanceListener', () => {
    const listener = () =>
      new PerformanceListener(sink as never, recipients as never);

    it('asks the reviewers to fill a newly activated plan', async () => {
      await listener().onPlanActivated({
        planId: 3,
        planName: 'Q4',
        reviewerIds: [2, 5],
        reviewCount: 9,
      });
      expect(sink.stored.map((n) => [n.user_id, n.type])).toEqual([
        [2, NotificationType.REVIEW_PENDING],
        [5, NotificationType.REVIEW_PENDING],
      ]);
    });

    it('gives the employee the result percentage', async () => {
      await listener().onReviewSubmitted({
        reviewId: 5,
        planName: 'Q4',
        reviewedUserId: 7,
        percentage: 68,
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 7,
        message: 'Your result in "Q4" is 68%.',
        link: '/performance/reviews/5',
      });
    });

    it('tells the reviewer a review was reopened', async () => {
      await listener().onReviewReopened({
        reviewId: 5,
        planName: 'Q4',
        reviewerId: 2,
        employeeName: 'Eyad',
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 2,
        type: NotificationType.REVIEW_REOPENED,
      });
    });

    it('never throws when storing fails', async () => {
      sink.fail = true;
      const l = listener();
      await expect(
        l.onPlanActivated({
          planId: 1,
          planName: 'p',
          reviewerIds: [2],
          reviewCount: 1,
        }),
      ).resolves.toBeUndefined();
      await expect(
        l.onReviewSubmitted({
          reviewId: 1,
          planName: 'p',
          reviewedUserId: 7,
          percentage: 1,
        }),
      ).resolves.toBeUndefined();
      await expect(
        l.onReviewReopened({
          reviewId: 1,
          planName: 'p',
          reviewerId: 2,
          employeeName: 'e',
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('PayrollListener', () => {
    const listener = () => new PayrollListener(sink as never);

    it('announces the payslip and the loan instalment', async () => {
      await listener().onPayslip({
        payrollId: 80,
        userId: 7,
        salaryMonth: '2026-11-01',
        netSalary: 2666.67,
      });
      await listener().onInstalment({
        userId: 7,
        salaryMonth: '2026-11-01',
        amount: 333.33,
      });
      expect(sink.stored).toMatchObject([
        {
          user_id: 7,
          type: NotificationType.PAYSLIP_GENERATED,
          link: '/payroll/80',
        },
        {
          user_id: 7,
          type: NotificationType.LOAN_INSTALMENT_PAID,
          message:
            'An installment of 333.33 was deducted from your salary for 2026-11-01.',
        },
      ]);
    });

    it('never throws when storing fails', async () => {
      sink.fail = true;
      await expect(
        listener().onPayslip({
          payrollId: 1,
          userId: 7,
          salaryMonth: 'm',
          netSalary: 1,
        }),
      ).resolves.toBeUndefined();
      await expect(
        listener().onInstalment({ userId: 7, salaryMonth: 'm', amount: 1 }),
      ).resolves.toBeUndefined();
    });
  });

  describe('MiscListener', () => {
    const listener = () => new MiscListener(sink as never);

    it('warns about a low leave balance', async () => {
      await listener().onBalanceLow({
        userId: 7,
        typeName: 'Annual',
        remainingDays: 2,
      });
      expect(sink.stored[0]).toMatchObject({
        user_id: 7,
        type: NotificationType.LEAVE_BALANCE_LOW,
        message: 'You have 2 day(s) left in your "Annual" balance.',
      });
    });

    it('tells the employee, the new manager and the previous manager', async () => {
      await listener().onManagerChanged({
        userId: 7,
        employeeName: 'Eyad',
        managerId: 5,
        managerName: 'Omar',
        previousManagerId: 2,
      });
      expect(sink.stored.map((n) => n.user_id)).toEqual([7, 5, 2]);
    });

    it('only tells the employee when they are detached', async () => {
      await listener().onManagerChanged({
        userId: 7,
        employeeName: 'Eyad',
        managerId: null,
        managerName: null,
        previousManagerId: null,
      });
      expect(sink.stored).toHaveLength(1);
      expect(sink.stored[0].message).toContain(
        'You no longer have a direct manager',
      );
    });

    it('never throws when storing fails', async () => {
      sink.fail = true;
      await expect(
        listener().onBalanceLow({ userId: 7, typeName: 'a', remainingDays: 1 }),
      ).resolves.toBeUndefined();
      await expect(
        listener().onManagerChanged({
          userId: 7,
          employeeName: 'e',
          managerId: 2,
          managerName: 'm',
          previousManagerId: null,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('EmailListener', () => {
    const listener = () =>
      new EmailListener(mail as never, recipients as never);

    it('mails the applicant the status message for the new status', async () => {
      await listener().onApplicationStatus({
        applicationId: 6,
        applicantName: 'Lina',
        email: 'lina@example.test',
        position: 'QA',
        status: 'shortlisted',
      });
      expect(mail.sent[0]).toMatchObject({
        to: 'lina@example.test',
        template: 'application-status',
        context: { applicantName: 'Lina', positionTitle: 'QA' },
      });
      expect(mail.sent[0].context.statusMessage).toContain('shortlisted');
    });

    it('falls back to a generic message for an unknown status', async () => {
      await listener().onApplicationStatus({
        applicationId: 6,
        applicantName: 'Lina',
        email: 'lina@example.test',
        position: 'QA',
        status: 'weird',
      });
      expect(mail.sent[0].context.statusMessage).toContain(
        'The status of your application has been updated',
      );
    });

    it('mails the request decision, payslip and review result', async () => {
      const l = listener();
      await l.onRequestReviewed({
        requestId: 9,
        employeeId: 7,
        requestType: RequestType.LEAVE,
        reviewerId: 2,
        approved: true,
      });
      await l.onPayslip({
        payrollId: 1,
        userId: 7,
        salaryMonth: '2026-11-01',
        netSalary: 2500,
      });
      await l.onReviewSubmitted({
        reviewId: 5,
        planName: 'Q4',
        reviewedUserId: 7,
        percentage: 68,
      });
      expect(mail.sent.map((m) => [m.to, m.template])).toEqual([
        ['u7@example.test', 'request-reviewed'],
        ['u7@example.test', 'payslip-generated'],
        ['u7@example.test', 'review-submitted'],
      ]);
      expect(mail.sent[0].context.statusColor).toBe('#16a34a');
      expect(mail.sent[1].context.netSalary).toBe('2500.00');
    });

    it('skips the mail when the user has no contact', async () => {
      const l = listener();
      await l.onRequestReviewed({
        requestId: 9,
        employeeId: 404,
        requestType: RequestType.LEAVE,
        reviewerId: 2,
        approved: true,
      });
      await l.onPayslip({
        payrollId: 1,
        userId: 404,
        salaryMonth: 'm',
        netSalary: 1,
      });
      await l.onReviewSubmitted({
        reviewId: 5,
        planName: 'Q4',
        reviewedUserId: 404,
        percentage: 1,
      });
      expect(mail.sent).toEqual([]);
    });
  });

  describe('interview listeners', () => {
    const event = {
      applicationId: 6,
      applicantName: 'Lina',
      email: 'lina@example.test',
      position: 'QA',
      interviewAt: new Date('2026-12-02T09:30:00Z'),
      meetingUrl: 'https://meet.example.test/room',
    };

    it('invites the candidate by mail and tells every HR admin', async () => {
      await new InterviewListener(
        mail as never,
        sink as never,
        recipients as never,
      ).onInterviewScheduled({ ...event, rescheduled: false });

      expect(mail.sent[0]).toMatchObject({
        to: 'lina@example.test',
        template: 'interview-scheduled',
        context: {
          meetingUrl: 'https://meet.example.test/room',
          rescheduled: false,
        },
      });
      expect(sink.stored.map((n) => n.user_id)).toEqual([1, 4]);
      expect(sink.stored[0].title).toBe('New interview scheduled');
    });

    it('uses the reschedule wording when the time moved', async () => {
      await new InterviewListener(
        mail as never,
        sink as never,
        recipients as never,
      ).onInterviewScheduled({ ...event, rescheduled: true });
      expect(mail.sent[0].subject).toContain('Your interview was rescheduled');
      expect(sink.stored[0].title).toBe('Interview rescheduled');
    });

    it('sends the reminder to the candidate and the panel', async () => {
      await new InterviewReminderListener(
        mail as never,
        sink as never,
        recipients as never,
      ).onInterviewReminder(event);
      expect(mail.sent[0].template).toBe('interview-reminder');
      expect(sink.stored[0].title).toBe('Reminder: upcoming interview');
    });

    it('still mails the candidate when the panel notification fails', async () => {
      sink.fail = true;
      await new InterviewListener(
        mail as never,
        sink as never,
        recipients as never,
      ).onInterviewScheduled({ ...event, rescheduled: false });
      await new InterviewReminderListener(
        mail as never,
        sink as never,
        recipients as never,
      ).onInterviewReminder(event);
      expect(mail.sent).toHaveLength(2);
    });
  });
});
