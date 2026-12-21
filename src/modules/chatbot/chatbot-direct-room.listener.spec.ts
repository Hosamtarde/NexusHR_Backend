import { Logger } from '@nestjs/common';
import { FakeRocketChat } from '../../../test/support/fake-rocket-chat';
import {
  ChatbotDirectRoomListener,
  WELCOME_MESSAGE,
} from './chatbot-direct-room.listener';

describe('ChatbotDirectRoomListener', () => {
  let chat: {
    chatUserId: string;
    isEnabled: jest.Mock;
    createDirectRoom: jest.Mock;
    isRoomEmpty: jest.Mock;
    postMessage: jest.Mock;
  };
  let rocketChat: FakeRocketChat;
  let listener: ChatbotDirectRoomListener;
  let warn: jest.SpyInstance;

  const EVENT = { userId: 7, chatUserId: 'rc-7', username: 'eyad' };

  beforeEach(() => {
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    chat = {
      chatUserId: 'rc-chatbot',
      isEnabled: jest.fn().mockReturnValue(true),
      createDirectRoom: jest.fn().mockResolvedValue('dm-7'),
      isRoomEmpty: jest.fn().mockResolvedValue(false),
      postMessage: jest.fn().mockResolvedValue(true),
    };
    rocketChat = new FakeRocketChat();
    listener = new ChatbotDirectRoomListener(
      chat as never,
      rocketChat as never,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('opens the room with the username it was given', async () => {
    await listener.ensureDirectRoom(EVENT);
    expect(chat.createDirectRoom).toHaveBeenCalledWith('eyad');
  });

  it('looks the username up when it was not given', async () => {
    rocketChat.users.set('rc-1', {
      _id: 'rc-1',
      username: 'hala',
      email: 'hala@example.test',
      password: 'x',
    });
    await listener.ensureDirectRoom({ userId: 1, chatUserId: 'rc-1' });
    expect(chat.createDirectRoom).toHaveBeenCalledWith('hala');
  });

  it('does each chat user once per process', async () => {
    chat.isRoomEmpty.mockResolvedValue(true);
    await listener.ensureDirectRoom(EVENT);
    await listener.ensureDirectRoom(EVENT);
    expect(chat.createDirectRoom).toHaveBeenCalledTimes(1);
    expect(chat.isRoomEmpty).toHaveBeenCalledTimes(1);
    expect(chat.postMessage).toHaveBeenCalledTimes(1);
  });

  it('skips silently when the chatbot client is disabled', async () => {
    chat.isEnabled.mockReturnValue(false);
    await listener.ensureDirectRoom(EVENT);
    expect(chat.createDirectRoom).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('never opens a room with the chatbot itself', async () => {
    await listener.ensureDirectRoom({
      userId: 0,
      chatUserId: 'rc-chatbot',
      username: 'chatbot',
    });
    expect(chat.createDirectRoom).not.toHaveBeenCalled();
  });

  it('logs one warning when Rocket.Chat refuses, and does not retry', async () => {
    chat.createDirectRoom.mockResolvedValue(null);
    await listener.ensureDirectRoom(EVENT);
    await listener.ensureDirectRoom(EVENT);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  describe('welcome message', () => {
    it('is posted once in the room when the room is empty', async () => {
      chat.isRoomEmpty.mockResolvedValue(true);
      await listener.ensureDirectRoom(EVENT);
      expect(chat.isRoomEmpty).toHaveBeenCalledWith('dm-7');
      expect(chat.postMessage).toHaveBeenCalledTimes(1);
      expect(chat.postMessage).toHaveBeenCalledWith('dm-7', WELCOME_MESSAGE);
    });

    it('is not posted when the room already has messages', async () => {
      chat.isRoomEmpty.mockResolvedValue(false);
      await listener.ensureDirectRoom(EVENT);
      expect(chat.postMessage).not.toHaveBeenCalled();
    });

    it('is not posted when the history cannot be read', async () => {
      // The client reports any im.history failure as "not empty".
      chat.isRoomEmpty.mockResolvedValue(false);
      await listener.ensureDirectRoom(EVENT);
      chat.isRoomEmpty.mockRejectedValue(new Error('boom'));
      await listener.ensureDirectRoom({ ...EVENT, chatUserId: 'rc-8' });
      expect(chat.postMessage).not.toHaveBeenCalled();
    });

    it('is not posted when the room cannot be opened', async () => {
      chat.createDirectRoom.mockResolvedValue(null);
      await listener.ensureDirectRoom(EVENT);
      expect(chat.isRoomEmpty).not.toHaveBeenCalled();
      expect(chat.postMessage).not.toHaveBeenCalled();
    });

    it('is English first, then Arabic after a blank line', () => {
      const [english, arabic, ...rest] = WELCOME_MESSAGE.split('\n\n');
      expect(rest).toEqual([]);
      expect(english).toBe(
        'Hi! I am the NexusHR assistant. Ask me about your leave balance, requests, tasks, attendance or payslips.',
      );
      expect(arabic).toMatch(/^[\u0600-\u06FF]/);
      expect(arabic).toContain('NexusHR');
    });

    it('logs a warning when the welcome cannot be posted', async () => {
      chat.isRoomEmpty.mockResolvedValue(true);
      chat.postMessage.mockResolvedValue(false);
      await expect(listener.ensureDirectRoom(EVENT)).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  it('never throws, and does not make the emitter wait', async () => {
    chat.createDirectRoom.mockRejectedValue(new Error('boom'));
    expect(listener.onAccountReady(EVENT)).toBeUndefined();
    await expect(
      listener.ensureDirectRoom({ userId: 8, chatUserId: 'rc-8' }),
    ).resolves.toBeUndefined();
    await new Promise((resolve) => setImmediate(resolve));
    expect(warn).toHaveBeenCalled();
  });
});
