import { Logger } from '@nestjs/common';
import { ChatNotificationService } from './chat-notification.service';
import { FakeRocketChat } from '../../../test/support/fake-rocket-chat';
import { NotificationType } from '../../common/enums/enums';

describe('ChatNotificationService', () => {
  let chat: FakeRocketChat;
  let queries: { sql: string; params: unknown[] }[];
  let accounts: { user_id: number; chat_user_id: string }[];
  let service: ChatNotificationService;

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    chat = new FakeRocketChat();
    for (const email of ['a@x.test', 'b@x.test']) {
      await chat.createUser({
        username: email,
        name: email,
        email,
        password: 'p',
      });
    }
    queries = [];
    accounts = [
      { user_id: 7, chat_user_id: 'rc-1' },
      { user_id: 8, chat_user_id: 'rc-2' },
    ];
    const dataSource = {
      manager: {
        query: (sql: string, params: unknown[]) => {
          queries.push({ sql, params });
          return Promise.resolve(accounts);
        },
      },
    };
    service = new ChatNotificationService(
      { get: () => 'https://hr.example.test' } as never,
      dataSource as never,
      chat as never,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  const item = (userId: number) => ({
    user_id: userId,
    type: NotificationType.TASK_ASSIGNED,
    title: 'New task',
    message: 'Do it',
    link: '/tasks/1',
  });

  it('sends a direct message to each user with an active chat account', async () => {
    await service.deliver([item(7), item(8), item(9)]);

    const sent = chat.callsTo('sendDirectMessageToUserId');
    expect(sent.map((call) => call.args[0])).toEqual(['rc-1', 'rc-2']);
    expect(String(sent[0].args[1])).toContain('New task');
    expect(queries[0].params).toEqual([7, 8, 9]);
    expect(queries[0].sql).toContain('status = true');
  });

  it('looks each user up once even with several notifications', async () => {
    await service.deliver([item(7), item(7)]);
    expect(queries[0].params).toEqual([7]);
    expect(chat.callsTo('sendDirectMessageToUserId')).toHaveLength(2);
  });

  it('does nothing for an empty list or when the integration is off', async () => {
    await service.deliver([]);
    chat.enabled = false;
    await service.deliver([item(7)]);
    expect(queries).toEqual([]);
  });

  it('never throws', async () => {
    const broken = new ChatNotificationService(
      { get: () => undefined } as never,
      { manager: { query: () => Promise.reject(new Error('down')) } } as never,
      chat as never,
    );
    await expect(broken.deliver([item(7)])).resolves.toBeUndefined();
  });
});
