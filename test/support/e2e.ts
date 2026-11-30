import request from 'supertest';
import type { Response, Test } from 'supertest';
import type { App } from 'supertest/types';
import { E2eContext } from './app-factory';
import { SeededUser, TEST_PASSWORD } from './factories';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface LoginResult {
  access_token: string;
  refresh_token: string;
  chat: unknown;
  user: { user_id: number; role: string; email: string };
}

/** Thin supertest wrapper bound to one running app. */
export class Api {
  private readonly tokens = new Map<number, string>();

  constructor(private readonly ctx: E2eContext) {}

  call(method: Method, path: string, token?: string): Test {
    const server = this.ctx.app.getHttpServer() as App;
    const req = request(server)[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  async login(email: string, password = TEST_PASSWORD): Promise<LoginResult> {
    const res = await this.call('post', '/auth/login').send({
      email,
      password,
    });
    if (res.status !== 200) {
      throw new Error(
        `login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`,
      );
    }
    return data<LoginResult>(res);
  }

  /** Access token for a seeded user, logged in through the API once. */
  async token(user: SeededUser): Promise<string> {
    const cached = this.tokens.get(user.user_id);
    if (cached) return cached;
    const { access_token } = await this.login(user.email);
    this.tokens.set(user.user_id, access_token);
    return access_token;
  }

  /** Drops the cached tokens, e.g. after moving a fake clock. */
  forget(): void {
    this.tokens.clear();
  }

  /** Logs the users in once so that by() can be used synchronously. */
  async prepare(...users: SeededUser[]): Promise<void> {
    for (const user of users) {
      await this.token(user);
    }
  }

  /** A request as a prepared user; chain .send() and .expect() on it. */
  by(user: SeededUser, method: Method, path: string): Test {
    const token = this.tokens.get(user.user_id);
    if (!token) {
      throw new Error(`call api.prepare() for ${user.email} first`);
    }
    return this.call(method, path, token);
  }

  /** Sends a body-less request as the user and returns the response. */
  async as(user: SeededUser, method: Method, path: string): Promise<Response> {
    const token = await this.token(user);
    return this.call(method, path, token);
  }
}

/** The `data` of the { success, data, timestamp } wrapper. */
export function data<T = Record<string, unknown>>(res: Response): T {
  const body = res.body as { success?: boolean; data?: T };
  if (body.success !== true) {
    throw new Error(
      `not a success response: ${res.status} ${JSON.stringify(res.body)}`,
    );
  }
  return body.data as T;
}

/** The message of an error response produced by HttpExceptionFilter. */
export function message(res: Response): string {
  const body = res.body as { message?: string | string[] };
  return Array.isArray(body.message)
    ? body.message.join(' | ')
    : String(body.message);
}

/** A minimal but real PDF file. */
export function pdfBuffer(): Buffer {
  return Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
      '2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  );
}
