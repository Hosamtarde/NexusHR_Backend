import { JwtService } from '@nestjs/jwt';
import { createE2eContext, E2eContext } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, TEST_PASSWORD } from '../support/factories';
import { Api, data, LoginResult, message } from '../support/e2e';
import { Role } from '../../src/common/enums/enums';

describe('Auth (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let factory: Factory;
  let org: Org;
  const jwt = new JwtService();

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    factory = new Factory(ctx.dataSource);
    org = await factory.org();
  });

  afterAll(async () => {
    await ctx.close();
  });

  describe('POST /auth/login', () => {
    it('returns both tokens and the user profile', async () => {
      const res = await api
        .call('post', '/auth/login')
        .send({ email: org.employee.email, password: TEST_PASSWORD })
        .expect(200);
      const body = data<LoginResult>(res);
      expect(body.access_token.split('.')).toHaveLength(3);
      expect(body.refresh_token).not.toBe(body.access_token);
      // chat is the in-memory fake: the account is created on first login
      expect(body.chat).toEqual({
        user_id: expect.stringMatching(/^rc-/) as unknown,
        auth_token: expect.any(String) as unknown,
      });
      expect(body.user).toEqual({
        user_id: org.employee.user_id,
        first_name: 'Eyad',
        last_name: 'Test',
        email: org.employee.email,
        role: Role.EMPLOYEE,
      });
    });

    it.each([
      ['a wrong password', { password: 'WrongPass1' }],
      ['an unknown email', { email: 'nobody@example.test' }],
    ])('rejects %s with one generic message', async (_, override) => {
      const res = await api
        .call('post', '/auth/login')
        .send({
          email: org.employee.email,
          password: TEST_PASSWORD,
          ...override,
        })
        .expect(401);
      expect(message(res)).toBe('Invalid email or password');
    });

    it('rejects an inactive account', async () => {
      const inactive = await factory.user({ status: false });
      const res = await api
        .call('post', '/auth/login')
        .send({ email: inactive.email, password: TEST_PASSWORD })
        .expect(401);
      expect(message(res)).toBe('Account is inactive');
    });

    it('validates the body before anything else', async () => {
      const res = await api
        .call('post', '/auth/login')
        .send({ email: 'not-an-email', password: '1', extra: true })
        .expect(400);
      expect((res.body as { message: string[] }).message).toEqual(
        expect.arrayContaining([
          'property extra should not exist',
          'Please provide a valid email',
          'Password must be at least 6 characters',
        ]),
      );
    });
  });

  describe('protected routes', () => {
    it('GET /auth/me returns the signed-in user', async () => {
      const token = await api.token(org.manager);
      const res = await api.call('get', '/auth/me', token).expect(200);
      expect(data(res)).toMatchObject({
        user_id: org.manager.user_id,
        role: Role.MANAGER,
        status: true,
      });
      expect(data(res)).not.toHaveProperty('password');
    });

    it('rejects a request without a token', async () => {
      await api.call('get', '/auth/me').expect(401);
    });

    it('rejects a malformed token', async () => {
      await api.call('get', '/auth/me', 'not.a.jwt').expect(401);
    });

    it('rejects a token signed with another secret', async () => {
      const forged = await jwt.signAsync(
        { sub: org.hr.user_id, email: org.hr.email, role: Role.HR_ADMIN },
        { secret: 'not-the-server-secret' },
      );
      await api.call('get', '/auth/me', forged).expect(401);
    });

    it('rejects an expired token', async () => {
      const expired = await jwt.signAsync(
        {
          sub: org.employee.user_id,
          email: org.employee.email,
          role: Role.EMPLOYEE,
        },
        { secret: process.env.JWT_SECRET, expiresIn: -10 },
      );
      await api.call('get', '/auth/me', expired).expect(401);
    });

    it('does not accept a refresh token as an access token', async () => {
      const { refresh_token } = await api.login(org.employee.email);
      await api.call('get', '/auth/me', refresh_token).expect(401);
    });

    it('uses the role stored in the database, not the role claimed in the token', async () => {
      const tampered = await jwt.signAsync(
        {
          sub: org.employee2.user_id,
          email: org.employee2.email,
          role: Role.HR_ADMIN,
        },
        { secret: process.env.JWT_SECRET, expiresIn: 60 },
      );
      await api.call('get', '/employees', tampered).expect(403);
    });
  });

  describe('POST /auth/refresh', () => {
    it('rotates the pair and refuses the old refresh token afterwards', async () => {
      const first = await api.login(org.employee2.email);
      const rotated = data<LoginResult>(
        await api
          .call('post', '/auth/refresh')
          .send({ refresh_token: first.refresh_token })
          .expect(200),
      );
      expect(rotated.refresh_token).not.toBe(first.refresh_token);
      await api.call('get', '/auth/me', rotated.access_token).expect(200);

      const replay = await api
        .call('post', '/auth/refresh')
        .send({ refresh_token: first.refresh_token })
        .expect(401);
      expect(message(replay)).toBe('Invalid or expired refresh token');

      // the replay is treated as theft: the rotated token is revoked too
      await api
        .call('post', '/auth/refresh')
        .send({ refresh_token: rotated.refresh_token })
        .expect(401);
    });

    it('rejects garbage and a missing token', async () => {
      await api
        .call('post', '/auth/refresh')
        .send({ refresh_token: 'garbage' })
        .expect(401);
      await api.call('post', '/auth/refresh').send({}).expect(400);
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes the refresh tokens of the user', async () => {
      const session = await api.login(org.otherManager.email);
      await api.call('post', '/auth/logout', session.access_token).expect(200);
      await api
        .call('post', '/auth/refresh')
        .send({ refresh_token: session.refresh_token })
        .expect(401);
    });

    it('requires a token', async () => {
      await api.call('post', '/auth/logout').expect(401);
    });
  });
});
