import {
  createIntegrationContext,
  IntegrationContext,
  settle,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { waitFor } from '../support/wait-for';
import { Factory, Org } from '../support/factories';
import { RequestsService } from '../../src/modules/requests/requests.service';
import { TasksService } from '../../src/modules/tasks/tasks.service';
import { OrgChartService } from '../../src/modules/org-chart/org-chart.service';
import { PayrollService } from '../../src/modules/payroll/payroll.service';
import { RecruitmentService } from '../../src/modules/recruitment/recruitment.service';
import { NotificationEntity } from '../../src/modules/notifications/notification.entity';
import { UserEntity } from '../../src/modules/users/user.entity';
import {
  NotificationType,
  PaymentType,
  RecruitmentStatus,
  RequestStatus,
  RequestType,
  TaskPriority,
} from '../../src/common/enums/enums';

describe('Domain events to notifications, mail and chat (integration)', () => {
  let ctx: IntegrationContext;
  let factory: Factory;
  let org: Org;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
  });

  afterEach(() => settle());

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  beforeEach(async () => {
    await cleanDatabase(ctx.dataSource);
    ctx.chat.reset();
    ctx.chat.enabled = false;
    ctx.mails.length = 0;
    ctx.gateway.pushes.length = 0;
    factory = new Factory(ctx.dataSource);
    org = await factory.org();
  });

  const notificationsOf = async (userId: number) =>
    (
      await ctx.dataSource
        .getRepository(NotificationEntity)
        .find({ where: { user_id: userId }, order: { notification_id: 'ASC' } })
    ).map((n) => n.type);

  describe('requests', () => {
    it('notifies the department manager of a new request, live as well', async () => {
      const request = await ctx.moduleRef
        .get(RequestsService)
        .create(org.employee.user_id, {
          request_type: RequestType.PERMISSION,
          reason: 'Doctor',
        });
      await waitFor(async () => {
        expect(await notificationsOf(org.manager.user_id)).toEqual([
          NotificationType.REQUEST_SUBMITTED,
        ]);
      });
      await waitFor(() =>
        expect(ctx.gateway.pushes).toContainEqual({
          userIds: [org.manager.user_id],
          payload: expect.objectContaining({
            type: NotificationType.REQUEST_SUBMITTED,
            link: `/requests/${request.request_id}`,
          }) as unknown,
        }),
      );
    });

    // TODO: known bug. New requests are announced to the department manager,
    // but only the reporting-line manager may review them. For an employee in
    // a department managed by someone other than their direct manager, the
    // notification goes to someone who gets 403 on review.
    it.failing(
      'notifies the manager who is allowed to review the request',
      async () => {
        await ctx.moduleRef
          .get(RequestsService)
          .create(org.sameDeptPeer.user_id, {
            request_type: RequestType.PERMISSION,
            reason: 'Doctor',
          });
        await waitFor(async () => {
          expect(await notificationsOf(org.otherManager.user_id)).toEqual([
            NotificationType.REQUEST_SUBMITTED,
          ]);
        });
      },
    );

    it('notifies and mails the employee after approval, with a low balance warning', async () => {
      const type = await factory.leaveType({
        name: 'Annual',
        payment: PaymentType.PAID,
      });
      await factory.leaveBalance({
        userId: org.employee.user_id,
        leaveTypeId: type.leave_type_id,
        year: 2026,
        total: 5,
      });
      const requests = ctx.moduleRef.get(RequestsService);
      const request = await requests.create(org.employee.user_id, {
        request_type: RequestType.LEAVE,
        leave_type_id: type.leave_type_id,
        start_date: '2026-06-01',
        end_date: '2026-06-03',
        reason: 'Trip',
      });
      await requests.review(
        request.request_id,
        { status: RequestStatus.APPROVED },
        org.manager.user_id,
      );
      await waitFor(async () => {
        expect(await notificationsOf(org.employee.user_id)).toEqual(
          expect.arrayContaining([
            NotificationType.REQUEST_REVIEWED,
            NotificationType.LEAVE_BALANCE_LOW,
          ]),
        );
      });
      await waitFor(() => {
        const mail = ctx.mails.find((m) => m.template === 'request-reviewed');
        expect(mail).toMatchObject({ to: org.employee.email });
        expect(mail?.error).toBeUndefined();
        expect(mail?.html).toContain(org.employee.fullName);
      });
    });
  });

  it('notifies every assignee of a new task and the assigner when all finish', async () => {
    const tasks = ctx.moduleRef.get(TasksService);
    const task = await tasks.create(org.manager.user_id, {
      task_title: 'Inventory',
      description: 'Count',
      deadline: '2030-01-01',
      task_priority: TaskPriority.LOW,
      assigned_user_ids: [org.employee.user_id, org.employee2.user_id],
    });
    await tasks.updateCompletion(task.task_id, org.employee.user_id, 100);
    await tasks.updateCompletion(task.task_id, org.employee2.user_id, 100);
    await waitFor(async () => {
      expect(await notificationsOf(org.employee.user_id)).toEqual([
        NotificationType.TASK_ASSIGNED,
      ]);
      expect(await notificationsOf(org.manager.user_id)).toEqual([
        NotificationType.TASK_COMPLETED,
      ]);
    });
  });

  it('notifies the employee, the new and the old manager of a manager change', async () => {
    await ctx.moduleRef
      .get(OrgChartService)
      .changeManager(org.employee.user_id, org.otherManager.user_id);
    await waitFor(async () => {
      for (const user of [org.employee, org.otherManager, org.manager]) {
        expect(await notificationsOf(user.user_id)).toEqual([
          NotificationType.MANAGER_CHANGED,
        ]);
      }
    });
  });

  it('sends the payslip as a notification, a rendered mail and a chat message', async () => {
    ctx.chat.enabled = true;
    const chatUser = await ctx.chat.createUser({
      username: 'eyad',
      name: 'Eyad',
      email: org.employee.email,
      password: 'x',
    });
    await ctx.dataSource
      .getRepository(UserEntity)
      .update(org.employee.user_id, { chat_user_id: chatUser!._id });

    await ctx.moduleRef
      .get(PayrollService)
      .generateForEmployee(org.employee.user_id, '2099-05-01');
    await waitFor(async () => {
      expect(await notificationsOf(org.employee.user_id)).toEqual([
        NotificationType.PAYSLIP_GENERATED,
      ]);
    });
    await waitFor(() => {
      const mail = ctx.mails.find((m) => m.template === 'payslip-generated');
      expect(mail?.error).toBeUndefined();
      expect(mail?.html).toContain('3000.00');
    });
    await waitFor(() => {
      const dms = ctx.chat.callsTo('sendDirectMessageToUserId');
      expect(dms.map((call) => call.args[0])).toEqual([chatUser!._id]);
    });
  });

  it('invites the applicant with the meeting link and tells HR', async () => {
    const application = await factory.application({
      status: RecruitmentStatus.SHORTLISTED,
    });
    const saved = await ctx.moduleRef
      .get(RecruitmentService)
      .scheduleInterview(application.application_id, {
        interview_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      });
    expect(saved.meeting_url).toMatch(
      /^https:\/\/meet\.example\.test\/nexushr-/,
    );
    await waitFor(() => {
      const mail = ctx.mails.find((m) => m.template === 'interview-scheduled');
      expect(mail).toMatchObject({ to: application.email });
      expect(mail?.error).toBeUndefined();
      expect(mail?.html).toContain(saved.meeting_url);
    });
    await waitFor(async () => {
      expect(await notificationsOf(org.hr.user_id)).toEqual([
        NotificationType.INTERVIEW_SCHEDULED,
      ]);
    });
  });

  it('renders every status mail sent to applicants', async () => {
    const recruitment = ctx.moduleRef.get(RecruitmentService);
    const a = await factory.application();
    await recruitment.updateStatus(
      a.application_id,
      RecruitmentStatus.SHORTLISTED,
    );
    await recruitment.updateStatus(
      a.application_id,
      RecruitmentStatus.REJECTED,
    );
    await waitFor(() => {
      const mails = ctx.mails.filter(
        (m) => m.template === 'application-status',
      );
      expect(mails).toHaveLength(2);
      expect(
        mails.every(
          (m) => m.error === undefined && (m.html ?? '').length > 100,
        ),
      ).toBe(true);
    });
  });
});
