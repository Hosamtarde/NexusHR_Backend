/**
 * The body of a Rocket.Chat outgoing webhook, reduced to what the chatbot
 * uses. All parsing of that body happens here, so a change in its shape is
 * fixed in one place.
 */
export interface WebhookPayload {
  token: string;
  /** Rocket.Chat id of the sender. */
  userId: string;
  userName: string;
  /** The room to answer in (the direct room with the chatbot). */
  channelId: string;
  /** Empty when Rocket.Chat did not send one: such messages are not deduplicated. */
  messageId: string;
  /** Trimmed; may be empty (a file or an emoji reaction only). */
  text: string;
  /** True when Rocket.Chat marks the message as sent by a bot or integration. */
  bot: boolean;
}

export type ParseResult =
  { ok: true; payload: WebhookPayload } | { ok: false; missing: string[] };

const REQUIRED = ['token', 'user_id', 'channel_id', 'text'] as const;

const stringOf = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/**
 * Reads the fields the chatbot needs and ignores every other one. Rejects the
 * body only when token, user_id, channel_id or text is missing (text may be
 * an empty string).
 */
export function parseWebhookPayload(body: unknown): ParseResult {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;

  const missing = REQUIRED.filter((field) =>
    field === 'text'
      ? typeof raw.text !== 'string'
      : !stringOf(raw[field]).trim(),
  );
  if (missing.length) return { ok: false, missing };

  return {
    ok: true,
    payload: {
      token: stringOf(raw.token),
      userId: stringOf(raw.user_id).trim(),
      userName: stringOf(raw.user_name).trim(),
      channelId: stringOf(raw.channel_id).trim(),
      messageId: stringOf(raw.message_id).trim(),
      text: stringOf(raw.text).trim(),
      // Rocket.Chat sends false, or an object describing the bot.
      bot: Boolean(raw.bot),
    },
  };
}
