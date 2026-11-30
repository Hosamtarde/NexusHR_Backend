import { createHash } from 'crypto';
import {
  createIntegrationContext,
  IntegrationContext,
  settle,
} from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, TEST_PASSWORD } from '../support/factories';
import { AuthService } from '../../src/modules/auth/auth.service';
import { TokenCleanupService } from '../../src/modules/auth/token-cleanup.service';
import { UsersService } from '../../src/modules/users/users.service';
import { ActivityLogsService } from '../../src/modules/activity-logs/activity-logs.service';
import { ChatCredentialsService } from '../../src/modules/rocketchat/chat-credentials.service';
import { ChatProvisioningService } from '../../src/modules/rocketchat/chat-provisioning.service';
import { RefreshTokenEntity } from '../../src/modules/auth/refresh-token.entity';
import { UserEntity } from '../../src/modules/users/user.entity';
import { ActivityLogEntity } from '../../src/modules/activity-logs/activity-log.entity';
import { ActivityAction } from '../../src/common/enums/enums';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000);

describe('Auth tokens, users and activity log (integration)', () => {
  let ctx: IntegrationContext;
  let factory: Factory;
  let org: Org;
  let auth: AuthService;

  beforeAll(async () => {
    ctx = await createIntegrationContext();
    auth = ctx.moduleRef.get(AuthService);
  });

  afterEach(() => settle());

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  beforeEach(async () => {
    await cleanDatabase(ctx.dataSource);
    ctx.chat.reset();
    ctx.chat.enabled = false;
    factory = new Factory(ctx.dataSource);
    org = await factory.org();
  });

  const tokens = () =>
    ctx.dataSource
      .getRepository(RefreshTokenEntity)
      .find({ order: { token_id: 'ASC' } });

  const login = () =>
    auth.login({ email: org.employee.email, password: TEST_PASSWORD });

  describe('refresh token storage', () => {
    it('stores the hash of the refresh token with a 7 day expiry', async () => {
      const { refresh_token } = await login();
      const [row] = await tokens();
      expect(row).toMatchObject({
        user_id: org.employee.user_id,
        token_hash: sha256(refresh_token),
        revoked_at: null,
      });
      const days = (row.expires_at.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThanOrEqual(7.001);
    });

    it('rotates on refresh and revokes every session when an old token is replayed', async () => {
      const first = await login();
      await login(); // second device
      const rotated = await auth.refreshToken(first.refresh_token);

      let rows = await tokens();
      expect(rows.map((r) => r.revoked_at === null)).toEqual([
        false,
        true,
        true,
      ]);

      await expect(auth.refreshToken(first.refresh_token)).rejects.toThrow();
      rows = await tokens();
      expect(rows.every((r) => r.revoked_at !== null)).toBe(true);
      await expect(auth.refreshToken(rotated.refresh_token)).rejects.toThrow();
    });

    it('revokes all sessions on logout', async () => {
      await login();
      await login();
      await auth.logout(org.employee.user_id);
      expect((await tokens()).every((r) => r.revoked_at !== null)).toBe(true);
    });

    it('cleans up only tokens that expired more than 30 days ago', async () => {
      const repo = ctx.dataSource.getRepository(RefreshTokenEntity);
      const add = (hash: string, expires: Date, revoked: Date | null = null) =>
        repo.save(
          repo.create({
            user_id: org.employee.user_id,
            token_hash: hash.padEnd(64, '0'),
            expires_at: expires,
            revoked_at: revoked,
          }),
        );
      await add('a', daysFromNow(-40));
      await add('b', daysFromNow(-10));
      await add('c', daysFromNow(5));
      await add('d', daysFromNow(5), new Date());

      await ctx.moduleRef.get(TokenCleanupService).removeExpiredTokens();

      expect((await tokens()).map((t) => t.token_hash[0])).toEqual([
        'b',
        'c',
        'd',
      ]);
    });

    it('deletes the tokens of a user that is hard-deleted', async () => {
      const temp = await factory.user({ profile: false });
      await auth.login({ email: temp.email, password: TEST_PASSWORD });
      await ctx.dataSource.query('DELETE FROM users WHERE user_id = ?', [
        temp.user_id,
      ]);
      expect(
        await ctx.dataSource
          .getRepository(RefreshTokenEntity)
          .countBy({ user_id: temp.user_id }),
      ).toBe(0);
    });
  });

  describe('hidden columns', () => {
    beforeEach(async () => {
      await ctx.dataSource
        .getRepository(UserEntity)
        .update(org.employee.user_id, { chat_user_id: 'rc-42' });
    });

    it('never loads chat_user_id or password unless asked', async () => {
      const users = ctx.moduleRef.get(UsersService);
      const plain = await users.findById(org.employee.user_id);
      expect(plain.chat_user_id).toBeUndefined();
      expect(plain.password).toBeUndefined();
      expect(JSON.parse(JSON.stringify(plain))).not.toHaveProperty('password');
    });

    it('loads chat_user_id when it is selected explicitly', async () => {
      const users = ctx.moduleRef.get(UsersService);
      expect(
        (await users.findByIdWithChat(org.employee.user_id)).chat_user_id,
      ).toBe('rc-42');
      const row = await ctx.dataSource.getRepository(UserEntity).findOne({
        where: { user_id: org.employee.user_id },
        select: { user_id: true, chat_user_id: true },
      });
      expect(row?.chat_user_id).toBe('rc-42');
    });

    it('loads the password hash for login only', async () => {
      const users = ctx.moduleRef.get(UsersService);
      const user = await users.findByEmailWithPassword(org.employee.email);
      expect(user?.password).toMatch(/^\$2[aby]\$/);
      expect(user?.chat_user_id).toBe('rc-42');
    });
  });

  describe('chat account SQL (fake Rocket.Chat, real database)', () => {
    beforeEach(() => {
      ctx.chat.enabled = true;
    });

    it('provisions an employee: stores the chat id and joins the department channel', async () => {
      await ctx.moduleRef
        .get(ChatProvisioningService)
        .provisionEmployee(org.employee.user_id, 'X1');
      const stored = await ctx.moduleRef
        .get(UsersService)
        .findByIdWithChat(org.employee.user_id);
      expect(stored.chat_user_id).toMatch(/^rc-/);
      const channel = [...ctx.chat.channels.values()][0];
      expect(channel.members.has(stored.chat_user_id!)).toBe(true);
    });

    it('links a legacy account found by email on login and syncs the password', async () => {
      await ctx.chat.createUser({
        username: 'legacy',
        name: 'Legacy',
        email: org.employee.email,
        password: 'old-chat-pass',
      });

      const result = await login();

      expect(result.chat).toEqual({
        user_id: 'rc-1',
        auth_token: 'token-rc-1',
      });
      const stored = await ctx.moduleRef
        .get(UsersService)
        .findByIdWithChat(org.employee.user_id);
      expect(stored.chat_user_id).toBe('rc-1');
      expect(ctx.chat.users.get('rc-1')?.password).toBe(TEST_PASSWORD);
    });

    it('syncs a changed password to the stored chat account', async () => {
      await ctx.moduleRef
        .get(ChatProvisioningService)
        .provisionEmployee(org.employee.user_id, 'X1');
      await expect(
        ctx.moduleRef
          .get(ChatCredentialsService)
          .syncPassword(org.employee.user_id, 'NewPass99'),
      ).resolves.toBe(true);
      expect([...ctx.chat.users.values()][0].password).toBe('NewPass99');
    });
  });

  describe('activity log', () => {
    it('writes an entry and lists it newest first with the actor', async () => {
      const logs = ctx.moduleRef.get(ActivityLogsService);
      await logs.record({
        user_id: org.hr.user_id,
        action: ActivityAction.CREATE,
        entity: 'employees',
        method: 'POST',
        path: '/employees',
      });
      await logs.record({
        user_id: org.hr.user_id,
        action: ActivityAction.DELETE,
        entity: 'employees',
        entity_id: org.employee.user_id,
        method: 'DELETE',
        path: `/employees/${org.employee.user_id}`,
      });

      const page = await logs.findAll({ page: 1, limit: 10 });
      expect(page.total).toBe(2);
      expect(page.data[0]).toMatchObject({
        action: ActivityAction.DELETE,
        entity_id: org.employee.user_id,
        user: { user_id: org.hr.user_id },
      });
    });

    it('keeps the entry, without an actor, when the user is hard-deleted', async () => {
      const temp = await factory.user({ profile: false });
      await ctx.moduleRef.get(ActivityLogsService).record({
        user_id: temp.user_id,
        action: ActivityAction.UPDATE,
        entity: 'users',
        method: 'PUT',
        path: '/users/me',
      });
      await ctx.dataSource.query('DELETE FROM users WHERE user_id = ?', [
        temp.user_id,
      ]);
      const [row] = await ctx.dataSource
        .getRepository(ActivityLogEntity)
        .find();
      expect(row.user_id).toBeNull();
    });
  });
});
