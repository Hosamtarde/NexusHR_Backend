import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser, TEST_PASSWORD } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import { Role } from '../../src/common/enums/enums';

describe('Users and passwords (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    // the first login provisions each chat account in the fake Rocket.Chat
    await api.prepare(org.hr, org.manager, org.employee, org.employee2);
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const loginStatus = async (user: SeededUser, password: string) =>
    (
      await api
        .call('post', '/auth/login')
        .send({ email: user.email, password })
    ).status;

  const chatPasswordOf = (user: SeededUser) =>
    [...ctx.chat.users.values()].find((u) => u.email === user.email)?.password;

  describe('own password', () => {
    it('changes it; the old one stops working and the chat follows', async () => {
      await api
        .by(org.employee, 'patch', '/users/me/password')
        .send({ current_password: TEST_PASSWORD, new_password: 'BrandNew99' })
        .expect(200);

      expect(await loginStatus(org.employee, TEST_PASSWORD)).toBe(401);
      expect(await loginStatus(org.employee, 'BrandNew99')).toBe(200);
      expect(chatPasswordOf(org.employee)).toBe('BrandNew99');
    });

    it('requires the current password', async () => {
      const res = await api
        .by(org.employee2, 'patch', '/users/me/password')
        .send({ current_password: 'wrong-one', new_password: 'BrandNew99' })
        .expect(401);
      expect(message(res)).toBe('Current password is incorrect');
      expect(await loginStatus(org.employee2, TEST_PASSWORD)).toBe(200);
    });

    it('requires at least 8 characters', async () => {
      const res = await api
        .by(org.employee2, 'patch', '/users/me/password')
        .send({ current_password: TEST_PASSWORD, new_password: 'short' })
        .expect(400);
      expect(message(res)).toBe('new_password must be at least 8 characters');
    });
  });

  describe('password set by HR', () => {
    it('sets another user password and syncs the chat', async () => {
      await api
        .by(org.hr, 'patch', `/users/${org.employee2.user_id}/password`)
        .send({ new_password: 'ResetByHr1' })
        .expect(200);
      expect(await loginStatus(org.employee2, 'ResetByHr1')).toBe(200);
      expect(await loginStatus(org.employee2, TEST_PASSWORD)).toBe(401);
      expect(chatPasswordOf(org.employee2)).toBe('ResetByHr1');
    });

    it('enforces the minimum length', async () => {
      await api
        .by(org.hr, 'patch', `/users/${org.employee2.user_id}/password`)
        .send({ new_password: '1234567' })
        .expect(400);
    });

    it('is HR only', async () => {
      await api
        .by(org.manager, 'patch', `/users/${org.employee2.user_id}/password`)
        .send({ new_password: 'Sneaky123' })
        .expect(403);
      await api
        .by(org.employee, 'patch', `/users/${org.employee2.user_id}/password`)
        .send({ new_password: 'Sneaky123' })
        .expect(403);
    });

    it('returns 404 for an unknown or a deactivated user', async () => {
      await api
        .by(org.hr, 'patch', '/users/999999/password')
        .send({ new_password: 'Whatever1' })
        .expect(404);
      await ctx.dataSource.query(
        'UPDATE users SET status = false WHERE user_id = ?',
        [org.outsider.user_id],
      );
      await api
        .by(org.hr, 'patch', `/users/${org.outsider.user_id}/password`)
        .send({ new_password: 'Whatever1' })
        .expect(404);
    });
  });

  describe('profile and role', () => {
    it('returns the own profile without secrets', async () => {
      const res = await api.by(org.manager, 'get', '/users/me').expect(200);
      const me = data<Record<string, unknown>>(res);
      expect(me).toMatchObject({
        user_id: org.manager.user_id,
        role: Role.MANAGER,
      });
      expect(me).not.toHaveProperty('password');
      expect(me).not.toHaveProperty('chat_user_id');
    });

    it('updates the own profile and validates it', async () => {
      const res = await api
        .by(org.manager, 'put', '/users/me')
        .send({ phone_number: '+970 599 111 222' })
        .expect(200);
      expect(data(res)).toMatchObject({ phone_number: '+970 599 111 222' });
      await api
        .by(org.manager, 'put', '/users/me')
        .send({ phone_number: 'call me' })
        .expect(400);
      await api
        .by(org.manager, 'put', '/users/me')
        .send({ role: Role.HR_ADMIN })
        .expect(400);
    });

    it('lets HR change a role, but not their own', async () => {
      const res = await api
        .by(org.hr, 'patch', `/users/${org.employee2.user_id}/role`)
        .send({ role: Role.MANAGER })
        .expect(200);
      expect(data(res)).toMatchObject({ role: Role.MANAGER });
      const own = await api
        .by(org.hr, 'patch', `/users/${org.hr.user_id}/role`)
        .send({ role: Role.EMPLOYEE })
        .expect(400);
      expect(message(own)).toBe('You cannot change your own role');
      await api
        .by(org.hr, 'patch', `/users/${org.employee2.user_id}/role`)
        .send({ role: 'superuser' })
        .expect(400);
    });
  });
});
