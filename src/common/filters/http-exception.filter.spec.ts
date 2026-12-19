import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  let sent: { status?: number; body?: Record<string, unknown> };

  const host = (url = '/employees/9', method = 'GET'): ArgumentsHost => {
    sent = {};
    const response = {
      status: (code: number) => {
        sent.status = code;
        return response;
      },
      json: (body: Record<string, unknown>) => {
        sent.body = body;
      },
    };
    return {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ url, method }),
      }),
    } as unknown as ArgumentsHost;
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  /** The shape of the errors body-parser raises before any handler runs. */
  const parserError = (
    message: string,
    fields: Record<string, unknown>,
  ): Error => Object.assign(new Error(message), fields);

  afterEach(() => jest.restoreAllMocks());

  it('keeps the status and message of an HttpException', () => {
    filter.catch(new NotFoundException('Employee #9 not found'), host());

    expect(sent.status).toBe(404);
    expect(sent.body).toMatchObject({
      statusCode: 404,
      message: 'Employee #9 not found',
      path: '/employees/9',
    });
    expect(typeof sent.body?.timestamp).toBe('string');
  });

  it('returns the validation messages as a list', () => {
    filter.catch(
      new BadRequestException(['email must be an email', 'password too short']),
      host('/auth/login', 'POST'),
    );

    expect(sent.status).toBe(400);
    expect(sent.body?.message).toEqual([
      'email must be an email',
      'password too short',
    ]);
  });

  it('drops non-string items from a message list', () => {
    filter.catch(
      new HttpException({ message: ['ok', 42, { a: 1 }] }, 422),
      host(),
    );
    expect(sent.body?.message).toEqual(['ok']);
  });

  it('uses the exception message when the response has none', () => {
    filter.catch(new HttpException({ error: 'x' }, 409), host());
    expect(sent.status).toBe(409);
    expect(typeof sent.body?.message).toBe('string');
  });

  it('turns unknown errors into a 500 without leaking details, and logs them', () => {
    const logged = jest.spyOn(Logger.prototype, 'error');

    filter.catch(new Error('ER_DUP_ENTRY secret table detail'), host());

    expect(sent.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(sent.body?.message).toBe('Internal server error');
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('ER_DUP_ENTRY'),
      expect.any(String),
    );
  });

  it('answers an oversized body with 413 and logs a warning, not an error', () => {
    const warned = jest.spyOn(Logger.prototype, 'warn');
    const logged = jest.spyOn(Logger.prototype, 'error');

    filter.catch(
      parserError('request entity too large', {
        type: 'entity.too.large',
        status: 413,
        statusCode: 413,
        expose: true,
        limit: 102400,
        length: 204900,
      }),
      host('/auth/login', 'POST'),
    );

    expect(sent.status).toBe(413);
    expect(sent.body).toMatchObject({
      statusCode: 413,
      message: 'Payload Too Large',
      path: '/auth/login',
    });
    expect(warned).toHaveBeenCalledWith(
      expect.stringContaining('POST /auth/login - 413'),
    );
    expect(logged).not.toHaveBeenCalled();
  });

  it('answers invalid JSON with 400 and a generic message', () => {
    filter.catch(
      parserError('Unexpected end of JSON input at position 31 in {"a":', {
        type: 'entity.parse.failed',
        status: 400,
        body: '{"email": "a@b.c", "password": ',
      }),
      host('/auth/login', 'POST'),
    );

    expect(sent.status).toBe(400);
    expect(sent.body?.message).toBe('Bad Request');
    expect(JSON.stringify(sent.body)).not.toMatch(/JSON input|password|at /);
  });

  it('reads statusCode when there is no status', () => {
    filter.catch(
      parserError('unsupported charset', { statusCode: 415 }),
      host(),
    );
    expect(sent.status).toBe(415);
    expect(sent.body?.message).toBe('Unsupported Media Type');
  });

  it('keeps a 500 and the error log for a non-HttpException with a 5xx or invalid status', () => {
    const logged = jest.spyOn(Logger.prototype, 'error');
    for (const fields of [
      { status: 503 },
      { status: '413' },
      { status: 413.5 },
      { statusCode: 302 },
    ]) {
      filter.catch(parserError('backend detail', fields), host());
      expect(sent.status).toBe(500);
      expect(sent.body?.message).toBe('Internal server error');
    }
    expect(logged).toHaveBeenCalledTimes(4);
  });

  it('handles thrown non-Error values', () => {
    filter.catch('plain string', host());
    expect(sent.status).toBe(500);
    expect(sent.body?.message).toBe('Internal server error');
  });
});
