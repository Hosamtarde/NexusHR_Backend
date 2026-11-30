import { EventEmitter2 } from '@nestjs/event-emitter';
import { InterviewReminderService } from './interview-reminder.service';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('InterviewReminderService', () => {
  const NOW = new Date('2026-11-30T08:00:00Z');
  let repo: RepoStub;
  let events: Record<string, unknown>[];
  let service: InterviewReminderService;

  const application = (
    id: number,
    meetingUrl: string | null = 'https://m/x',
  ) => ({
    application_id: id,
    applicant_name: `A${id}`,
    email: `a${id}@example.test`,
    applied_position: 'QA',
    interview_at: new Date('2026-11-30T08:30:00Z'),
    meeting_url: meetingUrl,
  });

  beforeEach(() => {
    repo = repoStub();
    events = [];
    const emitter = new EventEmitter2();
    emitter.on(NOTIFICATION_EVENTS.INTERVIEW_REMINDER, (event) =>
      events.push(event as Record<string, unknown>),
    );
    service = new InterviewReminderService(repo as never, emitter);
  });

  it('looks for interviews in the next hour that were not reminded yet', async () => {
    await service.processDueReminders(NOW);
    const where = (
      repo.find.mock.calls[0][0] as {
        where: { interview_at: { value: Date[] } };
      }
    ).where;
    expect(where.interview_at.value).toEqual([
      NOW,
      new Date('2026-11-30T09:00:00Z'),
    ]);
  });

  it('claims each reminder before sending it, so it goes out once', async () => {
    repo.find.mockResolvedValue([application(1), application(2)]);
    repo.update
      .mockResolvedValueOnce({ affected: 1 })
      .mockResolvedValueOnce({ affected: 0 }); // another instance won

    await expect(service.processDueReminders(NOW)).resolves.toBe(1);
    expect(events).toEqual([
      {
        applicationId: 1,
        applicantName: 'A1',
        email: 'a1@example.test',
        position: 'QA',
        interviewAt: new Date('2026-11-30T08:30:00Z'),
        meetingUrl: 'https://m/x',
      },
    ]);
  });

  it('skips an application without a meeting link', async () => {
    repo.find.mockResolvedValue([application(1, null)]);
    await expect(service.processDueReminders(NOW)).resolves.toBe(0);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('never lets the cron job throw', async () => {
    repo.find.mockRejectedValue(new Error('db down'));
    await expect(service.sendDueReminders()).resolves.toBeUndefined();
  });
});
