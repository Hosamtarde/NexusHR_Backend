import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { Role } from '../../common/enums/enums';

describe('JwtStrategy.validate', () => {
  let lookups: number;
  let user: { user_id: number; email: string; role: Role; status: boolean };
  let strategy: JwtStrategy;
  const payload = { sub: 5, email: 'm@example.test', role: Role.MANAGER };

  beforeEach(() => {
    lookups = 0;
    user = {
      user_id: 5,
      email: 'm@example.test',
      role: Role.MANAGER,
      status: true,
    };
    const usersService = {
      findById: () => {
        lookups += 1;
        return Promise.resolve(user);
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

  it('serves repeated requests from a 30 second cache', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T10:00:00Z') });
    await strategy.validate(payload);
    await strategy.validate(payload);
    expect(lookups).toBe(1);

    jest.setSystemTime(new Date('2026-11-30T10:00:31Z'));
    await strategy.validate(payload);
    expect(lookups).toBe(2);
  });

  it('keeps accepting a just-deactivated account until its cache entry expires', async () => {
    // Documents the trade-off of the cache: a deactivation or role change
    // takes up to 30 seconds to apply to tokens already in use.
    jest.useFakeTimers({ now: new Date('2026-11-30T10:00:00Z') });
    await strategy.validate(payload);
    user.status = false;

    await expect(strategy.validate(payload)).resolves.toMatchObject({
      user_id: 5,
    });

    jest.setSystemTime(new Date('2026-11-30T10:00:31Z'));
    await expect(strategy.validate(payload)).rejects.toThrow(
      'Account is inactive or does not exist',
    );
  });
});
