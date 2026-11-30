import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { RecruitmentService } from './recruitment.service';
import { RecruitmentStatus } from '../../common/enums/enums';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('RecruitmentService', () => {
  let repo: RepoStub;
  let events: { name: string; payload: Record<string, unknown> }[];
  let stored: Record<string, unknown>;
  let service: RecruitmentService;

  beforeEach(() => {
    repo = repoStub();
    events = [];
    stored = {
      application_id: 6,
      applicant_name: 'Lina',
      email: 'lina@example.test',
      applied_position: 'QA',
      cv_file: 'abc.pdf',
      application_status: RecruitmentStatus.PENDING,
      interview_at: null,
      meeting_url: null,
      reminder_sent_at: null,
    };
    repo.findOne.mockImplementation(
      ({ where }: { where: { application_id: number } }) =>
        Promise.resolve(where.application_id === 6 ? stored : null),
    );
    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    service = new RecruitmentService(repo as never, emitter, {
      get: () => 'meet.example.test/',
    } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('stores a new application as pending with the uploaded file name', async () => {
    const saved = await service.apply(
      {
        applicant_name: 'Lina',
        email: 'lina@example.test',
        applied_position: 'QA',
      },
      'f00.pdf',
    );
    expect(saved).toMatchObject({
      cv_file: 'f00.pdf',
      application_status: RecruitmentStatus.PENDING,
    });
  });

  describe('updateStatus', () => {
    it('moves pending to shortlisted and tells the applicant', async () => {
      const saved = await service.updateStatus(
        6,
        RecruitmentStatus.SHORTLISTED,
      );
      expect(saved.application_status).toBe(RecruitmentStatus.SHORTLISTED);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.APPLICATION_STATUS,
          payload: {
            applicationId: 6,
            applicantName: 'Lina',
            email: 'lina@example.test',
            position: 'QA',
            status: RecruitmentStatus.SHORTLISTED,
          },
        },
      ]);
    });

    it('refuses to skip straight from pending to accepted', async () => {
      await expect(
        service.updateStatus(6, RecruitmentStatus.ACCEPTED),
      ).rejects.toThrow(
        'An application that is pending can only move to: shortlisted, rejected.',
      );
      expect(events).toEqual([]);
    });

    it('refuses any change once the application is final', async () => {
      stored.application_status = RecruitmentStatus.REJECTED;
      await expect(
        service.updateStatus(6, RecruitmentStatus.SHORTLISTED),
      ).rejects.toThrow('already rejected and cannot change again');
    });

    it('sends interview scheduling through its own endpoint', async () => {
      stored.application_status = RecruitmentStatus.SHORTLISTED;
      await expect(
        service.updateStatus(6, RecruitmentStatus.INTERVIEW_SCHEDULED),
      ).rejects.toThrow('Use the interview scheduling endpoint');
    });

    it('returns 404 for an unknown application', async () => {
      await expect(
        service.updateStatus(9, RecruitmentStatus.SHORTLISTED),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('scheduleInterview', () => {
    const NOW = new Date('2026-11-30T08:00:00Z');

    beforeEach(() => {
      jest.useFakeTimers({ now: NOW });
      stored.application_status = RecruitmentStatus.SHORTLISTED;
    });

    it('schedules a shortlisted applicant with a fresh meeting room', async () => {
      const saved = await service.scheduleInterview(6, {
        interview_at: '2026-12-02T09:30:00Z',
      });

      expect(saved.application_status).toBe(
        RecruitmentStatus.INTERVIEW_SCHEDULED,
      );
      expect(saved.meeting_url).toMatch(
        /^https:\/\/meet\.example\.test\/nexushr-6-[0-9a-f]{16}$/,
      );
      expect(saved.reminder_sent_at).toBeNull();
      expect(events[0]).toMatchObject({
        name: NOTIFICATION_EVENTS.INTERVIEW_SCHEDULED,
        payload: { applicationId: 6, rescheduled: false },
      });
    });

    it('keeps the same room when the interview is moved', async () => {
      stored.application_status = RecruitmentStatus.INTERVIEW_SCHEDULED;
      stored.meeting_url = 'https://meet.example.test/nexushr-6-aaaa';

      const saved = await service.scheduleInterview(6, {
        interview_at: '2026-12-05T09:30:00Z',
      });

      expect(saved.meeting_url).toBe(
        'https://meet.example.test/nexushr-6-aaaa',
      );
      expect(events[0].payload).toMatchObject({ rescheduled: true });
    });

    it('marks the reminder as already sent when the interview is within the hour', async () => {
      const saved = await service.scheduleInterview(6, {
        interview_at: '2026-11-30T08:45:00Z',
      });
      expect(saved.reminder_sent_at).toEqual(NOW);
    });

    it('refuses a time in the past', async () => {
      await expect(
        service.scheduleInterview(6, { interview_at: '2026-11-30T07:59:00Z' }),
      ).rejects.toThrow('The interview time must be in the future');
    });

    it('refuses an applicant that was not shortlisted', async () => {
      stored.application_status = RecruitmentStatus.PENDING;
      await expect(
        service.scheduleInterview(6, { interview_at: '2026-12-02T09:30:00Z' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'hrms-cv-'));
      mkdirSync(join(dir, 'uploads'));
      jest.spyOn(process, 'cwd').mockReturnValue(dir);
    });

    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it('deletes the row and its CV file', async () => {
      writeFileSync(join(dir, 'uploads', 'abc.pdf'), '%PDF-1.4');
      await expect(service.remove(6)).resolves.toEqual({
        message: 'Application #6 deleted successfully',
      });
      expect(existsSync(join(dir, 'uploads', 'abc.pdf'))).toBe(false);
    });

    it('never deletes outside the uploads folder', async () => {
      writeFileSync(join(dir, 'secret.txt'), 'keep me');
      stored.cv_file = '../secret.txt';
      await service.remove(6);
      expect(existsSync(join(dir, 'secret.txt'))).toBe(true);
    });

    it('still deletes the row when the file is already gone', async () => {
      await expect(service.remove(6)).resolves.toBeDefined();
      expect(repo.remove).toHaveBeenCalled();
    });
  });

  it('pages applications newest first', async () => {
    repo.findAndCount.mockResolvedValue([[stored], 1]);
    await service.findAll({ page: 1, limit: 10 });
    expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
      order: { submission_date: 'DESC', application_id: 'DESC' },
    });
  });
});
