import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  CHAT_EVENTS,
  type ChatAccountReadyEvent,
} from '../../common/events/chat-events';
import { RocketChatService } from '../rocketchat/rocketchat.service';
import { ChatbotRocketChatClient } from './chatbot-rocketchat.client';

/**
 * Opens the direct room between an employee and the chatbot as soon as
 * their chat account exists, so they find the assistant in their list. Best
 * effort: never throws and never delays login or employee creation. No
 * message is posted.
 */
@Injectable()
export class ChatbotDirectRoomListener {
  private readonly logger = new Logger(ChatbotDirectRoomListener.name);
  /** Chat users already handled by this process, whatever the outcome. */
  private readonly done = new Set<string>();

  constructor(
    private readonly chat: ChatbotRocketChatClient,
    private readonly rocketChat: RocketChatService,
  ) {}

  @OnEvent(CHAT_EVENTS.ACCOUNT_READY)
  onAccountReady(event: ChatAccountReadyEvent): void {
    // Not awaited: the emitter must not wait for Rocket.Chat.
    void this.ensureDirectRoom(event);
  }

  /** Resolves when done; never rejects. */
  async ensureDirectRoom(event: ChatAccountReadyEvent): Promise<void> {
    try {
      if (!this.chat.isEnabled() || !event?.chatUserId) return;
      if (event.chatUserId === this.chat.chatUserId) return;
      if (this.done.has(event.chatUserId)) return;
      this.done.add(event.chatUserId);

      const username =
        event.username ?? (await this.rocketChat.getUsername(event.chatUserId));
      if (!username) {
        this.logger.warn(
          `User #${event.userId}: chat username not found, no chatbot room opened`,
        );
        return;
      }
      if (!(await this.chat.createDirectRoom(username))) {
        this.logger.warn(
          `User #${event.userId}: Rocket.Chat refused to open the chatbot room (check the permissions of the chatbot account)`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `User #${event?.userId}: opening the chatbot room failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }
}
