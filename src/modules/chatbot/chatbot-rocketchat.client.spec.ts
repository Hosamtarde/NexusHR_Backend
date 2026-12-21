import { Logger } from '@nestjs/common';
import {
  ChatbotRocketChatClient,
  MAX_CHAT_TEXT,
} from './chatbot-rocketchat.client';

const SETTINGS = {
  ROCKETCHAT_URL: 'http://chat.example.test/',
  CHATBOT_ROCKETCHAT_USER_ID: 'rc-chatbot',
  CHATBOT_ROCKETCHAT_TOKEN: 'chatbot-pat-secret',
};

describe('ChatbotRocketChatClient', () => {
  let fetchMock: jest.SpyInstance;
  let warnings: string[];

  const client = (settings: Record<string, string> = SETTINGS) =>
    new ChatbotRocketChatClient({
      get: (key: string) => settings[key],
    } as never);
  const respond = (status: number, body: unknown) =>
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));

  beforeEach(() => {
    warnings = [];
    jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation((message: unknown) => {
        warnings.push(String(message));
      });
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => jest.restoreAllMocks());

  it('posts to the room as the chatbot account', async () => {
    respond(200, { success: true });

    await expect(client().postMessage('room-1', 'Hello')).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://chat.example.test/api/v1/chat.postMessage');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'X-User-Id': 'rc-chatbot',
      'X-Auth-Token': 'chatbot-pat-secret',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      roomId: 'room-1',
      text: 'Hello',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it(`caps the text at ${MAX_CHAT_TEXT} characters`, async () => {
    respond(200, { success: true });
    await client().postMessage('room-1', 'a'.repeat(MAX_CHAT_TEXT + 50));

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { text: string };
    expect(body.text).toHaveLength(MAX_CHAT_TEXT);
  });

  it('never throws: a refusal or a network error is false, logged without secrets', async () => {
    respond(403, { success: false, error: 'not allowed' });
    await expect(client().postMessage('room-1', 'x')).resolves.toBe(false);

    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(client().postMessage('room-1', 'x')).resolves.toBe(false);

    respond(200, { success: false, error: 'room not found' });
    await expect(client().postMessage('room-1', 'x')).resolves.toBe(false);

    expect(warnings.join('\n')).toContain('status 403 (not allowed)');
    expect(warnings.join('\n')).not.toContain('chatbot-pat-secret');
  });

  it('opens a direct room by username and returns its id', async () => {
    respond(200, { success: true, room: { _id: 'dm' } });
    await expect(client().createDirectRoom('eyad')).resolves.toBe('dm');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://chat.example.test/api/v1/im.create');
    expect(JSON.parse(init.body as string)).toEqual({ username: 'eyad' });
  });

  it.each([
    ['a refusal', 403, { success: false, error: 'not allowed' }],
    ['an answer without a room', 200, { success: true }],
    ['an empty room id', 200, { success: true, room: { _id: '' } }],
  ])('returns null for %s from im.create', async (_name, status, body) => {
    respond(status, body);
    await expect(client().createDirectRoom('eyad')).resolves.toBeNull();
  });

  it('returns null when im.create cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(client().createDirectRoom('eyad')).resolves.toBeNull();
  });

  describe('isRoomEmpty', () => {
    it('reads one message of the room history as the chatbot', async () => {
      respond(200, { success: true, messages: [] });
      await expect(client().isRoomEmpty('dm 1')).resolves.toBe(true);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(
        'http://chat.example.test/api/v1/im.history?roomId=dm+1&count=1',
      );
      expect(init.method).toBe('GET');
      expect(init.body).toBeUndefined();
      expect(init.headers).toMatchObject({
        'X-User-Id': 'rc-chatbot',
        'X-Auth-Token': 'chatbot-pat-secret',
      });
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('is false when the room has a message', async () => {
      respond(200, { success: true, messages: [{ _id: 'm1', msg: 'hi' }] });
      await expect(client().isRoomEmpty('dm')).resolves.toBe(false);
    });

    it.each([
      ['a refusal', 403, { success: false, error: 'not allowed' }],
      ['success false', 200, { success: false }],
      ['no messages field', 200, { success: true }],
      ['messages that are not a list', 200, { success: true, messages: {} }],
    ])('treats %s as not empty', async (_name, status, body) => {
      respond(status, body);
      await expect(client().isRoomEmpty('dm')).resolves.toBe(false);
    });

    it('treats a network error or a body that is not JSON as not empty, without secrets in the logs', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      await expect(client().isRoomEmpty('dm')).resolves.toBe(false);

      fetchMock.mockResolvedValue(new Response('oops', { status: 500 }));
      await expect(client().isRoomEmpty('dm')).resolves.toBe(false);

      const all = warnings.join('\n');
      expect(all).toContain('im.history');
      expect(all).not.toContain('chatbot-pat-secret');
      expect(all).not.toContain('roomId=');
    });
  });

  it.each([
    'ROCKETCHAT_URL',
    'CHATBOT_ROCKETCHAT_USER_ID',
    'CHATBOT_ROCKETCHAT_TOKEN',
  ])('is disabled, with a warning, when %s is empty', async (key) => {
    const disabled = client({ ...SETTINGS, [key]: '' });

    expect(disabled.isEnabled()).toBe(false);
    await expect(disabled.postMessage('room-1', 'x')).resolves.toBe(false);
    await expect(disabled.createDirectRoom('eyad')).resolves.toBeNull();
    await expect(disabled.isRoomEmpty('dm')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnings[0]).toContain('disabled');
  });
});
