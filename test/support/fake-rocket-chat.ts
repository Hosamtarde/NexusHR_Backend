import type {
  ChatLoginResult,
  ChatSession,
  CreateChatUserInput,
  RocketChatChannel,
  RocketChatUser,
} from '../../src/modules/rocketchat/rocketchat.service';

export interface ChatCall {
  method: string;
  args: unknown[];
}

/**
 * In-memory stand-in for RocketChatService. No network. It behaves like a
 * small Rocket.Chat server: accounts, passwords and channels are kept in maps
 * so the sync logic can be checked end to end, and every call is recorded.
 */
export class FakeRocketChat {
  enabled = true;
  calls: ChatCall[] = [];
  users = new Map<
    string,
    { _id: string; username: string; email: string; password: string }
  >();
  channels = new Map<string, { _id: string; members: Set<string> }>();
  private seq = 0;

  reset(): void {
    this.enabled = true;
    this.calls = [];
    this.users.clear();
    this.channels.clear();
    this.seq = 0;
  }

  callsTo(method: string): ChatCall[] {
    return this.calls.filter((call) => call.method === method);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private record(method: string, ...args: unknown[]): void {
    this.calls.push({ method, args });
  }

  createUser(input: CreateChatUserInput): Promise<RocketChatUser | null> {
    this.record('createUser', { ...input, password: '***' });
    const taken = [...this.users.values()].some(
      (user) => user.username === input.username || user.email === input.email,
    );
    if (taken) return Promise.resolve(null);
    const user = {
      _id: `rc-${++this.seq}`,
      username: input.username,
      email: input.email,
      password: input.password,
    };
    this.users.set(user._id, user);
    return Promise.resolve({ _id: user._id, username: user.username });
  }

  findUser(
    email: string,
    username: string,
  ): Promise<{ user: RocketChatUser | null } | null> {
    this.record('findUser', email, username);
    const found = [...this.users.values()].find(
      (user) => user.email === email || user.username === username,
    );
    return Promise.resolve({
      user: found ? { _id: found._id, username: found.username } : null,
    });
  }

  setUserPassword(chatUserId: string, password: string): Promise<boolean> {
    this.record('setUserPassword', chatUserId);
    const user = this.users.get(chatUserId);
    if (!user) return Promise.resolve(false);
    user.password = password;
    return Promise.resolve(true);
  }

  createUserToken(chatUserId: string): Promise<ChatSession | null> {
    this.record('createUserToken', chatUserId);
    return Promise.resolve({
      user_id: chatUserId,
      auth_token: `token-${chatUserId}`,
    });
  }

  login(identifier: string, password: string): Promise<ChatLoginResult> {
    this.record('login', identifier);
    const user = [...this.users.values()].find(
      (candidate) => candidate.email === identifier,
    );
    if (!user || user.password !== password) {
      return Promise.resolve({ status: 'rejected' });
    }
    return Promise.resolve({
      status: 'ok',
      session: { user_id: user._id, auth_token: `token-${user._id}` },
    });
  }

  getUsername(chatUserId: string): Promise<string | null> {
    return Promise.resolve(this.users.get(chatUserId)?.username ?? null);
  }

  setUserActive(userId: string, active: boolean): Promise<boolean> {
    this.record('setUserActive', userId, active);
    return Promise.resolve(true);
  }

  getChannelByName(name: string): Promise<RocketChatChannel | null> {
    const channel = this.channels.get(name);
    return Promise.resolve(channel ? { _id: channel._id, name } : null);
  }

  createChannel(name: string): Promise<RocketChatChannel | null> {
    this.record('createChannel', name);
    const channel = { _id: `room-${++this.seq}`, members: new Set<string>() };
    this.channels.set(name, channel);
    return Promise.resolve({ _id: channel._id, name });
  }

  async ensureChannel(name: string): Promise<RocketChatChannel | null> {
    return (await this.getChannelByName(name)) ?? this.createChannel(name);
  }

  addToChannel(roomId: string, userId: string): Promise<boolean> {
    this.record('addToChannel', roomId, userId);
    for (const channel of this.channels.values()) {
      if (channel._id === roomId) channel.members.add(userId);
    }
    return Promise.resolve(true);
  }

  removeFromChannel(roomId: string, userId: string): Promise<boolean> {
    this.record('removeFromChannel', roomId, userId);
    for (const channel of this.channels.values()) {
      if (channel._id === roomId) channel.members.delete(userId);
    }
    return Promise.resolve(true);
  }

  sendDirectMessage(username: string, text: string): Promise<boolean> {
    this.record('sendDirectMessage', username, text);
    return Promise.resolve(true);
  }

  sendDirectMessageToUserId(
    chatUserId: string,
    text: string,
  ): Promise<boolean> {
    this.record('sendDirectMessageToUserId', chatUserId, text);
    return Promise.resolve(true);
  }

  sendToChannel(channelName: string, text: string): Promise<boolean> {
    this.record('sendToChannel', channelName, text);
    return Promise.resolve(true);
  }
}
