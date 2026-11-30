import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentUser } from './current-user.decorator';
import { Role } from '../enums/enums';
import { httpContext } from '../../../test/support/unit';

type Factory = (data: unknown, ctx: unknown) => unknown;

function factoryOf(): Factory {
  class Probe {
    handler(@CurrentUser() user: unknown) {
      return user;
    }
  }
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    Probe,
    'handler',
  ) as Record<string, { factory: Factory }>;
  return Object.values(metadata)[0].factory;
}

describe('CurrentUser', () => {
  const factory = factoryOf();
  const user = { user_id: 4, email: 'a@b.c', role: Role.MANAGER };

  it('returns the whole authenticated user', () => {
    expect(factory(undefined, httpContext({ user }))).toEqual(user);
  });

  it('returns a single field when one is asked for', () => {
    expect(factory('user_id', httpContext({ user }))).toBe(4);
    expect(factory('role', httpContext({ user }))).toBe(Role.MANAGER);
  });

  it('returns undefined on a public route without a user', () => {
    expect(factory('user_id', httpContext({}))).toBeUndefined();
  });
});
