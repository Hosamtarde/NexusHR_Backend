import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import { ActivityAction, Role } from '../../src/common/enums/enums';

describe('Employees lifecycle (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let hrToken: string;
  let created: { user_id: number };

  const newEmployee = {
    first_name: 'Rana',
    last_name: 'Saleh',
    email: 'rana.saleh@example.test',
    password: 'Welcome1',
    phone_number: '0599123456',
    position: 'QA Engineer',
    hire_date: '2026-01-15',
    basic_salary: 2800,
    employment_type: 'full_time',
  };

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    hrToken = await api.token(org.hr);
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  it('HR creates an employee, and a chat account is provisioned with the same password', async () => {
    const res = await api
      .call('post', '/employees', hrToken)
      .send({ ...newEmployee, department_id: org.engineering.department_id })
      .expect(201);
    created = data<{ user_id: number }>(res);
    expect(created).toMatchObject({
      department_id: org.engineering.department_id,
      position: 'QA Engineer',
    });
    await settle();

    const chatUser = [...ctx.chat.users.values()].find(
      (user) => user.email === newEmployee.email,
    );
    expect(chatUser?.password).toBe('Welcome1');
    const channel = [...ctx.chat.channels.entries()].find(([name]) =>
      name.includes(String(org.engineering.department_id)),
    );
    expect(channel?.[1].members.has(chatUser!._id)).toBe(true);
  });

  it('the new employee can log in as an employee and gets a chat session', async () => {
    const session = await api.login(newEmployee.email, 'Welcome1');
    expect(session.user).toMatchObject({
      user_id: created.user_id,
      role: Role.EMPLOYEE,
    });
    expect(session.chat).toMatchObject({
      user_id: expect.stringMatching(/^rc-/) as unknown,
    });
  });

  it('HR reads the employee with user and department, never the password', async () => {
    const res = await api
      .call('get', `/employees/${created.user_id}`, hrToken)
      .expect(200);
    const body = data<{
      user: Record<string, unknown>;
      department: { department_name: string };
    }>(res);
    expect(body.user).toMatchObject({ email: newEmployee.email, status: true });
    expect(body.user).not.toHaveProperty('password');
    expect(body.department.department_name).toBe('Engineering');
  });

  it('HR updates the job and the department; the chat channel follows', async () => {
    const res = await api
      .call('put', `/employees/${created.user_id}`, hrToken)
      .send({
        position: 'Senior QA',
        department_id: org.sales.department_id,
        last_name: 'Odeh',
      })
      .expect(200);
    expect(data(res)).toMatchObject({
      position: 'Senior QA',
      department_id: org.sales.department_id,
      basic_salary: '2800.00',
      user: { last_name: 'Odeh', first_name: 'Rana' },
    });
    await settle();
    expect(ctx.chat.callsTo('removeFromChannel')).toHaveLength(1);
  });

  it('refuses a second employee with the same email (409)', async () => {
    const res = await api
      .call('post', '/employees', hrToken)
      .send({ ...newEmployee, first_name: 'Other' })
      .expect(409);
    expect(message(res)).toBe('A user with this email already exists');
  });

  it.each([
    [
      'a missing position and a bad email',
      { position: undefined, email: 'nope' },
      ['email', 'position'],
    ],
    [
      'a short password and negative salary',
      { password: '123', basic_salary: -5 },
      ['password', 'basic_salary'],
    ],
    ['a field that is not part of the form', { role: 'hr_admin' }, ['role']],
  ])('rejects %s with 400', async (_, override, fields) => {
    const res = await api
      .call('post', '/employees', hrToken)
      .send({ ...newEmployee, email: 'x.valid@example.test', ...override })
      .expect(400);
    for (const field of fields) {
      expect(message(res)).toContain(field);
    }
  });

  it('shows a colleague card to an employee', async () => {
    const res = await api
      .call(
        'get',
        `/employees/${org.employee2.user_id}/card`,
        await api.token(org.employee),
      )
      .expect(200);
    expect(data(res)).toMatchObject({
      fullName: org.employee2.fullName,
      department: 'Engineering',
      managerName: org.manager.fullName,
      directReports: 0,
    });
  });

  describe('soft delete', () => {
    let employeeToken: string;

    beforeAll(async () => {
      employeeToken = (await api.login(newEmployee.email, 'Welcome1'))
        .access_token;
      await api.call('get', '/auth/me', employeeToken).expect(200);
      await api
        .call('delete', `/employees/${created.user_id}`, hrToken)
        .expect(200);
      await settle();
    });

    it('keeps the record for HR with the account switched off', async () => {
      const res = await api
        .call('get', `/employees/${created.user_id}`, hrToken)
        .expect(200);
      expect(data<{ user: { status: boolean } }>(res).user.status).toBe(false);
    });

    it('blocks the login of the deleted employee', async () => {
      const res = await api
        .call('post', '/auth/login')
        .send({ email: newEmployee.email, password: 'Welcome1' })
        .expect(401);
      expect(message(res)).toBe('Account is inactive');
    });

    it('hides the card and deactivates the chat account', async () => {
      await api
        .call('get', `/employees/${created.user_id}/card`, hrToken)
        .expect(404);
      expect(ctx.chat.callsTo('setUserActive').map((c) => c.args[1])).toEqual([
        false,
      ]);
    });

    // TODO: known gap. JwtStrategy caches each user for 30 seconds, so an
    // access token already in use keeps working for up to 30 seconds after
    // the account is deactivated.
    it.failing(
      'rejects the access token of the deleted employee right away',
      async () => {
        await api.call('get', '/auth/me', employeeToken).expect(401);
      },
    );
  });

  it('records the HR changes in the activity log', async () => {
    await settle();
    const res = await api
      .call('get', '/activity-logs?limit=50', hrToken)
      .expect(200);
    const entries = data<{
      data: {
        action: string;
        entity: string;
        entity_id: number | null;
        user_id: number;
      }[];
    }>(res)
      .data.filter((entry) => entry.entity === 'employees')
      .map((entry) => [entry.action, entry.entity_id, entry.user_id]);
    expect(entries).toEqual(
      expect.arrayContaining([
        [ActivityAction.CREATE, null, org.hr.user_id],
        [ActivityAction.UPDATE, created.user_id, org.hr.user_id],
        [ActivityAction.DELETE, created.user_id, org.hr.user_id],
      ]),
    );
  });

  it('does not log reads or failed changes', async () => {
    const before = data<{ total: number }>(
      await api.call('get', '/activity-logs', hrToken).expect(200),
    ).total;
    await api.call('get', '/employees', hrToken).expect(200);
    await api.call('post', '/employees', hrToken).send({}).expect(400);
    await settle();
    const after = data<{ total: number }>(
      await api.call('get', '/activity-logs', hrToken).expect(200),
    ).total;
    expect(after).toBe(before);
  });

  // TODO: known bug (see the integration test): an unknown department_id
  // reaches the database and comes back as a 500.
  it.failing('answers an unknown department with 400 or 404', async () => {
    const res = await api.call('post', '/employees', hrToken).send({
      ...newEmployee,
      email: 'dept.check@example.test',
      department_id: 999999,
    });
    expect([400, 404]).toContain(res.status);
  });
});
