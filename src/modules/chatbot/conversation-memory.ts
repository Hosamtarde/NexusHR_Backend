import { Injectable } from '@nestjs/common';
import type { GeminiContent } from './gemini.client';

const MAX_EXCHANGES = 5;
const MAX_REPLY_LENGTH = 1000;
const FORGET_AFTER_MS = 30 * 60 * 1000;

interface Conversation {
  exchanges: { question: string; reply: string }[];
  lastUsed: number;
}

/**
 * The last few questions and answers of each user, so a follow-up such as
 * "and the sick leave?" makes sense. Kept in this process only: a restart
 * clears it, and nothing is written to the database.
 */
@Injectable()
export class ConversationMemory {
  private readonly conversations = new Map<string, Conversation>();

  recall(key: string): GeminiContent[] {
    this.forgetOld();
    const exchanges = this.conversations.get(key)?.exchanges ?? [];
    return exchanges.flatMap(({ question, reply }) => [
      { role: 'user' as const, parts: [{ text: question }] },
      { role: 'model' as const, parts: [{ text: reply }] },
    ]);
  }

  remember(key: string, question: string, reply: string): void {
    const exchanges = this.conversations.get(key)?.exchanges ?? [];
    this.conversations.set(key, {
      exchanges: [
        ...exchanges,
        { question, reply: reply.slice(0, MAX_REPLY_LENGTH) },
      ].slice(-MAX_EXCHANGES),
      lastUsed: Date.now(),
    });
  }

  private forgetOld(): void {
    const limit = Date.now() - FORGET_AFTER_MS;
    for (const [key, { lastUsed }] of this.conversations) {
      if (lastUsed < limit) this.conversations.delete(key);
    }
  }
}
