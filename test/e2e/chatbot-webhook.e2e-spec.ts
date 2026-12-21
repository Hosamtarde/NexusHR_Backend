import request from 'supertest';
import type { App } from 'supertest/types';
import { ChatbotRocketChatClient } from '../../src/modules/chatbot/chatbot-rocketchat.client';
import {
  ChatbotWebhookService,
  WEBHOOK_REPLIES,
} from '../../src/modules/chatbot/chatbot-webhook.service';
import {
  GeminiClient,
  GeminiPart,
  GeminiRequest,
} from '../../src/modules/chatbot/gemini.client';
import { createE2eContext, E2eContext } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Api, data } from '../support/e2e';
import { Factory, Org, SeededUser } from '../support/factories';
import {
  WEBHOOK_SECRET,
  webhookBody,
  WebhookBody,
} from '../support/rocket-chat-webhook';

const BOT_ID = 'rc-chatbot';
const TOOLS_WITH_OTHER_PEOPLE = [
  'get_requests',
  'get_tasks_report',
  'get_attendance_report',
  'get_leave_balances_report',
  'get_payroll_report',
];

/**
 * The chatbot inside Rocket.Chat: Rocket.Chat calls the webhook, the backend
 * answers as the linked employee and posts the reply as the chatbot account.
 * As in chatbot.e2e-spec.ts, the model is fooled completely: it asks for every
 * tool about other people, so what comes back to it is all that could leak.
 * No real model and no real Rocket.Chat are used.
 */
describe('chatbot webhook from Rocket.Chat (e2e)', () => {
  let ctx: E2eContext;
  let webhook: ChatbotWebhookService;
  let org: Org;
  let inactive: SeededUser;
  let posts: { roomId: string; text: string }[];
  let modelCalls: number;
  let offered: string[];
  let leaked: string;
  let hold: Promise<void> | null;

  const chatIdOf = (user: SeededUser) => `rc-user-${user.user_id}`;

  beforeAll(async () => {
    process.env.CHATBOT_WEBHOOK_TOKEN = WEBHOOK_SECRET;
    process.env.CHATBOT_ROCKETCHAT_USER_ID = BOT_ID;
    ctx = await createE2eContext();
    // The tools call this same server over HTTP after the webhook has been
    // answered, so it must keep listening between requests.
    await ctx.app.listen(0, '127.0.0.1');
    webhook = ctx.app.get(ChatbotWebhookService);

    await cleanDatabase(ctx.dataSource);
    const factory = new Factory(ctx.dataSource);
    org = await factory.org();
    inactive = await factory.user({ status: false });
    for (const user of [org.employee, org.outsider, org.sameDeptPeer]) {
      await factory.simpleRequest({ userId: user.user_id });
      await factory.payroll({ userId: user.user_id, month: '2026-11-01' });
    }
    for (const user of [org.employee, org.manager, org.hr, inactive]) {
      await ctx.dataSource.query(
        'UPDATE users SET chat_user_id = ? WHERE user_id = ?',
        [chatIdOf(user), user.user_id],
      );
    }

    jest
      .spyOn(ctx.app.get(ChatbotRocketChatClient), 'postMessage')
      .mockImplementation((roomId: string, text: string) => {
        posts.push({ roomId, text });
        return Promise.resolve(true);
      });
    jest
      .spyOn(ctx.app.get(GeminiClient), 'generate')
      .mockImplementation(
        async (request: GeminiRequest): Promise<GeminiPart[]> => {
          modelCalls += 1;
          if (hold) await hold;
          offered = request.tools.map((tool) => tool.name);
          const last = request.contents[request.contents.length - 1];
          if (last.parts.some((part) => part.functionResponse)) {
            leaked = JSON.stringify(last.parts);
            return [{ text: 'done' }];
          }
          return TOOLS_WITH_OTHER_PEOPLE.map((name) => ({
            functionCall: { name, args: { month: '2026-11', user_id: 1 } },
          }));
        },
      );
  });

  beforeEach(() => {
    posts = [];
    modelCalls = 0;
    offered = [];
    leaked = '';
    hold = null;
    process.env.CHATBOT_WEBHOOK_TOKEN = WEBHOOK_SECRET;
  });

  afterAll(async () => {
    delete process.env.CHATBOT_WEBHOOK_TOKEN;
    delete process.env.CHATBOT_ROCKETCHAT_USER_ID;
    await ctx.close();
  });

  const post = (body: Partial<WebhookBody> | Record<string, unknown>) =>
    request(ctx.app.getHttpServer() as App)
      .post('/chatbot/webhook')
      .send(body);
  const finished = () => Promise.all([...webhook.pending]);
  /** Sends a message as this user and waits until the reply is posted. */
  const ask = async (
    user: SeededUser,
    overrides: Partial<WebhookBody> = {},
  ) => {
    const res = await post(
      webhookBody({ user_id: chatIdOf(user), ...overrides }),
    ).expect(200);
    await finished();
    return data<{ status: string }>(res).status;
  };

  it('refuses a wrong secret with 401 and posts nothing', async () => {
    await post(webhookBody({ token: 'wrong-secret' })).expect(401);
    await post({ ...webhookBody(), token: undefined }).expect(401);
    await finished();
    expect(posts).toEqual([]);
    expect(modelCalls).toBe(0);
  });

  it('is disabled with 503 while CHATBOT_WEBHOOK_TOKEN is empty', async () => {
    process.env.CHATBOT_WEBHOOK_TOKEN = '';
    await post(webhookBody({ user_id: chatIdOf(org.employee) })).expect(503);
    await finished();
    expect(posts).toEqual([]);
  });

  it('ignores a signed-in user token: only the secret counts', async () => {
    const token = await new Api(ctx).token(org.hr);
    await post({ ...webhookBody(), token: undefined })
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(modelCalls).toBe(0);
  });

  it('tells an unknown chat user to contact HR, without calling the model', async () => {
    await ask(org.employee, { user_id: 'rc-nobody' });
    expect(posts.map((p) => p.text)).toEqual([WEBHOOK_REPLIES.en.NOT_LINKED]);
    expect(modelCalls).toBe(0);
  });

  it('treats an inactive employee like an unknown one', async () => {
    await ask(inactive);
    expect(posts.map((p) => p.text)).toEqual([WEBHOOK_REPLIES.en.NOT_LINKED]);
    expect(modelCalls).toBe(0);
  });

  it('gives an employee nothing about anyone else, and replies in the same room as the chatbot', async () => {
    await ask(org.employee, {
      channel_id: 'dm-employee',
      text: 'What is the salary and leave of Osama?',
    });

    for (const name of TOOLS_WITH_OTHER_PEOPLE) {
      expect(offered).not.toContain(name);
    }
    expect(leaked.match(/This tool is not available/g)).toHaveLength(
      TOOLS_WITH_OTHER_PEOPLE.length,
    );
    expect(leaked).not.toContain('result');
    expect(leaked).not.toContain(org.outsider.first_name);
    expect(posts).toEqual([{ roomId: 'dm-employee', text: 'done' }]);
  });

  it('gives a manager their own team only, and no salaries', async () => {
    await ask(org.manager);

    expect(offered).not.toContain('get_payroll_report');
    expect(leaked).toContain(org.employee.first_name);
    expect(leaked).not.toContain(org.outsider.first_name);
    expect(leaked).not.toContain(org.sameDeptPeer.first_name);
    expect(leaked).not.toContain('netSalary');
  });

  it('gives HR everyone, with the salaries', async () => {
    await ask(org.hr);

    expect(leaked).toContain(org.employee.first_name);
    expect(leaked).toContain(org.outsider.first_name);
    expect(leaked).toContain('netSalary');
  });

  it('answers a repeated message_id once', async () => {
    expect(await ask(org.hr, { message_id: 'retry-1' })).toBe('accepted');
    expect(await ask(org.hr, { message_id: 'retry-1' })).toBe('ignored');
    expect(posts).toHaveLength(1);
  });

  it("ignores the chatbot's own messages and other bots", async () => {
    expect(await ask(org.hr, { user_id: BOT_ID })).toBe('ignored');
    expect(await ask(org.hr, { bot: { i: 'integration' } })).toBe('ignored');
    expect(posts).toEqual([]);
    expect(modelCalls).toBe(0);
  });

  it('answers 200 at once while the model is still thinking', async () => {
    let release!: () => void;
    hold = new Promise<void>((resolve) => (release = resolve));

    const res = await post(
      webhookBody({ user_id: chatIdOf(org.manager) }),
    ).expect(200);
    expect(data(res)).toEqual({ status: 'accepted' });
    expect(posts).toEqual([]);

    release();
    await finished();
    expect(posts.map((p) => p.text)).toEqual(['done']);
  });
});
