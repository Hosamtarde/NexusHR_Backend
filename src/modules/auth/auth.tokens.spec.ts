import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { IsNull } from 'typeorm';
import { AuthService } from './auth.service';
import { Role } from '../../common/enums/enums';

const ACCESS_SECRET = 'unit-access-secret';
const REFRESH_SECRET = 'unit-refresh-secret';

interface StoredToken {
  user_id: number;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

// bcrypt stays real; compare is only wrapped so the calls can be counted.
jest.mock('bcrypt', () => {
  const actual: typeof bcrypt = jest.requireActual('bcrypt');
  return {
    ...actual,
    compare: jest.fn((data: string, hash: string) =>
      actual.compare(data, hash),
    ),
  };
});
const compare = bcrypt.compare as unknown as jest.Mock<
  Promise<boolean>,
  [string, string]
>;

/** Real JwtService and bcrypt; the refresh token table is an in-memory list. */
describe('AuthService token handling', () => {
  let jwt: JwtService;
  let tokens: StoredToken[];
  let users: Map<number, Record<string, unknown>>;
  let service: AuthService;

  beforeEach(async () => {
    jwt = new JwtService({
      secret: ACCESS_SECRET,
      signOptions: { expiresIn: '15m' },
    });
    tokens = [];
    const hash = await bcrypt.hash('Passw0rd!', 4);
    users = new Map([
      [
        7,
        {
          user_id: 7,
          first_name: 'Eyad',
          last_name: 'Test',
          email: 'eyad@example.test',
          role: Role.EMPLOYEE,
          status: true,
          password: hash,
          chat_user_id: null,
          phone_number: '0599',
          profile_image: null,
        },
      ],
    ]);

    const usersService = {
      findByEmailWithPassword: (email: string) =>
        Promise.resolve(
          [...users.values()].find((user) => user.email === email) ?? null,
        ),
      findByIdWithChat: (id: number) => Promise.resolve(users.get(id) ?? null),
      findById: (id: number) => Promise.resolve(users.get(id) ?? null),
    };
    const repo = {
      create: (value: StoredToken) => ({ ...value }),
      save: (value: StoredToken) => {
        if (!tokens.includes(value)) tokens.push(value);
        return Promise.resolve(value);
      },
      findOne: ({ where }: { where: { token_hash: string } }) =>
        Promise.resolve(
          tokens.find((token) => token.token_hash === where.token_hash) ?? null,
        ),
      update: (
        where: { user_id: number; revoked_at: unknown },
        patch: Partial<StoredToken>,
      ) => {
        expect(where.revoked_at).toEqual(IsNull());
        for (const token of tokens) {
          if (token.user_id === where.user_id && token.revoked_at === null) {
            Object.assign(token, patch);
          }
        }
        return Promise.resolve({ affected: 1 });
      },
    };
    const config = {
      getOrThrow: (key: string) =>
        ({
          JWT_REFRESH_SECRET: REFRESH_SECRET,
          JWT_REFRESH_EXPIRES_IN: '7d',
        })[key],
    };
    const chat = {
      loginWithSync: () => Promise.resolve(null),
      renewSession: () => Promise.resolve(null),
    };
    service = new AuthService(
      usersService as never,
      jwt,
      config as never,
      chat as never,
      repo as never,
    );
  });

  const login = () =>
    service.login({ email: 'eyad@example.test', password: 'Passw0rd!' });

  describe('login', () => {
    it('rejects an unknown email with the generic message', async () => {
      await expect(
        service.login({ email: 'nobody@example.test', password: 'Passw0rd!' }),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    });

    describe('one bcrypt comparison per attempt', () => {
      beforeEach(() => compare.mockClear());

      it('compares an unknown email against a dummy hash of the production cost', async () => {
        await expect(
          service.login({
            email: 'nobody@example.test',
            password: 'Passw0rd!',
          }),
        ).rejects.toThrow('Invalid email or password');

        expect(compare).toHaveBeenCalledTimes(1);
        expect(compare).toHaveBeenCalledWith(
          'Passw0rd!',
          expect.stringMatching(/^\$2[aby]\$10\$/),
        );
        await expect(compare.mock.results[0].value).resolves.toBe(false);
      });

      it('reuses the same dummy hash for every unknown email', async () => {
        for (const email of ['a@example.test', 'b@example.test']) {
          await expect(
            service.login({ email, password: 'Passw0rd!' }),
          ).rejects.toThrow('Invalid email or password');
        }
        const [first, second] = compare.mock.calls.map((call) => call[1]);
        expect(second).toBe(first);
      });

      it('also compares the password of an inactive account', async () => {
        users.get(7)!.status = false;
        await expect(login()).rejects.toThrow('Account is inactive');
        expect(compare).toHaveBeenCalledTimes(1);
      });
    });

    it('rejects a wrong password with the same generic message', async () => {
      await expect(
        service.login({ email: 'eyad@example.test', password: 'wrong-pass' }),
      ).rejects.toThrow('Invalid email or password');
      expect(tokens).toHaveLength(0);
    });

    it('rejects an inactive account only after the password is correct', async () => {
      users.get(7)!.status = false;
      await expect(login()).rejects.toThrow(
        new UnauthorizedException('Account is inactive'),
      );
      expect(tokens).toHaveLength(0);
    });

    it('answers a wrong password on an inactive account with the generic message', async () => {
      users.get(7)!.status = false;
      await expect(
        service.login({ email: 'eyad@example.test', password: 'wrong-pass' }),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    });

    it('signs an access token with the user claims and a jti', async () => {
      const result = await login();
      const claims = await jwt.verifyAsync<Record<string, unknown>>(
        result.access_token,
      );

      expect(claims).toMatchObject({
        sub: 7,
        email: 'eyad@example.test',
        role: Role.EMPLOYEE,
      });
      expect(claims.jti).toEqual(expect.any(String));
      expect(Number(claims.exp) - Number(claims.iat)).toBe(15 * 60);
      expect(result.user).not.toHaveProperty('password');
    });

    it('stores only the sha256 hash of the refresh token, with its expiry', async () => {
      const result = await login();

      expect(tokens).toHaveLength(1);
      expect(tokens[0].token_hash).toBe(sha256(result.refresh_token));
      expect(tokens[0].token_hash).not.toContain(result.refresh_token);
      const days =
        (tokens[0].expires_at.getTime() - Date.now()) / (24 * 3600 * 1000);
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThanOrEqual(7);
    });

    it('signs the refresh token with the refresh secret, not the access one', async () => {
      const result = await login();
      await expect(jwt.verifyAsync(result.refresh_token)).rejects.toThrow();
      await expect(
        jwt.verifyAsync(result.refresh_token, { secret: REFRESH_SECRET }),
      ).resolves.toMatchObject({ sub: 7 });
    });

    it('gives every token a different jti, even within the same second', async () => {
      const first = await login();
      const second = await login();
      const ids = [
        first.access_token,
        first.refresh_token,
        second.access_token,
        second.refresh_token,
      ].map((token) => jwt.decode<{ jti: string }>(token).jti);

      expect(new Set(ids).size).toBe(4);
    });
  });

  describe('refreshToken', () => {
    it('rotates: the old token is revoked and a new pair is issued', async () => {
      const first = await login();
      const second = await service.refreshToken(first.refresh_token);

      expect(second.refresh_token).not.toBe(first.refresh_token);
      expect(tokens).toHaveLength(2);
      expect(tokens[0].revoked_at).toBeInstanceOf(Date);
      expect(tokens[1].revoked_at).toBeNull();
    });

    it('treats reuse of a rotated token as theft and revokes every session', async () => {
      const first = await login();
      await service.refreshToken(first.refresh_token);

      await expect(service.refreshToken(first.refresh_token)).rejects.toThrow(
        'Invalid or expired refresh token',
      );
      expect(tokens.every((token) => token.revoked_at !== null)).toBe(true);
    });

    it('rejects a token signed with another secret', async () => {
      const forged = await jwt.signAsync({ sub: 7 }, { secret: 'attacker' });
      await expect(service.refreshToken(forged)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects an access token used as a refresh token', async () => {
      const { access_token } = await login();
      await expect(service.refreshToken(access_token)).rejects.toThrow(
        'Invalid or expired refresh token',
      );
    });

    it('rejects a token whose stored expiry has passed', async () => {
      const { refresh_token } = await login();
      tokens[0].expires_at = new Date(Date.now() - 1000);

      await expect(service.refreshToken(refresh_token)).rejects.toThrow(
        'Invalid or expired refresh token',
      );
    });

    it('rejects and revokes everything for a deactivated account', async () => {
      const { refresh_token } = await login();
      users.get(7)!.status = false;

      await expect(service.refreshToken(refresh_token)).rejects.toThrow(
        'Account is inactive or does not exist',
      );
      expect(tokens[0].revoked_at).toBeInstanceOf(Date);
    });
  });

  describe('logout', () => {
    it('revokes every active refresh token of the user', async () => {
      const a = await login();
      await login();

      await expect(service.logout(7)).resolves.toEqual({
        message: 'Logged out successfully',
      });
      expect(tokens.every((token) => token.revoked_at !== null)).toBe(true);
      await expect(service.refreshToken(a.refresh_token)).rejects.toThrow();
    });
  });

  describe('me', () => {
    it('returns the profile fields without the password', async () => {
      const me = await service.me(7);
      expect(me).toEqual({
        user_id: 7,
        first_name: 'Eyad',
        last_name: 'Test',
        email: 'eyad@example.test',
        role: Role.EMPLOYEE,
        phone_number: '0599',
        profile_image: null,
        status: true,
      });
    });

    it('rejects a user that no longer exists', async () => {
      await expect(service.me(999)).rejects.toThrow('Account does not exist');
    });
  });
});
