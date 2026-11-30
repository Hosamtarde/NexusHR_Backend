import { Logger } from '@nestjs/common';
import { RocketChatService } from './rocketchat.service';

/** Channel, user and messaging calls. Login and password calls are in rocketchat.service.spec. */
describe('RocketChatService admin calls', () => {
  const originalFetch = global.fetch;
  let requests: { url: string; init: RequestInit }[];
  let responses: { status: number; body: unknown }[];

  const service = (enabled = true) =>
    new RocketChatService({
      get: (key: string) =>
        enabled
          ? {
              ROCKETCHAT_URL: 'http://chat.local//',
              ROCKETCHAT_BOT_USER_ID: 'bot',
              ROCKETCHAT_BOT_TOKEN: 'bot-token',
            }[key]
          : undefined,
    } as never);

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    requests = [];
    responses = [];
    global.fetch = ((url: string, init: RequestInit) => {
      requests.push({ url, init });
      const next = responses.shift() ?? {
        status: 200,
        body: { success: true },
      };
      return Promise.resolve({
        ok: next.status >= 200 && next.status < 300,
        status: next.status,
        json: () =>
          next.body === undefined
            ? Promise.reject(new Error('no body'))
            : Promise.resolve(next.body),
      });
    }) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('sends the bot credentials and trims the base URL', async () => {
    responses.push({
      status: 200,
      body: { user: { _id: 'u1', username: 'eyad' } },
    });
    await service().createUser({
      username: 'eyad',
      name: 'Eyad',
      email: 'e@x.test',
      password: 'p',
    });
    expect(requests[0].url).toBe('http://chat.local/api/v1/users.create');
    expect(requests[0].init.headers).toMatchObject({
      'X-User-Id': 'bot',
      'X-Auth-Token': 'bot-token',
    });
  });

  it('treats success:false, a bad status, a missing body and network errors as failure', async () => {
    const rc = service();
    responses.push({ status: 200, body: { success: false, error: 'taken' } });
    await expect(rc.setUserActive('u1', false)).resolves.toBe(false);
    responses.push({ status: 500, body: {} });
    await expect(rc.setUserActive('u1', false)).resolves.toBe(false);
    responses.push({ status: 200, body: undefined });
    await expect(rc.setUserActive('u1', false)).resolves.toBe(false);
    global.fetch = () => Promise.reject(new Error('ECONNREFUSED'));
    await expect(rc.setUserActive('u1', false)).resolves.toBe(false);
  });

  it('makes no request at all when the integration is off', async () => {
    const rc = service(false);
    expect(rc.isEnabled()).toBe(false);
    await expect(rc.createChannel('x')).resolves.toBeNull();
    await expect(rc.findUser('e', 'u')).resolves.toBeNull();
    expect(requests).toEqual([]);
  });

  describe('findUser', () => {
    it('returns { user: null } when the server has no such account', async () => {
      responses.push({ status: 200, body: { users: [] } });
      await expect(service().findUser('e@x.test', 'e')).resolves.toEqual({
        user: null,
      });
      expect(decodeURIComponent(requests[0].url)).toContain(
        '{"$or":[{"emails.address":"e@x.test"},{"username":"e"}]}',
      );
    });

    it('returns null when the lookup itself failed', async () => {
      responses.push({ status: 401, body: {} });
      await expect(service().findUser('e@x.test', 'e')).resolves.toBeNull();
    });
  });

  describe('channels', () => {
    it('reuses an existing channel', async () => {
      responses.push({
        status: 200,
        body: { channel: { _id: 'c1', name: 'dept-2' } },
      });
      await expect(service().ensureChannel('dept-2')).resolves.toEqual({
        _id: 'c1',
        name: 'dept-2',
      });
      expect(requests).toHaveLength(1);
    });

    it('creates the channel when it does not exist', async () => {
      responses.push({ status: 400, body: { success: false } });
      responses.push({
        status: 200,
        body: { channel: { _id: 'c2', name: 'dept-3' } },
      });
      await expect(service().ensureChannel('dept-3')).resolves.toMatchObject({
        _id: 'c2',
      });
      expect(requests[1].url).toContain('channels.create');
    });

    it('invites and kicks members', async () => {
      const rc = service();
      await expect(rc.addToChannel('c1', 'u1')).resolves.toBe(true);
      await expect(rc.removeFromChannel('c1', 'u1')).resolves.toBe(true);
      expect(requests.map((r) => r.url.split('/').pop())).toEqual([
        'channels.invite',
        'channels.kick',
      ]);
    });
  });

  describe('messages', () => {
    it('looks the username up once and caches it', async () => {
      const rc = service();
      responses.push({ status: 200, body: { user: { username: 'eyad' } } });
      await rc.sendDirectMessageToUserId('u1', 'hello');
      await rc.sendDirectMessageToUserId('u1', 'again');

      const urls = requests.map((r) => r.url.split('/').pop());
      expect(urls).toEqual([
        'users.info?userId=u1',
        'chat.postMessage',
        'chat.postMessage',
      ]);
      expect(JSON.parse(requests[1].init.body as string)).toEqual({
        channel: '@eyad',
        text: 'hello',
      });
    });

    it('does not send when the username cannot be found', async () => {
      responses.push({ status: 404, body: {} });
      await expect(
        service().sendDirectMessageToUserId('ghost', 'x'),
      ).resolves.toBe(false);
      expect(requests).toHaveLength(1);
    });

    it('posts to a channel by name', async () => {
      await expect(service().sendToChannel('general', 'hi')).resolves.toBe(
        true,
      );
      expect(JSON.parse(requests[0].init.body as string)).toEqual({
        channel: '#general',
        text: 'hi',
      });
    });
  });
});
