/**
 * A Rocket.Chat outgoing webhook body, in the shape documented by Rocket.Chat
 * (no real payload was captured yet). If the real body differs, change this
 * fixture and parseWebhookPayload (src/modules/chatbot/webhook-payload.ts).
 */
export const WEBHOOK_SECRET = 'test-webhook-secret-0123456789';

export interface WebhookBody {
  token: string;
  bot: false | Record<string, unknown>;
  channel_id: string;
  channel_name: string | null;
  message_id: string;
  timestamp: string;
  user_id: string;
  user_name: string;
  text: string;
  [extra: string]: unknown;
}

let sequence = 0;

export function webhookBody(overrides: Partial<WebhookBody> = {}): WebhookBody {
  sequence += 1;
  return {
    token: WEBHOOK_SECRET,
    bot: false,
    channel_id: 'dm-room-1',
    channel_name: null,
    message_id: `msg-${sequence}-${Date.now()}`,
    timestamp: '2026-12-21T09:00:00.000Z',
    user_id: 'rc-employee-1',
    user_name: 'eyad',
    text: 'How many leave days do I have left?',
    // Fields the backend does not use; they must be ignored.
    siteUrl: 'http://chat.example.test',
    isEdited: false,
    tmid: null,
    ...overrides,
  };
}
