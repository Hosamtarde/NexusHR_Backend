export const CHAT_EVENTS = {
  /**
   * A NexusHR user now has a working Rocket.Chat account: it was just created,
   * linked, or logged in to. Listeners must never throw.
   */
  ACCOUNT_READY: 'chat.accountReady',
} as const;

export interface ChatAccountReadyEvent {
  userId: number;
  chatUserId: string;
  /** Set when the emitter already knows it; listeners look it up otherwise. */
  username?: string;
}
