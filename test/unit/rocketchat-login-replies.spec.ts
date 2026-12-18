import { ConfigService } from '@nestjs/config';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { RocketChatService } from '../../src/modules/rocketchat/rocketchat.service';

/**
 * RocketChatService.login against a real local HTTP server, for the replies
 * that are not Rocket.Chat JSON: a proxy error page, an empty body or a
 * truncated document. Login to NexusHR must never fail because of them.
 */
describe('RocketChatService.login with non-JSON replies', () => {
  let server: Server;
  let reply: { status: number; type: string; body: string };
  let received: { url?: string; body: string }[];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        received.push({ url: req.url, body });
        res.writeHead(reply.status, { 'Content-Type': reply.type });
        res.end(reply.body);
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  beforeEach(() => {
    received = [];
  });

  const service = () => {
    const { port } = server.address() as AddressInfo;
    const values: Record<string, string> = {
      ROCKETCHAT_URL: `http://127.0.0.1:${port}`,
      ROCKETCHAT_BOT_USER_ID: 'bot',
      ROCKETCHAT_BOT_TOKEN: 'bot-token',
    };
    return new RocketChatService({
      get: (key: string) => values[key],
    } as unknown as ConfigService);
  };

  it('reports the chat as unavailable on an HTML 502 page from a proxy', async () => {
    reply = {
      status: 502,
      type: 'text/html',
      body: '<html><body>Bad Gateway</body></html>',
    };
    await expect(service().login('a@b.com', 'secret1')).resolves.toEqual({
      status: 'unavailable',
    });
    expect(received[0].url).toBe('/api/v1/login');
    expect(JSON.parse(received[0].body)).toEqual({
      user: 'a@b.com',
      password: 'secret1',
    });
  });

  it('still reports a rejection when a 401 has no JSON body', async () => {
    reply = { status: 401, type: 'text/plain', body: 'Unauthorized' };
    await expect(service().login('a@b.com', 'wrong')).resolves.toEqual({
      status: 'rejected',
    });
  });

  it('does not accept a 200 with an empty body as a session', async () => {
    reply = { status: 200, type: 'application/json', body: '' };
    await expect(service().login('a@b.com', 'secret1')).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('does not accept a 200 with a truncated JSON document', async () => {
    reply = {
      status: 200,
      type: 'application/json',
      body: '{"status":"success","data":{"userId":"rc-1"',
    };
    await expect(service().login('a@b.com', 'secret1')).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('does not accept a 200 without an auth token', async () => {
    reply = {
      status: 200,
      type: 'application/json',
      body: JSON.stringify({ status: 'success', data: { userId: 'rc-1' } }),
    };
    await expect(service().login('a@b.com', 'secret1')).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
