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

  it('opens a direct room by username', async () => {
    respond(200, { success: true, room: { _id: 'dm' } });
    await expect(client().createDirectRoom('eyad')).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://chat.example.test/api/v1/im.create');
    expect(JSON.parse(init.body as string)).toEqual({ username: 'eyad' });
  });

  it.each([
    'ROCKETCHAT_URL',
    'CHATBOT_ROCKETCHAT_USER_ID',
    'CHATBOT_ROCKETCHAT_TOKEN',
  ])('is disabled, with a warning, when %s is empty', async (key) => {
    const disabled = client({ ...SETTINGS, [key]: '' });

    expect(disabled.isEnabled()).toBe(false);
    await expect(disabled.postMessage('room-1', 'x')).resolves.toBe(false);
    await expect(disabled.createDirectRoom('eyad')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnings[0]).toContain('disabled');
  });
});
