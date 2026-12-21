import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Role } from '../../common/enums/enums';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { UserEntity } from '../users/user.entity';
import { ChatbotRocketChatClient } from './chatbot-rocketchat.client';
import { ChatbotService } from './chatbot.service';
import { MAX_MESSAGE_LENGTH } from './dto/send-message.dto';
import { ModelUnavailableError } from './gemini.client';
import {
  KeyedLock,
  RecentIds,
  secretMatches,
  SlidingWindowLimiter,
} from './webhook-guards';
import { detectLanguage, type ReplyLanguage } from './reply-language';
import { parseWebhookPayload, WebhookPayload } from './webhook-payload';

/** Lifetime of the token minted for one question: enough for its tool calls. */
export const WEBHOOK_TOKEN_EXPIRES_IN = '2m';
const DEDUPE_TTL_MS = 5 * 60 * 1000;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 1000;

export type WebhookReplyKey =
  'NOT_LINKED' | 'TOO_MANY' | 'STILL_WORKING' | 'TOO_LONG' | 'BUSY' | 'FAILED';

/**
 * The fixed replies, in each language. The Arabic texts are written as
 * escapes because the repository is English only.
 */
export const WEBHOOK_REPLIES: Record<
  ReplyLanguage,
  Record<WebhookReplyKey, string>
> = {
  en: {
    NOT_LINKED:
      'Your chat account is not linked to a NexusHR account. Please contact HR.',
    TOO_MANY:
      'You are sending too many messages. Please try again in a minute.',
    STILL_WORKING:
      'I am still working on your previous question. Please wait for the answer.',
    TOO_LONG: `Your message is too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`,
    BUSY: 'The assistant is busy, please try again in a minute.',
    FAILED: 'Sorry, something went wrong. Please try again later.',
  },
  ar: {
    NOT_LINKED:
      '\u062D\u0633\u0627\u0628\u0643 \u0641\u064A \u0627\u0644\u062F\u0631\u062F\u0634\u0629 \u063A\u064A\u0631 \u0645\u0631\u0628\u0648\u0637 \u0628\u062D\u0633\u0627\u0628 NexusHR. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0627\u0644\u0645\u0648\u0627\u0631\u062F \u0627\u0644\u0628\u0634\u0631\u064A\u0629.',
    TOO_MANY:
      '\u0623\u0646\u062A \u062A\u0631\u0633\u0644 \u0631\u0633\u0627\u0626\u0644 \u0643\u062B\u064A\u0631\u0629. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629.',
    STILL_WORKING:
      '\u0645\u0627 \u0632\u0644\u062A \u0623\u0639\u0645\u0644 \u0639\u0644\u0649 \u0633\u0624\u0627\u0644\u0643 \u0627\u0644\u0633\u0627\u0628\u0642. \u064A\u0631\u062C\u0649 \u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0644\u0625\u062C\u0627\u0628\u0629.',
    TOO_LONG: `\u0631\u0633\u0627\u0644\u062A\u0643 \u0637\u0648\u064A\u0644\u0629 \u062C\u062F\u064B\u0627. \u064A\u0631\u062C\u0649 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0642\u0644 \u0645\u0646 ${MAX_MESSAGE_LENGTH} \u062D\u0631\u0641.`,
    BUSY: '\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0645\u0634\u063A\u0648\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629.',
    FAILED:
      '\u0639\u0630\u0631\u064B\u0627\u060C \u062D\u062F\u062B \u062E\u0637\u0623 \u0645\u0627. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0644\u0627\u062D\u0642\u064B\u0627.',
  },
};

/** The fixed reply for this key, in the language of the message. */
export function webhookReply(
  key: WebhookReplyKey,
  messageText: string,
): string {
  return WEBHOOK_REPLIES[detectLanguage(messageText)][key];
}

export type WebhookOutcome = 'accepted' | 'ignored';

/**
 * Handles the messages that Rocket.Chat sends to the "chatbot" account
 * through an outgoing webhook. The caller is answered at once; the question
 * is answered in the background, as the employee who sent it.
 */
@Injectable()
export class ChatbotWebhookService {
  private readonly logger = new Logger(ChatbotWebhookService.name);
  private readonly handled = new RecentIds(DEDUPE_TTL_MS);
  private readonly limiter = new SlidingWindowLimiter(
    RATE_LIMIT,
    RATE_WINDOW_MS,
  );
  /** Chat users already told about the limit in the current window. */
  private readonly warnedAboutLimit = new RecentIds(RATE_WINDOW_MS);
  private readonly running = new KeyedLock();
  /** Chat users already told that their running question is not done yet. */
  private readonly toldStillWorking = new Set<string>();
  /** The background jobs still running; the tests wait for them. */
  readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    private readonly chatbot: ChatbotService,
    private readonly chat: ChatbotRocketChatClient,
  ) {}

  /**
   * Checks the secret and the body, then starts the work without waiting for
   * it. Throws 503 when the webhook is not set up, 401 for a wrong secret and
   * 400 for a body without the required fields.
   */
  receive(body: unknown): { status: WebhookOutcome } {
    // Read on every call, so the setting can be changed without a restart.
    const secret = this.config.get<string>('CHATBOT_WEBHOOK_TOKEN') ?? '';
    if (!secret) {
      throw new ServiceUnavailableException('The chatbot webhook is disabled');
    }
    const token = (body as { token?: unknown } | null)?.token;
    if (!secretMatches(secret, token)) {
      throw new UnauthorizedException();
    }

    const parsed = parseWebhookPayload(body);
    if (!parsed.ok) {
      throw new BadRequestException(
        `Missing fields: ${parsed.missing.join(', ')}`,
      );
    }

    const payload = parsed.payload;
    if (this.shouldIgnore(payload)) return { status: 'ignored' };

    const job = this.process(payload)
      .catch((error: unknown) => {
        // process() catches everything; this is the last safety net.
        this.logger.error(
          `Chatbot webhook job failed: ${error instanceof Error ? error.name : 'unknown error'}`,
        );
      })
      .finally(() => this.pending.delete(job));
    this.pending.add(job);
    return { status: 'accepted' };
  }

  private shouldIgnore(payload: WebhookPayload): boolean {
    const botId = this.config.get<string>('CHATBOT_ROCKETCHAT_USER_ID') ?? '';
    if (payload.bot) return true;
    if (botId && payload.userId === botId) return true;
    if (!payload.text) return true;
    if (payload.messageId && !this.handled.firstTime(payload.messageId)) {
      return true;
    }
    return false;
  }

  private async process(payload: WebhookPayload): Promise<void> {
    const started = Date.now();
    const chatUser = payload.userId;

    if (!this.limiter.allow(chatUser)) {
      this.logger.warn(`Chat user ${chatUser}: rate limited`);
      if (this.warnedAboutLimit.firstTime(chatUser)) {
        await this.postReply(payload, 'TOO_MANY');
      }
      return;
    }
    if (!this.running.tryAcquire(chatUser)) {
      // One notice per running question; later messages are dropped quietly.
      if (this.toldStillWorking.has(chatUser)) return;
      this.toldStillWorking.add(chatUser);
      this.logger.log(`Chat user ${chatUser}: previous question still running`);
      await this.postReply(payload, 'STILL_WORKING');
      return;
    }

    try {
      const user = await this.findUser(chatUser);
      if (!user) {
        this.logger.warn(`Chat user ${chatUser}: no active linked account`);
        await this.postReply(payload, 'NOT_LINKED');
        return;
      }
      if (payload.text.length > MAX_MESSAGE_LENGTH) {
        this.logger.log(`User #${user.user_id}: message too long`);
        await this.postReply(payload, 'TOO_LONG');
        return;
      }

      const tools: string[] = [];
      let outcome = 'answered';
      let text: string;
      try {
        const authorization = await this.authorizationFor(user);
        ({ reply: text } = await this.chatbot.reply(
          payload.text,
          user,
          authorization,
          tools,
        ));
      } catch (error) {
        const busy = this.isBusy(error);
        outcome = busy ? 'busy' : 'failed';
        text = webhookReply(busy ? 'BUSY' : 'FAILED', payload.text);
        if (!busy) {
          this.logger.error(
            `User #${user.user_id}: chatbot error ${error instanceof Error ? error.name : 'unknown'}`,
          );
        }
      }

      const posted = await this.post(payload, text);
      this.logger.log(
        `User #${user.user_id}: ${outcome}${posted ? '' : ' (reply not posted)'}, tools [${tools.join(', ')}], ${Date.now() - started} ms`,
      );
    } catch (error) {
      this.logger.error(
        `Chat user ${chatUser}: webhook processing failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
      await this.postReply(payload, 'FAILED');
    } finally {
      this.running.release(chatUser);
      this.toldStillWorking.delete(chatUser);
    }
  }

  /** The active NexusHR user linked to this Rocket.Chat account, if any. */
  private async findUser(
    chatUserId: string,
  ): Promise<AuthenticatedUser | null> {
    const user = await this.dataSource.getRepository(UserEntity).findOne({
      select: { user_id: true, email: true, role: true, status: true },
      where: { chat_user_id: chatUserId, status: true },
    });
    if (!user) return null;
    return { user_id: user.user_id, email: user.email, role: user.role };
  }

  /**
   * A short-lived access token with the same claims as one from login, so
   * the tools call the API with exactly the user's rights. The role comes
   * from the database. No refresh token is issued.
   */
  async authorizationFor(user: {
    user_id: number;
    email: string;
    role: Role;
  }): Promise<string> {
    const token = await this.jwt.signAsync(
      {
        sub: user.user_id,
        email: user.email,
        role: user.role,
        jti: randomUUID(),
      },
      { expiresIn: WEBHOOK_TOKEN_EXPIRES_IN },
    );
    return `Bearer ${token}`;
  }

  private isBusy(error: unknown): boolean {
    return (
      error instanceof ModelUnavailableError ||
      (error instanceof HttpException &&
        error.getStatus() === Number(HttpStatus.SERVICE_UNAVAILABLE))
    );
  }

  /** Posts a fixed reply in the language of the message. */
  private postReply(
    payload: WebhookPayload,
    key: WebhookReplyKey,
  ): Promise<boolean> {
    return this.post(payload, webhookReply(key, payload.text));
  }

  private post(payload: WebhookPayload, text: string): Promise<boolean> {
    return this.chat.postMessage(payload.channelId, text);
  }
}
