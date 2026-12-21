import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  WEBHOOK_SECRET,
  webhookBody,
} from '../../../test/support/rocket-chat-webhook';
import { Role } from '../../common/enums/enums';
import {
  ChatbotWebhookService,
  WEBHOOK_REPLIES,
} from './chatbot-webhook.service';
import { ModelUnavailableError } from './gemini.client';

const JWT_SECRET = 'unit-test-jwt-secret';
const BOT_ID = 'rc-chatbot';
const LINKED = {
  user_id: 4,
  email: 'eyad@example.test',
  role: Role.MANAGER,
  status: true,
};

describe('ChatbotWebhookService', () => {
  let env: Record<string, string>;
  let findOne: jest.Mock;
  let reply: jest.Mock;
  let postMessage: jest.Mock;
  let jwt: JwtService;
  let service: ChatbotWebhookService;
  let logs: string[];

  beforeEach(() => {
    logs = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((message: unknown) => {
          logs.push(String(message));
        });
    }
    env = {
      CHATBOT_WEBHOOK_TOKEN: WEBHOOK_SECRET,
      CHATBOT_ROCKETCHAT_USER_ID: BOT_ID,
    };
    findOne = jest.fn().mockResolvedValue(LINKED);
    reply = jest.fn().mockResolvedValue({ reply: 'You have 13 days left' });
    postMessage = jest.fn().mockResolvedValue(true);
    jwt = new JwtService({ secret: JWT_SECRET });
    service = new ChatbotWebhookService(
      { get: (key: string) => env[key] } as never,
      { getRepository: () => ({ findOne }) } as never,
      jwt,
      { reply } as never,
      { postMessage } as never,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  const settle = () => Promise.all([...service.pending]);
  const send = async (overrides = {}) => {
    const result = service.receive(webhookBody(overrides));
    await settle();
    return result;
  };
  const posted = () => postMessage.mock.calls.map(([, text]) => text as string);

  describe('secret', () => {
    it('accepts the right secret and answers in the same room', async () => {
      await expect(send({ channel_id: 'room-9' })).resolves.toEqual({
        status: 'accepted',
      });
      expect(postMessage).toHaveBeenCalledWith(
        'room-9',
        'You have 13 days left',
      );
    });

    it('refuses a wrong or missing secret with 401 and does nothing', () => {
      expect(() => service.receive(webhookBody({ token: 'wrong' }))).toThrow(
        UnauthorizedException,
      );
      const body: Record<string, unknown> = { ...webhookBody() };
      delete body.token;
      expect(() => service.receive(body)).toThrow(UnauthorizedException);
      expect(service.pending.size).toBe(0);
      expect(findOne).not.toHaveBeenCalled();
      expect(postMessage).not.toHaveBeenCalled();
    });

    it('is disabled (503) when the setting is empty, even for an empty token', () => {
      env.CHATBOT_WEBHOOK_TOKEN = '';
      expect(() => service.receive(webhookBody({ token: '' }))).toThrow(
        ServiceUnavailableException,
      );
      expect(postMessage).not.toHaveBeenCalled();
    });

    it('answers 400 for a body without the required fields', () => {
      expect(() =>
        service.receive({ token: WEBHOOK_SECRET, text: 'hi' }),
      ).toThrow(BadRequestException);
    });
  });

  describe('messages that are ignored', () => {
    it.each([
      ['its own message', { user_id: BOT_ID }],
      ['a message flagged as a bot', { bot: { i: 'integration' } }],
      ['an empty message', { text: '   ' }],
    ])('ignores %s', async (_name, overrides) => {
      await expect(send(overrides)).resolves.toEqual({ status: 'ignored' });
      expect(findOne).not.toHaveBeenCalled();
      expect(postMessage).not.toHaveBeenCalled();
    });

    it('answers a message_id once, even when Rocket.Chat sends it again', async () => {
      await send({ message_id: 'same' });
      await expect(send({ message_id: 'same' })).resolves.toEqual({
        status: 'ignored',
      });
      expect(reply).toHaveBeenCalledTimes(1);
    });
  });

  describe('identity', () => {
    it('looks up the active user linked to the chat account', async () => {
      await send({ user_id: 'rc-77' });
      expect(findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { chat_user_id: 'rc-77', status: true },
        }),
      );
    });

    it('tells an unknown or inactive chat user to contact HR, without the model', async () => {
      findOne.mockResolvedValue(null);
      await send();
      expect(reply).not.toHaveBeenCalled();
      expect(posted()).toEqual([WEBHOOK_REPLIES.NOT_LINKED]);
    });

    it('asks the brain as the user, with a short-lived token carrying the database role', async () => {
      await send({ text: 'Show my team', user_name: 'hr_admin' });

      const [message, user, authorization] = reply.mock.calls[0] as [
        string,
        unknown,
        string,
      ];
      expect(message).toBe('Show my team');
      expect(user).toEqual({
        user_id: 4,
        email: 'eyad@example.test',
        role: Role.MANAGER,
      });
      expect(authorization).toMatch(/^Bearer /);
      const claims = jwt.verify<Record<string, unknown>>(
        authorization.slice('Bearer '.length),
      );
      expect(claims).toMatchObject({
        sub: 4,
        email: 'eyad@example.test',
        role: Role.MANAGER,
        jti: expect.any(String) as string,
      });
      expect((claims.exp as number) - (claims.iat as number)).toBe(120);
    });
  });

  describe('limits', () => {
    it('answers at most 10 messages a minute per chat user, and warns once', async () => {
      for (let i = 0; i < 12; i += 1) await send();
      await send({ user_id: 'rc-other' });

      expect(reply).toHaveBeenCalledTimes(11);
      expect(
        posted().filter((text) => text === WEBHOOK_REPLIES.TOO_MANY),
      ).toHaveLength(1);
    });

    it('runs one question at a time per user', async () => {
      let finish!: (value: { reply: string }) => void;
      reply.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );

      service.receive(webhookBody());
      const tick = () => new Promise((resolve) => setImmediate(resolve));
      await tick();
      service.receive(webhookBody());
      for (let i = 0; i < 5 && !postMessage.mock.calls.length; i += 1) {
        await tick();
      }
      expect(posted()).toEqual([WEBHOOK_REPLIES.STILL_WORKING]);
      expect(reply).toHaveBeenCalledTimes(1);

      finish({ reply: 'first answer' });
      await settle();
      await send();
      expect(posted()).toEqual([
        WEBHOOK_REPLIES.STILL_WORKING,
        'first answer',
        'You have 13 days left',
      ]);
    });

    it('refuses a message longer than the website allows, without the model', async () => {
      await send({ text: 'x'.repeat(501) });
      expect(reply).not.toHaveBeenCalled();
      expect(posted()).toEqual([WEBHOOK_REPLIES.TOO_LONG]);
    });
  });

  describe('errors', () => {
    it.each([
      ['no model is available', new ServiceUnavailableException('busy')],
      ['a model error escapes', new ModelUnavailableError('503 overloaded')],
    ])('says the assistant is busy when %s', async (_name, error) => {
      reply.mockRejectedValue(error);
      await send();
      expect(posted()).toEqual([WEBHOOK_REPLIES.BUSY]);
    });

    it.each([
      ['the internal API refuses the token', new UnauthorizedException('x')],
      ['anything else fails', new Error('SQL secret details')],
    ])('posts a generic message when %s', async (_name, error) => {
      reply.mockRejectedValue(error);
      await send();
      expect(posted()).toEqual([WEBHOOK_REPLIES.FAILED]);
      expect(logs.join('\n')).not.toContain('SQL secret details');
    });

    it('survives a database failure and a failing reply client', async () => {
      findOne.mockRejectedValue(new Error('db down'));
      postMessage.mockRejectedValue(new Error('network'));
      await expect(send()).resolves.toEqual({ status: 'accepted' });
      expect(service.pending.size).toBe(0);
    });
  });

  it('logs the user, tools, outcome and time, but never the text, answer or secret', async () => {
    reply.mockImplementation(
      (_message: string, _user: unknown, _auth: string, tools: string[]) => {
        tools.push('get_leave_balance');
        return Promise.resolve({ reply: 'PRIVATE-ANSWER' });
      },
    );
    await send({ text: 'PRIVATE-QUESTION' });

    const all = logs.join('\n');
    expect(all).toMatch(
      /User #4: answered, tools \[get_leave_balance\], \d+ ms/,
    );
    expect(all).not.toContain('PRIVATE-QUESTION');
    expect(all).not.toContain('PRIVATE-ANSWER');
    expect(all).not.toContain(WEBHOOK_SECRET);
    expect(all).not.toContain('Bearer');
  });
});
