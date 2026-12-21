import { BadRequestException, NestInterceptor } from '@nestjs/common';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { RecruitmentController } from '../../src/modules/recruitment/recruitment.controller';

/**
 * The multer rules of POST /recruitment/apply: the file filter and the stored
 * file name. They are read from the interceptor that Nest builds for the
 * route, so the test runs the exact options the controller declares.
 */
type Callback = (error: Error | null, value?: unknown) => void;

interface MulterLike {
  fileFilter: (req: unknown, file: unknown, cb: Callback) => void;
  limits: { fileSize?: number };
  storage: { getFilename: (req: unknown, file: unknown, cb: Callback) => void };
}

function uploadRules(): MulterLike {
  const interceptors = Reflect.getMetadata(
    INTERCEPTORS_METADATA,
    // eslint-disable-next-line @typescript-eslint/unbound-method
    RecruitmentController.prototype.apply,
  ) as (new (options?: object) => NestInterceptor)[];
  const fileInterceptor = new interceptors[0]({});
  return (fileInterceptor as unknown as { multer: MulterLike }).multer;
}

function filter(file: { mimetype: string; originalname: string }) {
  let result: { error: Error | null; accepted: unknown } | undefined;
  uploadRules().fileFilter({}, file, (error, accepted) => {
    result = { error, accepted };
  });
  return result!;
}

function storedName(originalname: string): string {
  let name = '';
  uploadRules().storage.getFilename(
    {},
    { originalname, mimetype: 'application/pdf' },
    (error, value) => {
      if (error) throw error;
      name = value as string;
    },
  );
  return name;
}

describe('Recruitment CV upload rules', () => {
  describe('file filter', () => {
    it('accepts a PDF by type and extension', () => {
      expect(
        filter({ mimetype: 'application/pdf', originalname: 'cv.pdf' }),
      ).toEqual({ error: null, accepted: true });
    });

    it('accepts the extension in any letter case', () => {
      expect(
        filter({ mimetype: 'application/pdf', originalname: 'CV.PDF' })
          .accepted,
      ).toBe(true);
    });

    it.each([
      ['a Word file', 'application/msword', 'cv.doc'],
      ['a PDF type with another extension', 'application/pdf', 'cv.exe'],
      ['a PDF extension with another type', 'text/html', 'cv.pdf'],
      ['a double extension', 'application/pdf', 'cv.pdf.exe'],
    ])('rejects %s with a 400', (_label, mimetype, originalname) => {
      const { error, accepted } = filter({ mimetype, originalname });
      expect(accepted).toBe(false);
      expect(error).toBeInstanceOf(BadRequestException);
      expect(error!.message).toBe('Only PDF files are allowed');
    });
  });

  describe('stored file name', () => {
    it('is a random UUID with a .pdf extension', () => {
      expect(storedName('my cv.pdf')).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/,
      );
    });

    it('never reuses any part of the name sent by the client', () => {
      const name = storedName('../../etc/passwd.pdf');
      expect(name).not.toContain('..');
      expect(name).not.toContain('/');
      expect(name).not.toContain('passwd');
    });

    it('gives two uploads with the same name two different files', () => {
      expect(storedName('cv.pdf')).not.toBe(storedName('cv.pdf'));
    });
  });

  it('limits a CV to 5 MB', () => {
    expect(uploadRules().limits.fileSize).toBe(5 * 1024 * 1024);
  });
});
