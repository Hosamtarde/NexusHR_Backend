import { webhookBody } from '../../../test/support/rocket-chat-webhook';
import { parseWebhookPayload } from './webhook-payload';

describe('parseWebhookPayload', () => {
  it('reads a valid body', () => {
    const body = webhookBody({ text: '  Hello  ', message_id: 'm1' });

    expect(parseWebhookPayload(body)).toEqual({
      ok: true,
      payload: {
        token: body.token,
        userId: 'rc-employee-1',
        userName: 'eyad',
        channelId: 'dm-room-1',
        messageId: 'm1',
        text: 'Hello',
        bot: false,
      },
    });
  });

  it('ignores unknown fields', () => {
    const result = parseWebhookPayload({
      ...webhookBody(),
      attachments: [{ title: 'x' }],
      something: { nested: true },
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(Object.keys(result.payload)).toHaveLength(7);
  });

  it.each(['token', 'user_id', 'channel_id', 'text'])(
    'rejects a body without %s',
    (field) => {
      const body: Record<string, unknown> = { ...webhookBody() };
      delete body[field];

      expect(parseWebhookPayload(body)).toEqual({
        ok: false,
        missing: [field],
      });
    },
  );

  it('lists every missing field, and survives a body that is not an object', () => {
    expect(parseWebhookPayload(null)).toEqual({
      ok: false,
      missing: ['token', 'user_id', 'channel_id', 'text'],
    });
    expect(parseWebhookPayload('text')).toMatchObject({ ok: false });
  });

  it('rejects blank ids and non-string fields', () => {
    expect(
      parseWebhookPayload(
        webhookBody({ user_id: '  ', channel_id: 7 as never }),
      ),
    ).toEqual({ ok: false, missing: ['user_id', 'channel_id'] });
  });

  it('accepts an empty text, and a body without message_id or user_name', () => {
    const body: Record<string, unknown> = { ...webhookBody({ text: '' }) };
    delete body.message_id;
    delete body.user_name;

    expect(parseWebhookPayload(body)).toMatchObject({
      ok: true,
      payload: { text: '', messageId: '', userName: '' },
    });
  });

  it('reads the bot flag as Rocket.Chat sends it', () => {
    const parse = (bot: unknown) =>
      parseWebhookPayload({ ...webhookBody(), bot });

    expect(parse(false)).toMatchObject({ payload: { bot: false } });
    expect(parse(undefined)).toMatchObject({ payload: { bot: false } });
    expect(parse({ i: 'integration-id' })).toMatchObject({
      payload: { bot: true },
    });
    expect(parse(true)).toMatchObject({ payload: { bot: true } });
  });
});
