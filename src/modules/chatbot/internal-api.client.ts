import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server } from 'http';

const TIMEOUT_MS = 10000;

export type ApiResult = { ok: true; data: unknown } | { ok: false };

/**
 * Calls the routes of this same server with the token of the signed-in user,
 * so the guards and the rules of each route apply to the chatbot as they do
 * to the website.
 */
@Injectable()
export class InternalApiClient {
  private readonly logger = new Logger(InternalApiClient.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  async get(path: string, authorization: string): Promise<ApiResult> {
    let response: Response;
    let body: { data?: unknown };
    try {
      response = await fetch(`${this.baseUrl()}${path}`, {
        headers: { authorization },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = (await response.json()) as { data?: unknown };
    } catch (error) {
      this.logger.error(`GET ${path} failed: ${(error as Error).message}`);
      return { ok: false };
    }

    if (response.status === 401) {
      throw new UnauthorizedException('Your session has expired');
    }
    if (!response.ok) {
      this.logger.warn(`GET ${path} answered ${response.status}`);
      return { ok: false };
    }
    return { ok: true, data: body.data };
  }

  private baseUrl(): string {
    const server = this.adapterHost.httpAdapter.getHttpServer() as Server;
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new ServiceUnavailableException('The server is not ready');
    }
    return `http://127.0.0.1:${address.port}`;
  }
}
