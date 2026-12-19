import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { Response } from 'supertest';
import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser, TEST_PASSWORD } from '../support/factories';
import { Api, data, message, pdfBuffer } from '../support/e2e';
import {
  PlanStatus,
  RequestStatus,
  RequestType,
  ReviewStatus,
  Role,
} from '../../src/common/enums/enums';
import { UserEntity } from '../../src/modules/users/user.entity';
import { RequestEntity } from '../../src/modules/requests/request.entity';
import { AssignedTaskEntity } from '../../src/modules/tasks/assigned-task.entity';
import { NotificationEntity } from '../../src/modules/notifications/notification.entity';
import { RecruitmentEntity } from '../../src/modules/recruitment/recruitment.entity';

/**
 * Security tests that complete the auth, RBAC, rate-limit and validation
 * suites: injection, XSS, mass assignment, forged tokens, access to other
 * users' data, CORS, sensitive fields, body size and user enumeration.
 * The OWASP mapping of every test is in docs/SECURITY_TESTING.md.
 */

/** Every key and string value of a JSON body, at any depth. */
function walk(
  value: unknown,
  visit: (key: string | null, value: unknown) => void,
  key: string | null = null,
): void {
  visit(key, value);
  if (Array.isArray(value)) {
    value.forEach((item) => walk(item, visit));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walk(v, visit, k);
  }
}

const SECRET_KEYS =
  /^(password|password_hash|new_password|current_password|token_hash|refresh_token|refreshToken|chat_user_id|auth_token)$/i;
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;

/** The secret-looking fields found in a response body. */
function secretsIn(body: unknown): string[] {
  const found: string[] = [];
  walk(body, (key, value) => {
    // A documented key that is present but empty (chat_user_id: null after a
    // save, see SavedUserResponseDto) leaks nothing; a stored value does.
    if (key && SECRET_KEYS.test(key) && value !== null && value !== '') {
      found.push(key);
    }
    if (typeof value === 'string' && BCRYPT_HASH.test(value)) {
      found.push(`${key ?? '?'}=<bcrypt hash>`);
    }
  });
  return found;
}

const isJson = (res: Response) =>
  expect(res.headers['content-type']).toMatch(/^application\/json/);

describe('Security (e2e)', () => {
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
    await api.prepare(
      org.hr,
      org.manager,
      org.employee,
      org.employee2,
      org.otherManager,
      org.outsider,
    );
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const count = (entity: new () => object) =>
    ctx.dataSource.getRepository(entity).count();

  describe('SQL injection', () => {
    const PAYLOADS = [
      "' OR '1'='1",
      "' OR 1=1 -- ",
      '" OR ""="',
      "admin'--",
      "' UNION SELECT user_id, password FROM users -- ",
      '1; DROP TABLE users; --',
      "' AND SLEEP(5) -- ",
    ];

    it.each(PAYLOADS)(
      'login rejects %j in the email without reaching the database',
      async (payload) => {
        const res = await api
          .call('post', '/auth/login')
          .send({ email: payload, password: TEST_PASSWORD });
        expect(res.status).toBe(400);
        expect(message(res)).toContain('Please provide a valid email');
      },
    );

    it.each(PAYLOADS)(
      'login treats %j in the password as a wrong password',
      async (payload) => {
        const res = await api
          .call('post', '/auth/login')
          .send({ email: org.hr.email, password: `${payload}xxxxxx` })
          .expect(401);
        expect(message(res)).toBe('Invalid email or password');
      },
    );

    it('login rejects an injection hidden in a syntactically valid email', async () => {
      const res = await api.call('post', '/auth/login').send({
        email: `"' OR 1=1 -- "@example.test`,
        password: 'x'.repeat(8),
      });
      expect([400, 401]).toContain(res.status);
      expect(res.body).not.toHaveProperty('data');
    });

    it('a payload in the search text matches nothing and leaks nothing', async () => {
      for (const payload of PAYLOADS) {
        const res = await api
          .by(org.employee, 'get', '/org-chart/list')
          .query({ q: payload })
          .expect(200);
        const body = data<{ data: unknown[]; total: number }>(res);
        expect(body.total).toBe(0);
        expect(body.data).toEqual([]);
        expect(secretsIn(res.body)).toEqual([]);
      }
    });

    it('a UNION in the search text does not add rows', async () => {
      const all = data<{ total: number }>(
        await api.by(org.employee, 'get', '/org-chart/list').expect(200),
      );
      const res = await api
        .by(org.employee, 'get', '/org-chart/list')
        .query({ q: "%' UNION SELECT email, password FROM users -- " })
        .expect(200);
      expect(data<{ total: number }>(res).total).toBe(0);
      expect(all.total).toBeGreaterThan(0);
    });

    it.each([
      ['/org-chart/list', { departmentId: '1 OR 1=1' }],
      ['/org-chart/list', { managerId: '1) OR (1=1' }],
      ['/requests', { page: '1; DROP TABLE requests' }],
      ['/requests', { limit: '10 UNION SELECT 1' }],
      ['/leave-balances/me', { year: '2026 OR 1=1' }],
    ])('%s rejects the numeric filter %j with 400', async (path, query) => {
      const res = await api.by(org.manager, 'get', path).query(query);
      expect(res.status).toBe(400);
      isJson(res);
    });

    it.each([
      { from: "2026-01-01' OR '1'='1", to: '2026-12-31' },
      { from: '2026-01-01', to: "2026-12-31'; DROP TABLE attendance; --" },
      { from: '2026-01-01', to: '2026-12-31', departmentId: '1 OR 1=1' },
      { from: '2026-01-01', to: '2026-12-31', format: "json' --" },
    ])('report filters reject %j with 400', async (query) => {
      await api
        .by(org.hr, 'get', '/reports/attendance')
        .query(query)
        .expect(400);
    });

    it.each([
      '/requests/1%20OR%201=1',
      '/tasks/1;DROP%20TABLE%20tasks',
      "/payroll/employee/1'--",
      '/employees/1%20UNION%20SELECT%201',
    ])('rejects the path parameter in %s with 400', async (path) => {
      await api.by(org.hr, 'get', path).expect(400);
    });

    it('unreadOnly accepts only "true", anything else lists the own notifications', async () => {
      await factory.notification({ userId: org.employee.user_id });
      await factory.notification({ userId: org.employee2.user_id });
      const res = await api
        .by(org.employee, 'get', '/notifications')
        .query({ unreadOnly: "true' OR '1'='1" })
        .expect(200);
      const rows = data<{ data: { user_id: number }[] }>(res).data;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.user_id === org.employee.user_id)).toBe(
        true,
      );
    });

    it('the users table is intact after every payload', async () => {
      expect(await count(UserEntity)).toBeGreaterThanOrEqual(7);
      await api.login(org.hr.email);
    });
  });

  describe('XSS payloads are stored and returned as plain data', () => {
    const SCRIPT = '<script>alert("xss")</script>';
    const IMG = '<img src=x onerror=alert(1)>';

    it('a profile name with markup comes back unchanged as JSON', async () => {
      const res = await api
        .by(org.employee2, 'put', '/users/me')
        .send({ first_name: SCRIPT, last_name: IMG })
        .expect(200);
      isJson(res);
      expect(res.headers['x-content-type-options']).toBe('nosniff');

      const card = await api
        .by(org.hr, 'get', `/employees/${org.employee2.user_id}`)
        .expect(200);
      isJson(card);
      expect(JSON.stringify(card.body)).toContain(JSON.stringify(SCRIPT));
      expect(
        data<{ user: { first_name: string; last_name: string } }>(card).user,
      ).toMatchObject({ first_name: SCRIPT, last_name: IMG });

      const list = await api
        .by(org.manager, 'get', '/org-chart/list')
        .query({ q: 'script' })
        .expect(200);
      const people = data<{ data: { full_name?: string; name?: string }[] }>(
        list,
      ).data;
      expect(JSON.stringify(people)).toContain('<script>');
    });

    it('a request title and reason with markup come back unchanged', async () => {
      const created = await api
        .by(org.employee, 'post', '/requests')
        .send({
          request_type: RequestType.CUSTOM,
          request_title: IMG,
          reason: SCRIPT,
        })
        .expect(201);
      const id = data<{ request_id: number }>(created).request_id;

      const res = await api
        .by(org.manager, 'get', `/requests/${id}`)
        .expect(200);
      isJson(res);
      expect(data(res)).toMatchObject({ request_title: IMG, reason: SCRIPT });
    });

    it('an applicant name with markup is escaped in the mail sent to the applicant', async () => {
      const res = await api
        .call('post', '/recruitment/apply')
        .field('applicant_name', SCRIPT)
        .field('email', 'xss.applicant@example.test')
        .field('applied_position', IMG)
        .attach('cv_file', pdfBuffer(), {
          filename: 'cv.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      const id = data<{ application_id: number }>(res).application_id;

      const listed = await api.by(org.hr, 'get', `/recruitment/${id}`);
      expect(data(listed)).toMatchObject({
        applicant_name: SCRIPT,
        applied_position: IMG,
      });

      await api
        .by(org.hr, 'put', `/recruitment/${id}/status`)
        .send({ status: 'rejected' })
        .expect(200);
      await settle();
      const mail = ctx.mails.find((m) => m.to === 'xss.applicant@example.test');
      expect(mail?.html).toBeDefined();
      expect(mail!.html).not.toContain('<script>');
      expect(mail!.html).not.toContain('<img src=x');
      expect(mail!.html).toContain('&lt;script&gt;');

      // removes the uploaded CV as well
      await api.by(org.hr, 'delete', `/recruitment/${id}`).expect(200);
    });

    it('reflects nothing executable from an unknown URL', async () => {
      const res = await api
        .call('get', `/nothing/${encodeURIComponent(SCRIPT)}`)
        .expect(404);
      isJson(res);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toContain(
        "default-src 'self'",
      );
    });

    it('reflects an unknown query parameter only inside a JSON message', async () => {
      const res = await api
        .by(org.hr, 'get', '/departments')
        .query({ [SCRIPT]: '1' })
        .expect(400);
      isJson(res);
      expect(message(res)).toContain('should not exist');
    });
  });

  describe('mass assignment', () => {
    it.each([
      [{ role: Role.HR_ADMIN }],
      [{ status: false }],
      [{ user_id: 1 }],
      [{ email: 'taken.over@example.test' }],
      [{ password: 'NewPassw0rd!' }],
    ])('PUT /users/me refuses %j', async (body) => {
      const res = await api
        .by(org.employee, 'put', '/users/me')
        .send({ first_name: 'Eyad', ...body })
        .expect(400);
      expect(message(res)).toContain('should not exist');

      const me = data<{ role: Role; email: string; status: boolean }>(
        await api.by(org.employee, 'get', '/auth/me').expect(200),
      );
      expect(me).toMatchObject({
        role: Role.EMPLOYEE,
        email: org.employee.email,
        status: true,
      });
    });

    it.each([
      [{ user_id: 0 }],
      [{ request_status: RequestStatus.APPROVED }],
      [{ reviewed_by: 0 }],
    ])('POST /requests refuses %j', async (extra) => {
      const body: Record<string, unknown> = { ...extra };
      if ('user_id' in body) body.user_id = org.employee2.user_id;
      if ('reviewed_by' in body) body.reviewed_by = org.hr.user_id;
      const before = await count(RequestEntity);
      await api
        .by(org.employee, 'post', '/requests')
        .send({
          request_type: RequestType.PERMISSION,
          reason: 'Doctor',
          ...body,
        })
        .expect(400);
      expect(await count(RequestEntity)).toBe(before);
    });

    it('PUT /tasks/:id/completion cannot name another assignee', async () => {
      const task = await factory.task({
        assignedBy: org.manager.user_id,
        assignees: [
          { userId: org.employee.user_id },
          { userId: org.employee2.user_id },
        ],
      });
      await api
        .by(org.employee, 'put', `/tasks/${task.task_id}/completion`)
        .send({ completion_percentage: 100, user_id: org.employee2.user_id })
        .expect(400);
      const other = await ctx.dataSource
        .getRepository(AssignedTaskEntity)
        .findOneByOrFail({
          task_id: task.task_id,
          user_id: org.employee2.user_id,
        });
      expect(Number(other.completion_percentage)).toBe(0);
    });

    it('PATCH /users/me/password cannot target another user', async () => {
      await api
        .by(org.employee, 'patch', '/users/me/password')
        .send({
          current_password: TEST_PASSWORD,
          new_password: 'Changed123!',
          user_id: org.hr.user_id,
        })
        .expect(400);
      await api.login(org.hr.email);
      await api.login(org.employee.email);
    });

    it('a job application cannot set its own status', async () => {
      const before = await count(RecruitmentEntity);
      await api
        .call('post', '/recruitment/apply')
        .field('applicant_name', 'Mass Assign')
        .field('email', 'mass.assign@example.test')
        .field('applied_position', 'QA')
        .field('application_status', 'accepted')
        .attach('cv_file', pdfBuffer(), {
          filename: 'cv.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);
      expect(await count(RecruitmentEntity)).toBe(before);
    });
  });

  describe('forged and misused tokens', () => {
    const b64 = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const hrClaims = () => ({
      sub: org.hr.user_id,
      email: org.hr.email,
      role: Role.HR_ADMIN,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 600,
    });

    it.each(['none', 'None', 'NONE'])(
      'rejects an unsigned token with alg "%s"',
      async (alg) => {
        const token = `${b64({ alg, typ: 'JWT' })}.${b64(hrClaims())}.`;
        await api.call('get', '/employees', token).expect(401);
      },
    );

    it('rejects a token signed with a guessed secret', async () => {
      for (const secret of ['secret', 'changeme', 'jwt_secret', '']) {
        const token = secret
          ? await jwt.signAsync(hrClaims(), { secret })
          : `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(hrClaims())}.AAAA`;
        await api.call('get', '/employees', token).expect(401);
      }
    });

    it('rejects an access-shaped token signed with the refresh secret', async () => {
      const token = await jwt.signAsync(hrClaims(), {
        secret: process.env.JWT_REFRESH_SECRET,
      });
      await api.call('get', '/employees', token).expect(401);
    });

    it('rejects a valid token whose payload was edited', async () => {
      const valid = await api.token(org.employee);
      const [header, payload, signature] = valid.split('.');
      const claims = JSON.parse(
        Buffer.from(payload, 'base64url').toString(),
      ) as Record<string, unknown>;
      const edited = b64({ ...claims, sub: org.hr.user_id });
      await api
        .call('get', '/employees', `${header}.${edited}.${signature}`)
        .expect(401);
    });

    const ghostToken = () =>
      jwt.signAsync(
        { ...hrClaims(), sub: 999999 },
        { secret: process.env.JWT_SECRET },
      );

    it('refuses a correctly signed token for a user that does not exist', async () => {
      const token = await ghostToken();
      for (const path of ['/auth/me', '/employees', '/payroll']) {
        const res = await api.call('get', path, token);
        // 404 "User #999999 not found" today, see the failing test below
        expect([401, 404]).toContain(res.status);
        expect(res.body).not.toHaveProperty('data');
      }
    });

    // TODO: known bug - JwtStrategy.validate expects usersService.findById to
    // return null for a missing user, but findById throws NotFoundException,
    // so the strategy's 401 branch is never reached and the API answers 404
    // "User #<id> not found" (src/modules/auth/jwt.strategy.ts:58,
    // src/modules/users/users.service.ts:41). Access is still refused.
    it.failing(
      'answers a token for a user that does not exist with 401',
      async () => {
        await api.call('get', '/auth/me', await ghostToken()).expect(401);
      },
    );

    it('accepts the token only in the Authorization header', async () => {
      const token = await api.token(org.hr);
      await api
        .call('get', '/auth/me')
        .query({ access_token: token })
        .expect(401);
      await api
        .call('get', '/auth/me')
        .set('Cookie', `access_token=${token}`)
        .expect(401);
    });
  });

  describe("access to other users' resources", () => {
    it("an employee cannot read a colleague's payslip by any route", async () => {
      const payslip = await factory.payroll({
        userId: org.employee2.user_id,
        month: '2026-03-01',
      });
      await factory.payroll({
        userId: org.employee.user_id,
        month: '2026-03-01',
      });
      await api
        .by(org.employee, 'get', `/payroll/${payslip.payroll_id}`)
        .expect(403);
      await api
        .by(org.employee, 'get', `/payroll/employee/${org.employee2.user_id}`)
        .expect(403);
      // a manager may not read the payslips of their own team either
      await api
        .by(org.manager, 'get', `/payroll/employee/${org.employee2.user_id}`)
        .expect(403);

      const mine = data<
        { user_id: number }[] | { data: { user_id: number }[] }
      >(await api.by(org.employee, 'get', '/payroll/me').expect(200));
      const rows = Array.isArray(mine) ? mine : mine.data;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.user_id === org.employee.user_id)).toBe(
        true,
      );
    });

    it("nobody, HR included, can read or delete another user's notification", async () => {
      const note = await factory.notification({
        userId: org.employee.user_id,
      });
      for (const user of [org.hr, org.manager, org.employee2]) {
        await api
          .by(user, 'patch', `/notifications/${note.notification_id}/read`)
          .expect(403);
        await api
          .by(user, 'delete', `/notifications/${note.notification_id}`)
          .expect(403);
        const listed = data<{ data: { notification_id: number }[] }>(
          await api.by(user, 'get', '/notifications').query({ limit: 100 }),
        ).data;
        expect(listed.map((n) => n.notification_id)).not.toContain(
          note.notification_id,
        );
      }
      const stored = await ctx.dataSource
        .getRepository(NotificationEntity)
        .findOneByOrFail({ notification_id: note.notification_id });
      expect(stored.is_read).toBe(false);
    });

    it('a task is visible and editable only by its assignees and their managers', async () => {
      const task = await factory.task({
        assignedBy: org.manager.user_id,
        assignees: [{ userId: org.employee.user_id }],
      });
      await api.by(org.employee, 'get', `/tasks/${task.task_id}`).expect(200);
      for (const user of [org.employee2, org.outsider]) {
        await api.by(user, 'get', `/tasks/${task.task_id}`).expect(403);
        await api
          .by(user, 'put', `/tasks/${task.task_id}/completion`)
          .send({ completion_percentage: 100 })
          .expect(403);
        const listed = data<{ data: { task_id: number }[] }>(
          await api.by(user, 'get', '/tasks').query({ limit: 100 }),
        ).data;
        expect(listed.map((t) => t.task_id)).not.toContain(task.task_id);
      }
      await api
        .by(org.otherManager, 'get', `/tasks/${task.task_id}`)
        .expect(403);
      await api
        .by(org.otherManager, 'put', `/tasks/${task.task_id}/status`)
        .send({ status: 'cancelled' })
        .expect(403);
      const assignment = await ctx.dataSource
        .getRepository(AssignedTaskEntity)
        .findOneByOrFail({ task_id: task.task_id });
      expect(Number(assignment.completion_percentage)).toBe(0);
    });

    it('a request is visible only to its owner, their reporting line and HR', async () => {
      const request = await factory.simpleRequest({
        userId: org.employee.user_id,
      });
      const path = `/requests/${request.request_id}`;
      await api.by(org.employee, 'get', path).expect(200);
      await api.by(org.manager, 'get', path).expect(200);
      await api.by(org.hr, 'get', path).expect(200);
      for (const user of [org.employee2, org.outsider, org.otherManager]) {
        await api.by(user, 'get', path).expect(403);
      }
      await api.by(org.employee2, 'delete', path).expect(403);
      await api
        .by(org.otherManager, 'put', `${path}/review`)
        .send({ status: RequestStatus.APPROVED })
        .expect(403);
      const stored = await ctx.dataSource
        .getRepository(RequestEntity)
        .findOneByOrFail({ request_id: request.request_id });
      expect(stored.request_status).toBe(RequestStatus.PENDING);
    });

    it('attendance of another user is refused outside the reporting line', async () => {
      await factory.attendance({
        userId: org.employee.user_id,
        date: '2026-03-02',
      });
      await factory.attendance({
        userId: org.outsider.user_id,
        date: '2026-03-02',
      });
      const path = `/attendance/employee/${org.employee.user_id}`;
      await api.by(org.employee, 'get', path).expect(200);
      await api.by(org.manager, 'get', path).expect(200);
      await api.by(org.employee2, 'get', path).expect(403);
      await api.by(org.otherManager, 'get', path).expect(403);

      const team = data<{ data: { user_id: number }[] }>(
        await api
          .by(org.manager, 'get', '/attendance')
          .query({ limit: 100 })
          .expect(200),
      ).data;
      expect(team.map((row) => row.user_id)).not.toContain(
        org.outsider.user_id,
      );
    });

    it('a performance review is visible only to the reviewed user, their managers and HR', async () => {
      const { plan } = await factory.plan({
        createdBy: org.hr.user_id,
        status: PlanStatus.ACTIVE,
        criteria: [{ weight: 100 }],
      });
      const review = await factory.review({
        planId: plan.plan_id,
        userId: org.employee.user_id,
        status: ReviewStatus.SUBMITTED,
        reviewedBy: org.manager.user_id,
        percentage: 80,
      });
      const path = `/performance/reviews/${review.review_id}`;
      await api.by(org.employee, 'get', path).expect(200);
      await api.by(org.employee2, 'get', path).expect(403);
      await api.by(org.outsider, 'get', path).expect(403);
      await api
        .by(
          org.employee2,
          'get',
          `/performance/reviews/employee/${org.employee.user_id}`,
        )
        .expect(403);
    });
  });

  describe('CORS', () => {
    const ALLOWED = 'http://localhost:5173';

    it('gives no CORS grant to a disallowed origin', async () => {
      const res = await api
        .by(org.hr, 'get', '/departments')
        .set('Origin', 'https://attacker.example');
      // The cors package sends Access-Control-Allow-Credentials on every
      // response; without Access-Control-Allow-Origin the browser still
      // blocks the page from reading the answer.
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers.vary).toContain('Origin');
    });

    it('refuses a credentialed preflight from a disallowed origin', async () => {
      const res = await api
        .call('options' as never, '/auth/login')
        .set('Origin', 'https://attacker.example')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it.each([
      'null',
      'http://localhost:5173.attacker.example',
      'http://LOCALHOST:5173',
    ])('does not grant the look-alike origin %s', async (origin) => {
      const res = await api.call('get', '/').set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('allows the configured front end with credentials', async () => {
      const res = await api
        .call('options' as never, '/auth/login')
        .set('Origin', ALLOWED)
        .set('Access-Control-Request-Method', 'POST');
      expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });
  });

  describe('secrets never appear in a response', () => {
    let fresh: SeededUser;

    beforeAll(async () => {
      fresh = await factory.user({
        role: Role.EMPLOYEE,
        departmentId: org.engineering.department_id,
        reportsTo: org.manager.user_id,
        chatUserId: 'rc-secret-check',
      });
      await factory.simpleRequest({ userId: fresh.user_id });
      await factory.payroll({ userId: fresh.user_id, month: '2026-04-01' });
      await factory.attendance({ userId: fresh.user_id, date: '2026-04-01' });
      await factory.task({
        assignedBy: org.manager.user_id,
        assignees: [{ userId: fresh.user_id }],
      });
      await factory.notification({ userId: fresh.user_id });
    });

    const HR_ROUTES = [
      '/auth/me',
      '/users/me',
      '/employees?limit=100',
      '/departments?limit=100',
      '/requests?limit=100',
      '/tasks?limit=100',
      '/payroll?limit=100',
      '/attendance?limit=100',
      '/leave-balances?limit=100',
      '/activity-logs?limit=100',
      '/recruitment?limit=100',
      '/org-chart',
      '/org-chart/list?limit=100',
      '/notifications?limit=100',
      '/performance/plans?limit=100',
      '/reports/dashboard',
      '/reports/attendance?from=2026-01-01&to=2026-12-31',
      '/reports/payroll?from=2026-01-01&to=2026-12-31',
    ];

    it.each(HR_ROUTES)('GET %s as HR', async (path) => {
      const res = await api.by(org.hr, 'get', path).expect(200);
      expect(secretsIn(res.body)).toEqual([]);
    });

    it('the single-record routes as HR', async () => {
      for (const path of [
        `/employees/${fresh.user_id}`,
        `/employees/${fresh.user_id}/card`,
        `/org-chart/${fresh.user_id}`,
        `/payroll/employee/${fresh.user_id}`,
        `/attendance/employee/${fresh.user_id}`,
      ]) {
        const res = await api.by(org.hr, 'get', path).expect(200);
        expect({ path, found: secretsIn(res.body) }).toEqual({
          path,
          found: [],
        });
      }
    });

    it.each([
      '/auth/me',
      '/users/me',
      '/requests',
      '/tasks',
      '/payroll/me',
      '/org-chart/me',
      '/org-chart/list',
    ])('GET %s as an employee', async (path) => {
      const res = await api.by(org.employee, 'get', path).expect(200);
      expect(secretsIn(res.body)).toEqual([]);
    });

    it('the write routes do not echo a password', async () => {
      const created = await api
        .by(org.hr, 'post', '/employees')
        .send({
          first_name: 'Sec',
          last_name: 'Check',
          email: 'sec.check@example.test',
          password: 'Welcome1',
          phone_number: '0599123456',
          position: 'QA Engineer',
          hire_date: '2026-01-15',
          basic_salary: 2800,
          employment_type: 'full_time',
          department_id: org.engineering.department_id,
        })
        .expect(201);
      expect(secretsIn(created.body)).toEqual([]);
      const id = data<{ user_id: number }>(created).user_id;
      await ctx.dataSource
        .getRepository(UserEntity)
        .update(id, { chat_user_id: 'rc-stored-secret' });

      const responses = {
        'PATCH /users/:id/password': await api
          .by(org.hr, 'patch', `/users/${id}/password`)
          .send({ new_password: 'Another1!' }),
        'PATCH /users/:id/role': await api
          .by(org.hr, 'patch', `/users/${id}/role`)
          .send({ role: Role.MANAGER }),
        'PUT /employees/:id': await api
          .by(org.hr, 'put', `/employees/${id}`)
          .send({ position: 'Lead' }),
        'PUT /users/me': await api
          .by(org.employee, 'put', '/users/me')
          .send({ first_name: 'Eyad' }),
      };
      const found = Object.entries(responses).map(([route, res]) => ({
        route,
        status: res.status,
        secrets: secretsIn(res.body),
      }));
      for (const entry of found) {
        expect(entry.status).toBeLessThan(300);
        expect(entry.secrets).toEqual([]);
      }
      for (const res of Object.values(responses)) {
        expect(JSON.stringify(res.body)).not.toContain('rc-stored-secret');
      }
    });

    it('login returns the tokens but never the password hash', async () => {
      const res = await api
        .call('post', '/auth/login')
        .send({ email: org.employee.email, password: TEST_PASSWORD })
        .expect(200);
      const found = secretsIn(res.body).filter(
        (key) => !['refresh_token', 'auth_token'].includes(key),
      );
      expect(found).toEqual([]);
      expect(JSON.stringify(res.body)).not.toContain(TEST_PASSWORD);
    });

    it('an error response carries no stack trace or SQL', async () => {
      const res = await api
        .by(org.hr, 'post', '/employees')
        .send({
          first_name: 'Dup',
          last_name: 'Mail',
          email: org.employee.email,
          password: 'Welcome1',
          phone_number: '0599123456',
          position: 'QA',
          hire_date: '2026-01-15',
          basic_salary: 2800,
          employment_type: 'full_time',
          department_id: org.engineering.department_id,
        })
        .expect(409);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(
        /node_modules|\bat \w+ \(|ER_DUP_ENTRY|INSERT INTO/,
      );
    });
  });

  describe('oversized and malformed bodies', () => {
    const oversizedLogin = () =>
      api
        .call('post', '/auth/login')
        .set('Content-Type', 'application/json')
        .send(
          JSON.stringify({
            email: org.employee.email,
            password: 'x'.repeat(200 * 1024),
          }),
        );

    it('refuses a JSON body over the 100 kB parser limit before any handler runs', async () => {
      const res = await oversizedLogin();
      // 500 today, see the failing test below
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body).not.toHaveProperty('data');
      expect(JSON.stringify(res.body)).not.toMatch(/node_modules|\bat \w+ \(/);
    });

    it('stores nothing from a 1 MB request reason', async () => {
      const before = await count(RequestEntity);
      const res = await api.by(org.employee, 'post', '/requests').send({
        request_type: RequestType.PERMISSION,
        reason: 'x'.repeat(1024 * 1024),
      });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(await count(RequestEntity)).toBe(before);
    });

    // TODO: known bug - body-parser rejects a JSON body over 100 kB with a
    // PayloadTooLargeError (status 413), but HttpExceptionFilter catches every
    // exception and turns anything that is not an HttpException into 500
    // "Internal server error", and logs it as a server error
    // (src/common/filters/http-exception.filter.ts:20-23).
    it.failing(
      'answers a JSON body over the parser limit with 413',
      async () => {
        await oversizedLogin().expect(413);
      },
    );

    it('refuses a CV over 5 MB with 413', async () => {
      const big = Buffer.concat([
        pdfBuffer(),
        Buffer.alloc(5 * 1024 * 1024 + 1),
      ]);
      const res = await api
        .call('post', '/recruitment/apply')
        .field('applicant_name', 'Big File')
        .field('email', 'big.file@example.test')
        .field('applied_position', 'QA')
        .attach('cv_file', big, {
          filename: 'cv.pdf',
          contentType: 'application/pdf',
        });
      expect(res.status).toBe(413);
    });

    it('answers malformed JSON with 400, not 500', async () => {
      const res = await api
        .call('post', '/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email": "a@b.c", "password": ');
      expect(res.status).toBe(400);
    });

    it('keeps serving after the oversized requests', async () => {
      await api.login(org.employee.email);
    });
  });

  describe('user enumeration', () => {
    const attempt = (email: string, password: string) =>
      api.call('post', '/auth/login').send({ email, password });

    const comparable = (res: Response) => ({
      status: res.status,
      message: message(res),
      keys: Object.keys(res.body as object).sort(),
    });

    it('answers an unknown email and a wrong password identically', async () => {
      const unknown = await attempt('nobody.here@example.test', 'Wrong123!');
      const wrong = await attempt(org.employee.email, 'Wrong123!');
      expect(comparable(unknown)).toEqual(comparable(wrong));
      expect(comparable(unknown)).toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });
    });

    it('answers the same for a known email in another letter case', async () => {
      const res = await attempt(org.employee.email.toUpperCase(), 'Wrong123!');
      expect(comparable(res)).toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });
    });

    // AuthService.login checks the password before user.status, so only
    // someone who knows the password learns that the account is inactive.
    it('answers a deactivated account with a wrong password like an unknown email', async () => {
      const inactive = await factory.user({ status: false });
      const unknown = await attempt('nobody.here@example.test', 'Wrong123!');
      const res = await attempt(inactive.email, 'Wrong123!');
      expect(comparable(res)).toEqual(comparable(unknown));
      expect(comparable(res)).toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });
    });

    // An unknown email is compared against a dummy hash of the production
    // cost (10), so it pays for one bcrypt comparison like a wrong password.
    // Before, it answered in a few milliseconds against tens for a wrong
    // password. Medians of 9 attempts and a 0.5 factor leave a wide margin:
    // the test only fails if one bcrypt comparison is skipped again.
    it('takes about as long for an unknown email as for a wrong password', async () => {
      const known = await factory.user({ email: 'timing@example.test' });
      await ctx.dataSource.getRepository(UserEntity).update(known.user_id, {
        password: bcrypt.hashSync('Secret123!', 10),
      });

      const median = async (email: string) => {
        const times: number[] = [];
        for (let i = 0; i < 9; i++) {
          const start = process.hrtime.bigint();
          await attempt(email, 'Wrong123!').expect(401);
          times.push(Number(process.hrtime.bigint() - start) / 1e6);
        }
        return times.sort((a, b) => a - b)[4];
      };
      // warm-up, so the one-time creation of the dummy hash is not measured
      await attempt('nobody.warmup@example.test', 'Wrong123!').expect(401);
      const wrongPassword = await median(known.email);
      const unknownEmail = await median('nobody.timing@example.test');
      expect(unknownEmail).toBeGreaterThan(wrongPassword * 0.5);
    });
  });
});
