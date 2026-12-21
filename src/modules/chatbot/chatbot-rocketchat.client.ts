import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const MAX_CHAT_TEXT = 4000;
const TIMEOUT_MS = 5000;

/** The parts of a Rocket.Chat answer this client reads. */
interface RocketChatAnswer {
  success?: boolean;
  error?: unknown;
  errorType?: unknown;
  room?: { _id?: unknown };
  messages?: unknown;
}

/**
 * Talks to Rocket.Chat as the "chatbot" account. It is separate from
 * RocketChatService, which acts as the notification bot "nexa". Never throws:
 * a failure is logged (without credentials) and reported as false or null.
 */
@Injectable()
export class ChatbotRocketChatClient {
  private readonly logger = new Logger(ChatbotRocketChatClient.name);
  private readonly baseUrl: string;
  private readonly userId: string;
  private readonly token: string;

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('ROCKETCHAT_URL') ?? '').replace(
      /\/+$/,
      '',
    );
    this.userId = config.get<string>('CHATBOT_ROCKETCHAT_USER_ID') ?? '';
    this.token = config.get<string>('CHATBOT_ROCKETCHAT_TOKEN') ?? '';
    if (!this.isEnabled()) {
      this.logger.warn(
        'Chatbot Rocket.Chat credentials are missing, chatbot replies are disabled',
      );
    }
  }

  isEnabled(): boolean {
    return Boolean(this.baseUrl && this.userId && this.token);
  }

  /** The Rocket.Chat id of the chatbot account (empty when not set). */
  get chatUserId(): string {
    return this.userId;
  }

  async postMessage(roomId: string, text: string): Promise<boolean> {
    const answer = await this.postJson('chat.postMessage', {
      roomId,
      text: text.slice(0, MAX_CHAT_TEXT),
    });
    return answer !== null;
  }

  /**
   * Opens (or finds) the direct room between the chatbot and this user.
   * Returns the room id, or null on any failure.
   */
  async createDirectRoom(username: string): Promise<string | null> {
    const answer = await this.postJson('im.create', { username });
    const roomId = answer?.room?._id;
    if (typeof roomId === 'string' && roomId) return roomId;
    if (answer) {
      this.logger.warn(
        'Rocket.Chat im.create as the chatbot returned no room id',
      );
    }
    return null;
  }

  /**
   * True only when Rocket.Chat confirms that the direct room has no message
   * yet. Any failure counts as "not empty".
   */
  async isRoomEmpty(roomId: string): Promise<boolean> {
    const answer = await this.getJson(
      `im.history?${new URLSearchParams({ roomId, count: '1' }).toString()}`,
    );
    return Array.isArray(answer?.messages) && answer.messages.length === 0;
  }

  private postJson(
    path: string,
    body: Record<string, unknown>,
  ): Promise<RocketChatAnswer | null> {
    return this.send(path, 'POST', body);
  }

  private getJson(path: string): Promise<RocketChatAnswer | null> {
    return this.send(path, 'GET');
  }

  /** The parsed answer of a successful call, or null; never throws. */
  private async send(
    path: string,
    method: 'GET' | 'POST',
    body?: Record<string, unknown>,
  ): Promise<RocketChatAnswer | null> {
    if (!this.isEnabled()) return null;
    // The query string is left out of the logs.
    const endpoint = path.split('?')[0];
    try {
      const headers: Record<string, string> = {
        'X-User-Id': this.userId,
        'X-Auth-Token': this.token,
      };
      if (body) headers['Content-Type'] = 'application/json';
      const response = await fetch(`${this.baseUrl}/api/v1/${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as RocketChatAnswer | null;
      if (response.ok && payload?.success !== false) return payload ?? {};

      const reason = [payload?.errorType, payload?.error]
        .filter((part) => typeof part === 'string')
        .join(': ')
        .slice(0, 200);
      this.logger.warn(
        `Rocket.Chat ${endpoint} as the chatbot failed with status ${response.status}${reason ? ` (${reason})` : ''}`,
      );
      return null;
    } catch (error) {
      this.logger.warn(
        `Rocket.Chat ${endpoint} as the chatbot could not be reached: ${
          error instanceof Error ? error.name : 'unknown error'
        }`,
      );
      return null;
    }
  }
}
