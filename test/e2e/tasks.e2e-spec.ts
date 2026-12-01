import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import { NotificationType, TaskStatus } from '../../src/common/enums/enums';

describe('Tasks (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let taskId: number;

  const newTask = (assignees: number[]) => ({
    task_title: 'Quarterly inventory',
    description: 'Count the stock',
    deadline: '2030-01-31',
    task_priority: 'high',
    assigned_user_ids: assignees,
  });

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    await api.prepare(
      org.hr,
      org.manager,
      org.otherManager,
      org.employee,
      org.employee2,
      org.outsider,
    );
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const typesOf = async (user: SeededUser) => {
    await settle();
    const res = await api.by(user, 'get', '/notifications').expect(200);
    return data<{ data: { type: string }[] }>(res).data.map((n) => n.type);
  };

  it('a manager creates a task for two team members, who are notified', async () => {
    const res = await api
      .by(org.manager, 'post', '/tasks')
      .send(newTask([org.employee.user_id, org.employee2.user_id]))
      .expect(201);
    const task = data<{
      task_id: number;
      task_status: string;
      assigned_by: number;
    }>(res);
    expect(task).toMatchObject({
      task_status: TaskStatus.TODO,
      assigned_by: org.manager.user_id,
    });
    taskId = task.task_id;
    expect(await typesOf(org.employee)).toContain(
      NotificationType.TASK_ASSIGNED,
    );
    expect(await typesOf(org.employee2)).toContain(
      NotificationType.TASK_ASSIGNED,
    );
  });

  it('the assignee sees the task; someone outside does not', async () => {
    const list = await api.by(org.employee, 'get', '/tasks').expect(200);
    expect(
      data<{ data: { task_id: number }[] }>(list).data.map((t) => t.task_id),
    ).toContain(taskId);
    await api.by(org.employee, 'get', `/tasks/${taskId}`).expect(200);
    await api.by(org.outsider, 'get', `/tasks/${taskId}`).expect(403);
    const outsiderList = await api
      .by(org.outsider, 'get', '/tasks')
      .expect(200);
    expect(data<{ total: number }>(outsiderList).total).toBe(0);
  });

  it('an assignee reports progress; a non-assignee cannot', async () => {
    const res = await api
      .by(org.employee, 'put', `/tasks/${taskId}/completion`)
      .send({ completion_percentage: 60 })
      .expect(200);
    expect(data(res)).toMatchObject({ completion_percentage: 60 });
    const denied = await api
      .by(org.outsider, 'put', `/tasks/${taskId}/completion`)
      .send({ completion_percentage: 10 })
      .expect(403);
    expect(message(denied)).toBe('You are not assigned to this task');
  });

  it('employees cannot change the status or edit the task', async () => {
    await api
      .by(org.employee, 'put', `/tasks/${taskId}/status`)
      .send({ status: TaskStatus.COMPLETED })
      .expect(403);
    await api
      .by(org.employee, 'put', `/tasks/${taskId}`)
      .send({ task_title: 'x' })
      .expect(403);
  });

  it('the manager changes the status and the assignees hear about it', async () => {
    const res = await api
      .by(org.manager, 'put', `/tasks/${taskId}/status`)
      .send({ status: TaskStatus.IN_PROGRESS })
      .expect(200);
    expect(data(res)).toMatchObject({ task_status: TaskStatus.IN_PROGRESS });
    expect(await typesOf(org.employee2)).toContain(
      NotificationType.TASK_STATUS_CHANGED,
    );
  });

  it('the manager edits the title and keeps the rest', async () => {
    const res = await api
      .by(org.manager, 'put', `/tasks/${taskId}`)
      .send({ task_title: 'Year-end inventory' })
      .expect(200);
    expect(data(res)).toMatchObject({
      task_title: 'Year-end inventory',
      description: 'Count the stock',
      task_priority: 'high',
    });
  });

  it('a manager outside the team cannot touch it', async () => {
    await api
      .by(org.otherManager, 'put', `/tasks/${taskId}/status`)
      .send({ status: TaskStatus.CANCELLED })
      .expect(403);
  });

  it('when everyone reaches 100% the manager is told', async () => {
    for (const user of [org.employee, org.employee2]) {
      await api
        .by(user, 'put', `/tasks/${taskId}/completion`)
        .send({ completion_percentage: 100 })
        .expect(200);
    }
    expect(await typesOf(org.manager)).toContain(
      NotificationType.TASK_COMPLETED,
    );
  });

  it('a manager can cancel a task', async () => {
    const created = data<{ task_id: number }>(
      await api
        .by(org.manager, 'post', '/tasks')
        .send(newTask([org.employee.user_id]))
        .expect(201),
    );
    const res = await api
      .by(org.manager, 'put', `/tasks/${created.task_id}/status`)
      .send({ status: TaskStatus.CANCELLED })
      .expect(200);
    expect(data(res)).toMatchObject({ task_status: TaskStatus.CANCELLED });
  });

  it.each([
    ['no assignee', { assigned_user_ids: [] }],
    ['a text assignee id', { assigned_user_ids: ['7'] }],
    ['an unknown priority', { task_priority: 'urgent' }],
    ['a bad deadline', { deadline: 'soon' }],
  ])('rejects a task with %s', async (_, override) => {
    await api
      .by(org.manager, 'post', '/tasks')
      .send({ ...newTask([org.employee.user_id]), ...override })
      .expect(400);
  });

  it('rejects completion above 100 and an unknown status', async () => {
    await api
      .by(org.employee, 'put', `/tasks/${taskId}/completion`)
      .send({ completion_percentage: 101 })
      .expect(400);
    await api
      .by(org.manager, 'put', `/tasks/${taskId}/status`)
      .send({ status: 'done' })
      .expect(400);
  });

  it('forbids a manager from assigning a task outside the team', async () => {
    const res = await api
      .by(org.manager, 'post', '/tasks')
      .send(newTask([org.employee.user_id, org.outsider.user_id]))
      .expect(403);
    expect(message(res)).toBe(
      `You can only assign tasks to people who report to you. Not in your team: ${org.outsider.user_id}`,
    );
  });

  it('lets HR assign a task to anyone', async () => {
    await api
      .by(org.hr, 'post', '/tasks')
      .send(newTask([org.outsider.user_id, org.employee.user_id]))
      .expect(201);
  });

  // TODO: known bug. assigned_tasks has no ON DELETE CASCADE, so deleting
  // any task with an assignee fails with a 500.
  it.failing('deletes a task', async () => {
    await api.by(org.manager, 'delete', `/tasks/${taskId}`).expect(200);
  });

  // TODO: known bug. Duplicate or unknown assignee ids are not checked and
  // reach the database (composite key / foreign key), giving a 500.
  it.failing('rejects a duplicate assignee id with 400', async () => {
    await api
      .by(org.manager, 'post', '/tasks')
      .send(newTask([org.employee.user_id, org.employee.user_id]))
      .expect(400);
  });

  it.failing('rejects an unknown assignee id with 400 or 404', async () => {
    const res = await api
      .by(org.manager, 'post', '/tasks')
      .send(newTask([999999]));
    expect([400, 404]).toContain(res.status);
  });

  it('shows what these three cases return today', async () => {
    const statuses = [
      (await api.by(org.manager, 'delete', `/tasks/${taskId}`)).status,
      (
        await api
          .by(org.manager, 'post', '/tasks')
          .send(newTask([org.employee.user_id, org.employee.user_id]))
      ).status,
      (await api.by(org.manager, 'post', '/tasks').send(newTask([999999])))
        .status,
    ];
    // the unknown id is outside the manager team, so the scope check answers
    expect(statuses).toEqual([500, 500, 403]);
  });
});
