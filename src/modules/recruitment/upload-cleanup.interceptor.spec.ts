import { BadRequestException } from '@nestjs/common';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { lastValueFrom, of, throwError } from 'rxjs';
import { UploadCleanupInterceptor } from './upload-cleanup.interceptor';
import { httpContext } from '../../../test/support/unit';

describe('UploadCleanupInterceptor', () => {
  const interceptor = new UploadCleanupInterceptor();
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hrms-cleanup-'));
    path = join(dir, 'cv.pdf');
    writeFileSync(path, '%PDF-1.4');
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('removes the uploaded file and rethrows the error when the request fails', async () => {
    const error = new BadRequestException('email must be an email');
    await expect(
      lastValueFrom(
        interceptor.intercept(httpContext({ file: { path } }), {
          handle: () => throwError(() => error),
        }),
      ),
    ).rejects.toBe(error);
    expect(existsSync(path)).toBe(false);
  });

  it('keeps the file when the request succeeds', async () => {
    await lastValueFrom(
      interceptor.intercept(httpContext({ file: { path } }), {
        handle: () => of({ application_id: 1 }),
      }),
    );
    expect(existsSync(path)).toBe(true);
  });

  it('still rethrows when there was no file or it is already gone', async () => {
    const error = new BadRequestException('CV file is required');
    await expect(
      lastValueFrom(
        interceptor.intercept(httpContext({}), {
          handle: () => throwError(() => error),
        }),
      ),
    ).rejects.toBe(error);
    rmSync(path);
    await expect(
      lastValueFrom(
        interceptor.intercept(httpContext({ file: { path } }), {
          handle: () => throwError(() => error),
        }),
      ),
    ).rejects.toBe(error);
  });
});
