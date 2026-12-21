import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { FakeRocketChat } from '../../../test/support/fake-rocket-chat';
import {
  CHAT_EVENTS,
  type ChatAccountReadyEvent,
} from '../../common/events/chat-events';
import { ChatCredentialsService } from './chat-credentials.service';
import { ChatProvisioningService } from './chat-provisioning.service';

/** The event that lets the chatbot open its room; see ChatbotDirectRoomListener. */
describe('chat account ready event', () => {
  let chat: FakeRocketChat;
  let events: EventEmitter2;
  let received: ChatAccountReadyEvent[];
  let chatUserId: string | null;
  let provisioning: ChatProvisioningService;
  let credentials: ChatCredentialsService;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    chat = new FakeRocketChat();
    events = new EventEmitter2();
    received = [];
    events.on(CHAT_EVENTS.ACCOUNT_READY, (event: ChatAccountReadyEvent) =>
      received.push(event),
    );
    chatUserId = null;
    const dataSource = {
      manager: {
        query: (sql: string, params: unknown[]) => {
          if (sql.startsWith('UPDATE users SET chat_user_id')) {
            chatUserId = params[0] as string;
            return Promise.resolve([]);
          }
          if (sql.startsWith('SELECT chat_user_id')) {
            return Promise.resolve([{ chat_user_id: chatUserId }]);
          }
          return Promise.resolve([
            {
              user_id: 7,
              first_name: 'Eyad',
              last_name: 'Ali',
              email: 'eyad.ali@example.test',
              chat_user_id: chatUserId,
              department_id: null,
            },
          ]);
        },
      },
    };
    provisioning = new ChatProvisioningService(
      dataSource as never,
      chat as never,
      events,
    );
    credentials = new ChatCredentialsService(
      dataSource as never,
      chat as never,
      provisioning,
      events,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('is emitted with the username when an account is created', async () => {
    await provisioning.provisionEmployee(7, 'secret123');

    expect(received).toEqual([
      { userId: 7, chatUserId: 'rc-1', username: 'eyad.ali' },
    ]);
  });

  it('is emitted after a successful chat login', async () => {
    await provisioning.provisionEmployee(7, 'secret123');
    received = [];

    const session = await credentials.loginWithSync(
      { user_id: 7, email: 'eyad.ali@example.test', chat_user_id: 'rc-1' },
      'secret123',
    );

    expect(session?.user_id).toBe('rc-1');
    expect(received).toEqual([{ userId: 7, chatUserId: 'rc-1' }]);
  });

  it('is not emitted when the chat login fails', async () => {
    chat.enabled = false;
    await credentials.loginWithSync(
      { user_id: 7, email: 'eyad.ali@example.test', chat_user_id: 'rc-1' },
      'secret123',
    );
    expect(received).toEqual([]);
  });

  it('never breaks provisioning or login when a listener throws', async () => {
    events.on(CHAT_EVENTS.ACCOUNT_READY, () => {
      throw new Error('listener failed');
    });

    await provisioning.provisionEmployee(7, 'secret123');
    expect(chatUserId).toBe('rc-1');
    await expect(
      credentials.loginWithSync(
        { user_id: 7, email: 'eyad.ali@example.test', chat_user_id: 'rc-1' },
        'secret123',
      ),
    ).resolves.toMatchObject({ user_id: 'rc-1' });
  });

  it('works without an emitter, as before', async () => {
    const plain = new ChatProvisioningService(
      provisioning['dataSource'],
      chat as never,
    );
    await expect(plain.provisionEmployee(7)).resolves.toBeUndefined();
  });
});
