import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { promises as fsp } from 'fs';
import { from, Observable, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';

/**
 * Placed after FileInterceptor: multer has already written the upload to
 * disk, and the body is validated afterwards. When anything after the upload
 * fails (validation, the PDF check, the database), the saved file is removed
 * so no orphan stays in uploads/. The original error is rethrown.
 */
@Injectable()
export class UploadCleanupInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<{ file?: { path?: string } }>();

    return next.handle().pipe(
      catchError((error: unknown) => {
        const path = request.file?.path;
        const removed = path
          ? fsp.unlink(path).catch(() => undefined)
          : Promise.resolve();
        return from(removed).pipe(mergeMap(() => throwError(() => error)));
      }),
    );
  }
}
