import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TasksService } from './tasks.service';
import { Role, TaskPriority, TaskStatus } from '../../common/enums/enums';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';
import { chainStub, repoStub, RepoStub } from '../../../test/support/unit';

describe('TasksService', () => {
  let tasks: RepoStub;
  let assigned: RepoStub;
  let created: Record<string, unknown>[];
  let events: { name: string; payload: Record<string, unknown> }[];
  let subtree: number[];
  let assignees: { user_id: number; completion_percentage: number }[];
  let deleted: [string, unknown][];
  let activeUsers: number[];
  let service: TasksService;

  const task = {
    task_id: 4,
    assigned_by: 2,
    task_title: 'Prepare report',
    description: 'Q4',
    deadline: '2026-12-01',
    task_priority: TaskPriority.HIGH,
    task_status: TaskStatus.TODO,
  };

  beforeEach(() => {
    tasks = repoStub();
    assigned = repoStub();
    created = [];
    events = [];
    subtree = [];
    assignees = [
      { user_id: 7, completion_percentage: 0 },
      { user_id: 8, completion_percentage: 0 },
    ];

    tasks.findOne.mockImplementation(
      ({ where }: { where: { task_id: number } }) =>
        Promise.resolve(where.task_id === 4 ? { ...task } : null),
    );
    assigned.find.mockImplementation(() => Promise.resolve(assignees));
    assigned.findOne.mockImplementation(
      ({ where }: { where: { user_id: number } }) =>
        Promise.resolve(
          assignees.find((row) => row.user_id === where.user_id) ?? null,
        ),
    );

    const manager = {
      create: (_entity: unknown, value: Record<string, unknown>) => value,
      save: (value: Record<string, unknown> | Record<string, unknown>[]) => {
        const rows = Array.isArray(value) ? value : [value];
        created.push(...rows);
        return Promise.resolve(
          Array.isArray(value) ? value : { task_id: 4, ...value },
        );
      },
    };
    deleted = [];
    activeUsers = [1, 2, 5, 7, 8, 9];
    const txManager = {
      ...manager,
      delete: (entity: { name: string }, where: unknown) => {
        deleted.push([entity.name, where]);
        return Promise.resolve();
      },
    };
    const dataSource = {
      transaction: (work: (m: typeof txManager) => Promise<unknown>) =>
        work(txManager),
      getRepository: () => ({
        find: ({ where }: { where: { user_id: { value: number[] } } }) =>
          Promise.resolve(
            where.user_id.value
              .filter((id) => activeUsers.includes(id))
              .map((id) => ({ user_id: id })),
          ),
      }),
    };
    const emitter = new EventEmitter2();
    emitter.onAny((name, payload) =>
      events.push({
        name: String(name),
        payload: payload as Record<string, unknown>,
      }),
    );
    const orgChart = { getSubtreeIds: () => Promise.resolve(subtree) };
    service = new TasksService(
      tasks as never,
      assigned as never,
      dataSource as never,
      emitter,
      orgChart as never,
    );
  });

  describe('create', () => {
    const newTask = (assignees: number[]) => ({
      task_title: 'Prepare report',
      description: 'Q4',
      deadline: '2026-12-01',
      task_priority: TaskPriority.HIGH,
      assigned_user_ids: assignees,
    });

    it('creates a to-do task with one 0% assignment per employee and notifies them', async () => {
      subtree = [2, 7, 8];
      const saved = await service.create(2, newTask([7, 8]), Role.MANAGER);

      expect(saved).toMatchObject({
        task_id: 4,
        assigned_by: 2,
        task_status: TaskStatus.TODO,
      });
      expect(created.slice(1)).toEqual([
        { user_id: 7, task_id: 4, completion_percentage: 0 },
        { user_id: 8, task_id: 4, completion_percentage: 0 },
      ]);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.TASK_ASSIGNED,
          payload: {
            taskId: 4,
            title: 'Prepare report',
            userIds: [7, 8],
            assignedBy: 2,
          },
        },
      ]);
    });
  });

  describe('assignee scope', () => {
    const newTask = (assignees: number[]) => ({
      task_title: 'T',
      description: 'D',
      deadline: '2026-12-01',
      task_priority: TaskPriority.LOW,
      assigned_user_ids: assignees,
    });

    it('refuses a manager assigning someone outside the reporting line', async () => {
      subtree = [2, 7];
      await expect(
        service.create(2, newTask([7, 9]), Role.MANAGER),
      ).rejects.toThrow(
        'You can only assign tasks to people who report to you. Not in your team: 9',
      );
      expect(created).toEqual([]);
      expect(events).toEqual([]);
    });

    it('lets a manager assign the task to himself and his team', async () => {
      subtree = [2, 7];
      await expect(
        service.create(2, newTask([2, 7]), Role.MANAGER),
      ).resolves.toBeDefined();
    });

    it('lets a manager without a profile assign the task to himself', async () => {
      subtree = [];
      await expect(
        service.create(2, newTask([2]), Role.MANAGER),
      ).resolves.toBeDefined();
      await expect(
        service.create(2, newTask([7]), Role.MANAGER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects unknown or inactive assignees with 400 before the scope check', async () => {
      subtree = [2, 7];
      await expect(
        service.create(2, newTask([7, 999]), Role.MANAGER),
      ).rejects.toThrow(
        new BadRequestException(
          'These assignees do not exist or are inactive: 999',
        ),
      );
      expect(created).toEqual([]);
    });

    it('rejects duplicate assignees with 400', async () => {
      await expect(
        service.create(1, newTask([7, 7]), Role.HR_ADMIN),
      ).rejects.toThrow('assigned_user_ids must not contain duplicates');
    });

    it('lets HR assign anyone', async () => {
      await expect(
        service.create(1, newTask([7, 9]), Role.HR_ADMIN),
      ).resolves.toBeDefined();
    });

    it('checks new assignees sent with an update', async () => {
      subtree = [2, 7, 8];
      await expect(
        service.update(4, { assigned_user_ids: [9] }, 2, Role.MANAGER),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.update(4, { assigned_user_ids: [7] }, 2, Role.MANAGER),
      ).resolves.toBeDefined();
    });
  });

  describe('findAll', () => {
    it('HR pages over every task', async () => {
      tasks.findAndCount.mockResolvedValue([[task], 1]);
      await expect(
        service.findAll(1, Role.HR_ADMIN, { page: 1, limit: 10 }),
      ).resolves.toMatchObject({ total: 1 });
    });

    it('a manager sees tasks they assigned or that involve their subtree', async () => {
      subtree = [2, 7];
      const chain = chainStub({ getManyAndCount: [[task], 1] });
      tasks.createQueryBuilder.mockReturnValue(chain.builder);

      await service.findAll(2, Role.MANAGER, { page: 2, limit: 5 });

      expect(chain.argsOf('where')[0][1]).toEqual({ userId: 2, ids: [2, 7] });
      expect(chain.argsOf('skip')).toEqual([[5]]);
      expect(chain.argsOf('take')).toEqual([[5]]);
    });

    it('an employee sees the tasks assigned to them', async () => {
      assigned.findAndCount.mockResolvedValue([[{ task }], 1]);
      const result = await service.findAll(7, Role.EMPLOYEE, {
        page: 1,
        limit: 10,
      });
      expect(result.data).toEqual([task]);
      expect(assigned.findAndCount.mock.calls[0][0]).toMatchObject({
        where: { user_id: 7 },
      });
    });
  });

  describe('findOne permissions', () => {
    it('lets the assigner, an assignee and HR read it', async () => {
      await expect(service.findOne(4, 2, Role.MANAGER)).resolves.toBeDefined();
      await expect(service.findOne(4, 7, Role.EMPLOYEE)).resolves.toBeDefined();
      await expect(service.findOne(4, 1, Role.HR_ADMIN)).resolves.toBeDefined();
    });

    it('lets a manager read a task of someone in the subtree', async () => {
      subtree = [5, 8];
      await expect(service.findOne(4, 5, Role.MANAGER)).resolves.toBeDefined();
    });

    it('forbids an unrelated employee or manager', async () => {
      await expect(service.findOne(4, 9, Role.EMPLOYEE)).rejects.toThrow(
        ForbiddenException,
      );
      subtree = [5, 6];
      await expect(service.findOne(4, 5, Role.MANAGER)).rejects.toThrow(
        'You do not have access to this task',
      );
    });

    it('returns 404 for an unknown task', async () => {
      await expect(service.findOne(99, 1, Role.HR_ADMIN)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update and status', () => {
    it('keeps the fields that were not sent', async () => {
      const saved = await service.update(
        4,
        { task_title: 'New title' },
        2,
        Role.MANAGER,
      );
      expect(saved).toMatchObject({
        task_title: 'New title',
        description: 'Q4',
        deadline: '2026-12-01',
        task_priority: TaskPriority.HIGH,
      });
    });

    it('forbids an assignee (not a manager) from editing the task', async () => {
      await expect(
        service.update(4, { task_title: 'x' }, 7, Role.EMPLOYEE),
      ).rejects.toThrow('This task belongs to employees outside your scope');
    });

    it('lets a manager whose subtree holds an assignee change the status', async () => {
      subtree = [5, 7];
      const saved = await service.updateStatus(
        4,
        TaskStatus.CANCELLED,
        5,
        Role.MANAGER,
      );
      expect(saved.task_status).toBe(TaskStatus.CANCELLED);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.TASK_STATUS_CHANGED,
          payload: {
            taskId: 4,
            title: 'Prepare report',
            userIds: [7, 8],
            status: TaskStatus.CANCELLED,
          },
        },
      ]);
    });

    it('forbids a manager outside the scope from changing the status', async () => {
      subtree = [5];
      await expect(
        service.updateStatus(4, TaskStatus.COMPLETED, 5, Role.MANAGER),
      ).rejects.toThrow(ForbiddenException);
      expect(events).toEqual([]);
    });
  });

  describe('updateCompletion', () => {
    it('refuses someone who is not assigned', async () => {
      await expect(service.updateCompletion(4, 9, 50)).rejects.toThrow(
        'You are not assigned to this task',
      );
    });

    it('records partial progress without announcing completion', async () => {
      const saved = await service.updateCompletion(4, 7, 60);
      expect(saved.completion_percentage).toBe(60);
      expect(events).toEqual([]);
    });

    it('does not announce completion while another assignee is still working', async () => {
      await service.updateCompletion(4, 7, 100);
      expect(events).toEqual([]);
    });

    it('tells the assigner once every assignee reached 100%', async () => {
      assignees[1].completion_percentage = 100;
      await service.updateCompletion(4, 7, 100);
      expect(events).toEqual([
        {
          name: NOTIFICATION_EVENTS.TASK_COMPLETED,
          payload: { taskId: 4, title: 'Prepare report', assignerId: 2 },
        },
      ]);
    });
  });

  describe('remove', () => {
    it('deletes the assignments and the task together', async () => {
      await service.remove(4, 2, Role.MANAGER);
      expect(deleted).toEqual([
        ['AssignedTaskEntity', { task_id: 4 }],
        ['TaskEntity', { task_id: 4 }],
      ]);
    });

    it('forbids an employee from deleting it', async () => {
      await expect(service.remove(4, 7, Role.EMPLOYEE)).rejects.toThrow(
        ForbiddenException,
      );
      expect(deleted).toEqual([]);
    });
  });
});
