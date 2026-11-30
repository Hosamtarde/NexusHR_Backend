import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationType } from '../../common/enums/enums';

const SECRET = 'gateway-secret';

describe('NotificationsGateway', () => {
  const jwt = new JwtService({ secret: SECRET });
  let gateway: NotificationsGateway;
  let emitted: { rooms: string | string[]; event: string; payload: unknown }[];

  beforeEach(() => {
    gateway = new NotificationsGateway(jwt, {
      get: () => SECRET,
    } as never);
    emitted = [];
    (gateway as unknown as { server: unknown }).server = {
      to: (rooms: string | string[]) => ({
        emit: (event: string, payload: unknown) =>
          emitted.push({ rooms, event, payload }),
      }),
    };
  });

  const socket = (handshake: {
    auth?: Record<string, unknown>;
    headers?: Record<string, unknown>;
  }) => {
    const state = {
      joined: [] as string[],
      disconnected: false,
      data: {} as Record<string, unknown>,
    };
    const client = {
      id: 'sock-1',
      handshake: {
        auth: handshake.auth ?? {},
        headers: handshake.headers ?? {},
      },
      data: state.data,
      join: (room: string) => {
        state.joined.push(room);
        return Promise.resolve();
      },
      disconnect: () => {
        state.disconnected = true;
      },
    } as unknown as Socket;
    return { client, state };
  };

  it('joins the user room when the auth token is valid', async () => {
    const token = await jwt.signAsync({ sub: 7 });
    const { client, state } = socket({ auth: { token } });

    await gateway.handleConnection(client);

    expect(state.joined).toEqual(['user:7']);
    expect(state.data.userId).toBe(7);
    expect(state.disconnected).toBe(false);
  });

  it('accepts a "Bearer" prefixed token in the authorization header', async () => {
    const token = await jwt.signAsync({ sub: 9 });
    const { client, state } = socket({
      headers: { authorization: `Bearer ${token}` },
    });
    await gateway.handleConnection(client);
    expect(state.joined).toEqual(['user:9']);
  });

  it('disconnects a socket without a token', async () => {
    const { client, state } = socket({});
    await gateway.handleConnection(client);
    expect(state.disconnected).toBe(true);
    expect(state.joined).toEqual([]);
  });

  it('disconnects a socket with a token signed by someone else', async () => {
    const forged = await jwt.signAsync({ sub: 7 }, { secret: 'other' });
    const { client, state } = socket({ auth: { token: forged } });
    await gateway.handleConnection(client);
    expect(state.disconnected).toBe(true);
  });

  it('disconnects a socket with an expired token', async () => {
    const expired = await jwt.signAsync({ sub: 7 }, { expiresIn: -10 });
    const { client, state } = socket({ auth: { token: expired } });
    await gateway.handleConnection(client);
    expect(state.disconnected).toBe(true);
  });

  it('pushes to the rooms of the given users only', () => {
    const payload = {
      type: NotificationType.TASK_ASSIGNED,
      title: 't',
      message: 'm',
    };
    gateway.pushToUsers([7, 8], payload);
    gateway.pushToUser(9, payload);
    gateway.pushToUsers([], payload);

    expect(emitted).toEqual([
      { rooms: ['user:7', 'user:8'], event: 'notification', payload },
      { rooms: 'user:9', event: 'notification', payload },
    ]);
  });

  it('handles a disconnect with or without a user', () => {
    const { client } = socket({});
    expect(() => gateway.handleDisconnect(client)).not.toThrow();
    (client.data as { userId?: number }).userId = 7;
    expect(() => gateway.handleDisconnect(client)).not.toThrow();
  });
});
