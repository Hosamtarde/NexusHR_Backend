import {
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { Role } from '../../common/enums/enums';

describe('JwtStrategy.validate', () => {
  let lookups: number;
  let lookupError: Error | null;
  let user: { user_id: number; email: string; role: Role; status: boolean };
  let strategy: JwtStrategy;
  const payload = { sub: 5, email: 'm@example.test', role: Role.MANAGER };

  beforeEach(() => {
    lookups = 0;
    lookupError = null;
    user = {
      user_id: 5,
      email: 'm@example.test',
      role: Role.MANAGER,
      status: true,
    };
    const usersService = {
      findById: () => {
        lookups += 1;
        return lookupError
          ? Promise.reject(lookupError)
          : Promise.resolve(user);
      },
    };
    strategy = new JwtStrategy(
      { getOrThrow: () => 'secret' } as never,
      usersService as never,
    );
  });

  afterEach(() => jest.useRealTimers());

  it('returns the user as stored, not as claimed in the token', async () => {
    user.role = Role.EMPLOYEE;
    await expect(strategy.validate(payload)).resolves.toEqual({
      user_id: 5,
      email: 'm@example.test',
      role: Role.EMPLOYEE,
    });
  });

  it('rejects a deactivated account', async () => {
    user.status = false;
    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('answers a user that no longer exists with 401, not 404', async () => {
    lookupError = new NotFoundException('User #5 not found');
    await expect(strategy.validate(payload)).rejects.toThrow(
      new UnauthorizedException('Account is inactive or does not exist'),
    );
  });

  it('keeps the cache rules for a user that is removed while cached', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T10:00:00Z') });
    await strategy.validate(payload);
    lookupError = new NotFoundException('User #5 not found');

    // still served from the cache until it expires, as before
    await expect(strategy.validate(payload)).resolves.toMatchObject({
      user_id: 5,
    });
    expect(lookups).toBe(1);

    jest.setSystemTime(new Date('2026-11-30T10:00:31Z'));
    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
    // the failed lookup is not cached: the next request looks up again
    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(lookups).toBe(3);
  });

  it('lets other lookup errors through unchanged', async () => {
    const failure = new InternalServerErrorException('database down');
    lookupError = failure;
    await expect(strategy.validate(payload)).rejects.toBe(failure);
  });

  it('serves repeated requests from a 30 second cache', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T10:00:00Z') });
    await strategy.validate(payload);
    await strategy.validate(payload);
    expect(lookups).toBe(1);

    jest.setSystemTime(new Date('2026-11-30T10:00:31Z'));
    await strategy.validate(payload);
    expect(lookups).toBe(2);
  });

  it('stops accepting a deactivated account as soon as the change is announced', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T10:00:00Z') });
    await strategy.validate(payload);
    user.status = false;

    strategy.evict({ userId: 5 });

    await expect(strategy.validate(payload)).rejects.toThrow(
      'Account is inactive or does not exist',
    );
  });

  it('uses the new role right after a role change is announced', async () => {
    await strategy.validate(payload);
    user.role = Role.EMPLOYEE;
    strategy.evict({ userId: 5 });
    await expect(strategy.validate(payload)).resolves.toMatchObject({
      role: Role.EMPLOYEE,
    });
    expect(lookups).toBe(2);
  });

  it('keeps other users cached when one is evicted', async () => {
    await strategy.validate(payload);
    strategy.evict({ userId: 99 });
    await strategy.validate(payload);
    expect(lookups).toBe(1);
  });
});
