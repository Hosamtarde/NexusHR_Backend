import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { STATUS_CODES } from 'http';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Errors raised before a handler runs (body-parser: entity.too.large,
    // invalid JSON) are not HttpExceptions but carry their own 4xx status.
    const clientStatus =
      exception instanceof HttpException
        ? null
        : this.clientErrorStatus(exception);

    const status: HttpStatus =
      exception instanceof HttpException
        ? exception.getStatus()
        : (clientStatus ?? HttpStatus.INTERNAL_SERVER_ERROR);

    const exceptionResponse: unknown =
      exception instanceof HttpException ? exception.getResponse() : null;

    const message =
      clientStatus !== null
        ? (STATUS_CODES[clientStatus] ?? 'Bad Request')
        : this.extractMessage(exceptionResponse, exception);

    if (clientStatus !== null) {
      this.logger.warn(
        `${request.method} ${request.url} - ${clientStatus} ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
      );
    } else if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method} ${request.url} - ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  /** The 4xx status a non-HttpException error carries, if any. */
  private clientErrorStatus(exception: unknown): number | null {
    if (exception === null || typeof exception !== 'object') {
      return null;
    }
    const { status, statusCode } = exception as {
      status?: unknown;
      statusCode?: unknown;
    };
    const value = typeof status === 'number' ? status : statusCode;
    return typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 400 &&
      value < 500
      ? value
      : null;
  }

  private extractMessage(
    exceptionResponse: unknown,
    exception: unknown,
  ): string | string[] {
    if (
      exceptionResponse !== null &&
      typeof exceptionResponse === 'object' &&
      'message' in exceptionResponse
    ) {
      const raw: unknown = exceptionResponse.message;
      if (typeof raw === 'string') {
        return raw;
      }
      if (Array.isArray(raw)) {
        return (raw as unknown[]).filter(
          (item): item is string => typeof item === 'string',
        );
      }
    }
    if (exception instanceof HttpException) {
      return exception.message;
    }
    return 'Internal server error';
  }
}
