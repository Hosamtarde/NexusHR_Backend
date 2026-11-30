import { existsSync, mkdirSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';
import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { Api, data, message, pdfBuffer } from '../support/e2e';
import {
  NotificationType,
  RecruitmentStatus,
} from '../../src/common/enums/enums';

const UPLOADS = join(process.cwd(), 'uploads');
const listUploads = () => (existsSync(UPLOADS) ? readdirSync(UPLOADS) : []);

interface Application {
  application_id: number;
  application_status: string;
  cv_file: string;
  meeting_url: string | null;
  interview_at: string | null;
}

describe('Recruitment (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let before: string[];
  let applicationId: number;
  let cvFile: string;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    await api.prepare(org.hr, org.employee);
    mkdirSync(UPLOADS, { recursive: true });
    before = listUploads();
  });

  afterAll(async () => {
    // remove only the files this suite uploaded
    for (const file of listUploads().filter((name) => !before.includes(name))) {
      rmSync(join(UPLOADS, file), { force: true });
    }
    await settle();
    await ctx.close();
  });

  const apply = (
    fields: Record<string, string>,
    file?: { content: Buffer; name: string; type: string },
  ) => {
    let req = api.call('post', '/recruitment/apply');
    for (const [key, value] of Object.entries(fields)) {
      req = req.field(key, value);
    }
    if (file) {
      req = req.attach('cv_file', file.content, {
        filename: file.name,
        contentType: file.type,
      });
    }
    return req;
  };

  const form = {
    applicant_name: 'Lina Haddad',
    email: 'lina.haddad@example.test',
    phone_number: '0599888777',
    applied_position: 'Backend Developer',
  };
  const pdf = { content: pdfBuffer(), name: 'cv.pdf', type: 'application/pdf' };

  const setStatus = (id: number, status: string) =>
    api.by(org.hr, 'put', `/recruitment/${id}/status`).send({ status });

  describe('public application', () => {
    it('accepts a PDF without logging in', async () => {
      const res = await apply(form, pdf).expect(201);
      const application = data<Application>(res);
      expect(application).toMatchObject({
        application_status: RecruitmentStatus.PENDING,
      });
      expect(application.cv_file).toMatch(/^[0-9a-f-]{36}\.pdf$/);
      expect(listUploads()).toContain(application.cv_file);
      applicationId = application.application_id;
      cvFile = application.cv_file;
    });

    it('rejects a file that is not a PDF by type and extension', async () => {
      const res = await apply(form, {
        content: Buffer.from('hello'),
        name: 'cv.txt',
        type: 'text/plain',
      }).expect(400);
      expect(message(res)).toBe('Only PDF files are allowed');
    });

    it('rejects and removes a renamed file that is not really a PDF', async () => {
      const count = listUploads().length;
      const res = await apply(form, {
        content: Buffer.from('MZ\x90\x00 this is an executable'),
        name: 'cv.pdf',
        type: 'application/pdf',
      }).expect(400);
      expect(message(res)).toBe('The uploaded file is not a valid PDF');
      expect(listUploads()).toHaveLength(count);
    });

    it('requires the CV and the form fields', async () => {
      expect(message(await apply(form).expect(400))).toBe(
        'CV file is required',
      );
      await apply({ ...form, email: 'not-an-email' }, pdf).expect(400);
    });

    // TODO: known bug. Multer stores the upload before the form is validated,
    // so a valid PDF sent with an invalid form stays in uploads/ forever.
    it.failing('does not keep the CV when the form is invalid', async () => {
      const count = listUploads().length;
      await apply({ ...form, email: 'still-not-an-email' }, pdf).expect(400);
      expect(listUploads()).toHaveLength(count);
    });
  });

  describe('HR workflow', () => {
    it('lists the applications', async () => {
      const res = await api.by(org.hr, 'get', '/recruitment').expect(200);
      expect(data<{ total: number }>(res).total).toBeGreaterThanOrEqual(1);
    });

    it('downloads the CV as the original PDF', async () => {
      const res = await api
        .by(org.hr, 'get', `/recruitment/${applicationId}/cv`)
        .buffer(true)
        .parse((response, done) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toBe(
        `attachment; filename="cv-${applicationId}.pdf"`,
      );
      expect((res.body as Buffer).equals(pdfBuffer())).toBe(true);
    });

    it('refuses to skip from pending to accepted', async () => {
      const res = await setStatus(
        applicationId,
        RecruitmentStatus.ACCEPTED,
      ).expect(400);
      expect(message(res)).toBe(
        'An application that is pending can only move to: shortlisted, rejected.',
      );
    });

    it('cannot schedule an interview before shortlisting', async () => {
      await api
        .by(org.hr, 'put', `/recruitment/${applicationId}/interview`)
        .send({ interview_at: new Date(Date.now() + 86_400_000).toISOString() })
        .expect(400);
    });

    it('shortlists and mails the applicant', async () => {
      const res = await setStatus(
        applicationId,
        RecruitmentStatus.SHORTLISTED,
      ).expect(200);
      expect(data(res)).toMatchObject({
        application_status: RecruitmentStatus.SHORTLISTED,
      });
      await settle();
      const mail = ctx.mails.find((m) => m.template === 'application-status');
      expect(mail).toMatchObject({ to: form.email });
      expect(mail?.error).toBeUndefined();
    });

    it('sends interview scheduling to its own endpoint', async () => {
      const res = await setStatus(
        applicationId,
        RecruitmentStatus.INTERVIEW_SCHEDULED,
      ).expect(400);
      expect(message(res)).toContain('interview scheduling endpoint');
    });

    it('refuses an interview time in the past', async () => {
      await api
        .by(org.hr, 'put', `/recruitment/${applicationId}/interview`)
        .send({ interview_at: '2020-01-01T09:00:00Z' })
        .expect(400);
    });

    it('schedules the interview with a meeting room, a mail and an HR notification', async () => {
      const when = new Date(Date.now() + 3 * 86_400_000).toISOString();
      const res = await api
        .by(org.hr, 'put', `/recruitment/${applicationId}/interview`)
        .send({ interview_at: when })
        .expect(200);
      const scheduled = data<Application>(res);
      expect(scheduled.application_status).toBe(
        RecruitmentStatus.INTERVIEW_SCHEDULED,
      );
      expect(scheduled.meeting_url).toMatch(
        new RegExp(
          `^https://meet\\.example\\.test/nexushr-${applicationId}-[0-9a-f]{16}$`,
        ),
      );

      await settle();
      const mail = ctx.mails.find((m) => m.template === 'interview-scheduled');
      expect(mail?.html).toContain(scheduled.meeting_url);
      const notes = await api.by(org.hr, 'get', '/notifications').expect(200);
      expect(
        data<{ data: { type: string }[] }>(notes).data.map((n) => n.type),
      ).toContain(NotificationType.INTERVIEW_SCHEDULED);
    });

    it('keeps the same room when the interview moves', async () => {
      const first = data<Application>(
        await api
          .by(org.hr, 'get', `/recruitment/${applicationId}`)
          .expect(200),
      );
      const res = await api
        .by(org.hr, 'put', `/recruitment/${applicationId}/interview`)
        .send({
          interview_at: new Date(Date.now() + 5 * 86_400_000).toISOString(),
        })
        .expect(200);
      expect(data<Application>(res).meeting_url).toBe(first.meeting_url);
    });

    it('accepts after the interview, then the decision is final', async () => {
      await setStatus(applicationId, RecruitmentStatus.ACCEPTED).expect(200);
      const res = await setStatus(
        applicationId,
        RecruitmentStatus.REJECTED,
      ).expect(400);
      expect(message(res)).toBe(
        'This application is already accepted and cannot change again.',
      );
    });

    it('can reject a new application straight away', async () => {
      const other = data<Application>(
        await apply({ ...form, email: 'second@example.test' }, pdf).expect(201),
      );
      await setStatus(other.application_id, RecruitmentStatus.REJECTED).expect(
        200,
      );
    });

    it('keeps applications away from employees', async () => {
      await api.by(org.employee, 'get', '/recruitment').expect(403);
      await api
        .by(org.employee, 'get', `/recruitment/${applicationId}/cv`)
        .expect(403);
    });

    it('deletes the application and its CV file', async () => {
      await api
        .by(org.hr, 'delete', `/recruitment/${applicationId}`)
        .expect(200);
      expect(listUploads()).not.toContain(cvFile);
      await api.by(org.hr, 'get', `/recruitment/${applicationId}`).expect(404);
    });
  });
});
