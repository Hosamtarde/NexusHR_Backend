import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  CHAT_EVENTS,
  type ChatAccountReadyEvent,
} from '../../common/events/chat-events';
import { RocketChatService } from '../rocketchat/rocketchat.service';
import { ChatbotRocketChatClient } from './chatbot-rocketchat.client';

/**
 * The first messages in a new chatbot room, English then Arabic. Rocket.Chat
 * hides an empty direct room, so without them the employee would not see the
 * chatbot in their list. Each language is its own message because
 * Rocket.Chat picks a message's text direction from its first letter. The
 * Arabic text is written as escapes because the repository is English only.
 */
export const WELCOME_MESSAGES: readonly string[] = [
  'Hi! I am the NexusHR assistant. Ask me about your leave balance, requests, tasks, attendance or payslips.',
  '\u0645\u0631\u062D\u0628\u064B\u0627! \u0623\u0646\u0627 \u0645\u0633\u0627\u0639\u062F NexusHR. \u0627\u0633\u0623\u0644\u0646\u064A \u0639\u0646 \u0631\u0635\u064A\u062F \u0625\u062C\u0627\u0632\u0627\u062A\u0643 \u0648\u0637\u0644\u0628\u0627\u062A\u0643 \u0648\u0645\u0647\u0627\u0645\u0643 \u0648\u062D\u0636\u0648\u0631\u0643 \u0648\u0642\u0633\u0627\u0626\u0645 \u0631\u0648\u0627\u062A\u0628\u0643.',
];

/**
 * Opens the direct room between an employee and the chatbot as soon as
 * their chat account exists, so they find the assistant in their list, and
 * posts the welcome messages when the room has no message yet. Best effort:
 * never throws and never delays login or employee creation.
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
      const roomId = await this.chat.createDirectRoom(username);
      if (!roomId) {
        this.logger.warn(
          `User #${event.userId}: Rocket.Chat refused to open the chatbot room (check the permissions of the chatbot account)`,
        );
        return;
      }
      // Only a room without any message gets the welcome, so it is never
      // posted twice, even after a restart.
      if (!(await this.chat.isRoomEmpty(roomId))) return;
      // In order; stop at the first failure so a later language is never
      // posted on its own.
      for (const message of WELCOME_MESSAGES) {
        if (!(await this.chat.postMessage(roomId, message))) {
          this.logger.warn(
            `User #${event.userId}: the chatbot welcome message was not posted`,
          );
          return;
        }
      }
    } catch (error) {
      this.logger.warn(
        `User #${event?.userId}: opening the chatbot room failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }
}
