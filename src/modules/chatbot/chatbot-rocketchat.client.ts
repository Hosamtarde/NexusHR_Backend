import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const MAX_CHAT_TEXT = 4000;
const TIMEOUT_MS = 5000;

/**
 * Talks to Rocket.Chat as the "chatbot" account. It is separate from
 * RocketChatService, which acts as the notification bot "nexa". Never throws:
 * a failure is logged (without credentials) and reported as false.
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
    return this.post('chat.postMessage', {
      roomId,
      text: text.slice(0, MAX_CHAT_TEXT),
    });
  }

  /** Opens (or finds) the direct room between the chatbot and this user. */
  async createDirectRoom(username: string): Promise<boolean> {
    return this.post('im.create', { username });
  }

  private async post(
    path: string,
    body: Record<string, unknown>,
  ): Promise<boolean> {
    if (!this.isEnabled()) return false;
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': this.userId,
          'X-Auth-Token': this.token,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: unknown;
        errorType?: unknown;
      } | null;
      if (response.ok && payload?.success !== false) return true;

      const reason = [payload?.errorType, payload?.error]
        .filter((part) => typeof part === 'string')
        .join(': ')
        .slice(0, 200);
      this.logger.warn(
        `Rocket.Chat ${path} as the chatbot failed with status ${response.status}${reason ? ` (${reason})` : ''}`,
      );
      return false;
    } catch (error) {
      this.logger.warn(
        `Rocket.Chat ${path} as the chatbot could not be reached: ${
          error instanceof Error ? error.name : 'unknown error'
        }`,
      );
      return false;
    }
  }
}
