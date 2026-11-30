import { Logger } from '@nestjs/common';
import { ChatProvisioningService } from './chat-provisioning.service';
import { FakeRocketChat } from '../../../test/support/fake-rocket-chat';

interface Row {
  user_id: number;
  first_name: string;
  last_name: string;
  email: string;
  chat_user_id: string | null;
  department_id: number | null;
}

describe('ChatProvisioningService', () => {
  let chat: FakeRocketChat;
  let rows: Map<number, Row>;
  let failQueries: boolean;
  let service: ChatProvisioningService;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    chat = new FakeRocketChat();
    failQueries = false;
    rows = new Map([
      [
        7,
        {
          user_id: 7,
          first_name: 'Eyad',
          last_name: 'Ali',
          email: 'eyad.ali@example.test',
          chat_user_id: null,
          department_id: 2,
        },
      ],
    ]);
    const dataSource = {
      manager: {
        query: (sql: string, params: unknown[]) => {
          if (failQueries) return Promise.reject(new Error('db down'));
          if (sql.startsWith('UPDATE users SET chat_user_id')) {
            rows.get(params[1] as number)!.chat_user_id = params[0] as string;
            return Promise.resolve([]);
          }
          const row = rows.get(params[0] as number);
          return Promise.resolve(row ? [{ ...row }] : []);
        },
      },
    };
    service = new ChatProvisioningService(dataSource as never, chat as never);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('provisionEmployee', () => {
    it('creates the chat account, stores its id and joins the department channel', async () => {
      await service.provisionEmployee(7, 'Secret123');

      const created = [...chat.users.values()][0];
      expect(created).toMatchObject({
        email: 'eyad.ali@example.test',
        password: 'Secret123',
      });
      expect(rows.get(7)!.chat_user_id).toBe(created._id);
      const channel = [...chat.channels.values()][0];
      expect(channel.members.has(created._id)).toBe(true);
    });

    it('retries with a user-id suffixed username when the first is taken', async () => {
      await chat.createUser({
        username: 'eyad.ali',
        name: 'Someone',
        email: 'other@example.test',
        password: 'x',
      });

      await service.provisionEmployee(7);

      const usernames = [...chat.users.values()].map((u) => u.username);
      expect(usernames).toHaveLength(2);
      expect(usernames[1]).not.toBe('eyad.ali');
      expect(usernames[1]).toContain('7');
      expect(rows.get(7)!.chat_user_id).not.toBeNull();
    });

    it('generates a password when none is given', async () => {
      await service.provisionEmployee(7);
      expect([...chat.users.values()][0].password.length).toBeGreaterThan(8);
    });

    it('does nothing for an account that already has a chat user', async () => {
      rows.get(7)!.chat_user_id = 'rc-existing';
      await service.provisionEmployee(7);
      expect(chat.callsTo('createUser')).toEqual([]);
    });

    it('does nothing when the integration is off', async () => {
      chat.enabled = false;
      await service.provisionEmployee(7);
      expect(chat.calls).toEqual([]);
    });

    it('never throws when the database fails', async () => {
      failQueries = true;
      await expect(service.provisionEmployee(7)).resolves.toBeUndefined();
    });
  });

  describe('syncDepartment', () => {
    beforeEach(async () => {
      await service.provisionEmployee(7);
    });

    it('moves the user from the old channel to the new one', async () => {
      rows.get(7)!.department_id = 3;
      await service.syncDepartment(7, 2);

      const chatId = rows.get(7)!.chat_user_id!;
      const members = [...chat.channels.entries()].map(([name, c]) => [
        name,
        c.members.has(chatId),
      ]);
      expect(members).toEqual([
        [expect.stringContaining('2'), false],
        [expect.stringContaining('3'), true],
      ]);
    });

    it('does nothing when the department did not change', async () => {
      const before = chat.calls.length;
      await service.syncDepartment(7, 2);
      expect(chat.calls.length).toBe(before);
    });

    it('provisions an account that has no chat user yet', async () => {
      rows.set(8, {
        ...rows.get(7)!,
        user_id: 8,
        email: 'n@example.test',
        chat_user_id: null,
      });
      await service.syncDepartment(8, null);
      expect(rows.get(8)!.chat_user_id).not.toBeNull();
    });
  });

  describe('deactivateEmployee', () => {
    it('removes the user from the channel and deactivates the account', async () => {
      await service.provisionEmployee(7);
      const chatId = rows.get(7)!.chat_user_id!;

      await service.deactivateEmployee(7);

      expect(chat.callsTo('setUserActive')).toEqual([
        { method: 'setUserActive', args: [chatId, false] },
      ]);
      expect([...chat.channels.values()][0].members.has(chatId)).toBe(false);
    });

    it('does nothing for an account without a chat user', async () => {
      await service.deactivateEmployee(7);
      expect(chat.callsTo('setUserActive')).toEqual([]);
    });

    it('never throws when the database fails', async () => {
      failQueries = true;
      await expect(service.deactivateEmployee(7)).resolves.toBeUndefined();
      await expect(service.syncDepartment(7, 1)).resolves.toBeUndefined();
    });
  });
});
