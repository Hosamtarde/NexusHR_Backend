import { NotFoundException, StreamableFile } from '@nestjs/common';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  promises as fsp,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { RecruitmentController } from './recruitment.controller';

describe('RecruitmentController files', () => {
  let dir: string;
  let applied: { dto: unknown; file: string }[];
  let application: Record<string, unknown>;
  let controller: RecruitmentController;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hrms-upload-'));
    mkdirSync(join(dir, 'uploads'));
    jest.spyOn(process, 'cwd').mockReturnValue(dir);
    applied = [];
    application = { application_id: 6, cv_file: 'cv-6.pdf' };
    const service = {
      apply: (dto: unknown, file: string) => {
        applied.push({ dto, file });
        return Promise.resolve({ application_id: 6 });
      },
      findOne: () => Promise.resolve(application),
    };
    controller = new RecruitmentController(service as never);
  });

  // Every file operation of a test is awaited inside the test, so nothing is
  // still writing or reading when the folder goes. A failed removal must not
  // surface after the test ended.
  afterEach(async () => {
    jest.restoreAllMocks();
    await fsp
      .rm(dir, { recursive: true, force: true, maxRetries: 3 })
      .catch(() => undefined);
  });

  const upload = (name: string, content: string) => {
    const path = join(dir, 'uploads', name);
    writeFileSync(path, content);
    return { path, filename: name } as Express.Multer.File;
  };

  const dto = {
    applicant_name: 'Lina',
    email: 'lina@example.test',
    applied_position: 'QA',
  };

  describe('apply', () => {
    it('requires a CV file', async () => {
      await expect(
        controller.apply(dto, undefined as unknown as Express.Multer.File),
      ).rejects.toThrow('CV file is required');
    });

    it('accepts a file that starts with the PDF signature', async () => {
      const file = upload('ok.pdf', '%PDF-1.7\n...');
      await controller.apply(dto, file);
      expect(applied).toEqual([{ dto, file: 'ok.pdf' }]);
    });

    it('rejects and deletes a renamed non-PDF file', async () => {
      const file = upload('fake.pdf', 'plain text, not a PDF');
      await expect(controller.apply(dto, file)).rejects.toThrow(
        'The uploaded file is not a valid PDF',
      );
      expect(existsSync(file.path)).toBe(false);
      expect(applied).toEqual([]);
    });

    it('rejects an empty file', async () => {
      const file = upload('empty.pdf', '');
      await expect(controller.apply(dto, file)).rejects.toThrow(
        'not a valid PDF',
      );
    });
  });

  describe('downloadCv', () => {
    it('streams the stored PDF as an attachment', async () => {
      writeFileSync(join(dir, 'uploads', 'cv-6.pdf'), '%PDF-1.4');
      const file = await controller.downloadCv(6);
      expect(file).toBeInstanceOf(StreamableFile);
      expect(file.getHeaders()).toMatchObject({
        type: 'application/pdf',
        disposition: 'attachment; filename="cv-6.pdf"',
      });
      // Read the stream to the end so it is closed before the folder is
      // removed; an unread stream would open the file after the test ended.
      const chunks: Buffer[] = [];
      for await (const chunk of file.getStream()) {
        chunks.push(chunk as Buffer);
      }
      expect(Buffer.concat(chunks).toString()).toBe('%PDF-1.4');
    });

    it('returns 404 when the file is missing from storage', async () => {
      await expect(controller.downloadCv(6)).rejects.toThrow(
        'The CV file is missing from storage',
      );
    });

    it('returns 404 when the application has no file', async () => {
      application.cv_file = null;
      await expect(controller.downloadCv(6)).rejects.toThrow(NotFoundException);
    });

    it('only serves files from the uploads folder', async () => {
      writeFileSync(join(dir, 'secret.pdf'), '%PDF-secret');
      application.cv_file = '../secret.pdf';
      await expect(controller.downloadCv(6)).rejects.toThrow(
        'The CV file is missing from storage',
      );
    });
  });
});
