import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EmployeesService } from './employees.service';
import { AUTH_EVENTS } from '../../common/events/auth-events';
import { EmploymentType, Role } from '../../common/enums/enums';
import { UserEntity } from '../users/user.entity';
import { repoStub, RepoStub, flushPromises } from '../../../test/support/unit';

describe('EmployeesService', () => {
  let users: RepoStub;
  let profiles: RepoStub;
  let saved: { entity: string; value: Record<string, unknown> }[];
  let chat: { calls: unknown[][] };
  let accessChanged: unknown[];
  let departments: number[];
  let service: EmployeesService;

  const dto = {
    first_name: 'Rana',
    last_name: 'Saleh',
    email: 'rana@example.test',
    password: 'Secret123',
    phone_number: '0599',
    department_id: 2,
    position: 'QA',
    hire_date: '2026-01-15',
    basic_salary: 2800,
    employment_type: EmploymentType.FULL_TIME,
  };

  beforeEach(() => {
    users = repoStub();
    profiles = repoStub();
    saved = [];
    chat = { calls: [] };

    const manager = {
      create: (entity: { name: string }, value: Record<string, unknown>) => ({
        __entity: entity.name,
        ...value,
      }),
      save: (value: Record<string, unknown>) => {
        const entity = value.__entity as string;
        const row =
          entity === UserEntity.name ? { ...value, user_id: 31 } : { ...value };
        saved.push({ entity, value: row });
        return Promise.resolve(row);
      },
    };
    departments = [2, 4];
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
      getRepository: () => ({
        count: ({ where }: { where: { department_id: number } }) =>
          Promise.resolve(departments.includes(where.department_id) ? 1 : 0),
      }),
    };
    const provisioning = {
      provisionEmployee: (...args: unknown[]) => {
        chat.calls.push(['provision', ...args]);
        return Promise.resolve();
      },
      syncDepartment: (...args: unknown[]) => {
        chat.calls.push(['sync', ...args]);
        return Promise.resolve();
      },
      deactivateEmployee: (...args: unknown[]) => {
        chat.calls.push(['deactivate', ...args]);
        return Promise.resolve();
      },
    };
    accessChanged = [];
    const emitter = new EventEmitter2();
    emitter.on(AUTH_EVENTS.USER_ACCESS_CHANGED, (event) =>
      accessChanged.push(event),
    );
    service = new EmployeesService(
      users as never,
      profiles as never,
      dataSource as never,
      provisioning as never,
      emitter,
    );
  });

  describe('create', () => {
    it('creates an active employee account with a hashed password and a profile', async () => {
      const profile = await service.create(dto);

      const user = saved.find((row) => row.entity === 'UserEntity')!.value;
      expect(user).toMatchObject({
        email: 'rana@example.test',
        role: Role.EMPLOYEE,
        status: true,
      });
      expect(user.password).not.toBe('Secret123');
      expect(await bcrypt.compare('Secret123', user.password as string)).toBe(
        true,
      );
      expect(profile).toMatchObject({
        user_id: 31,
        department_id: 2,
        position: 'QA',
        basic_salary: 2800,
      });
    });

    it('provisions the chat account with the same plain password, after commit', async () => {
      await service.create(dto);
      await flushPromises();
      expect(chat.calls).toEqual([['provision', 31, 'Secret123']]);
    });

    it('rejects a department that does not exist with 400, before any write', async () => {
      await expect(
        service.create({ ...dto, department_id: 99 }),
      ).rejects.toThrow(
        new BadRequestException('Department #99 does not exist'),
      );
      expect(saved).toEqual([]);
    });

    it('refuses an email that is already used', async () => {
      users.findOne.mockResolvedValue({ user_id: 1 });
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(saved).toEqual([]);
      expect(chat.calls).toEqual([]);
    });
  });

  describe('update', () => {
    let profile: Record<string, unknown>;

    beforeEach(() => {
      profile = {
        user_id: 31,
        department_id: 2,
        position: 'QA',
        hire_date: '2026-01-15',
        basic_salary: 2800,
        employment_type: EmploymentType.FULL_TIME,
      };
      profiles.findOne.mockImplementation(() => Promise.resolve(profile));
    });

    it('keeps the fields that were not sent', async () => {
      await service.update(31, { basic_salary: 3100 });
      expect(profiles.update.mock.calls[0][1]).toEqual({
        department_id: 2,
        position: 'QA',
        hire_date: '2026-01-15',
        basic_salary: 3100,
        employment_type: EmploymentType.FULL_TIME,
      });
      expect(users.update).not.toHaveBeenCalled();
    });

    it('updates the user row when a name or phone changes', async () => {
      await service.update(31, { last_name: 'Odeh' });
      expect(users.update.mock.calls[0]).toEqual([
        31,
        { first_name: undefined, last_name: 'Odeh', phone_number: undefined },
      ]);
    });

    it('moves the chat channel only when the department really changes', async () => {
      await service.update(31, { department_id: 2 });
      await service.update(31, { position: 'Lead QA' });
      await flushPromises();
      expect(chat.calls).toEqual([]);

      await service.update(31, { department_id: 4 });
      await flushPromises();
      expect(chat.calls).toEqual([['sync', 31, 2]]);
    });

    it('rejects a move to a department that does not exist', async () => {
      await expect(service.update(31, { department_id: 99 })).rejects.toThrow(
        'Department #99 does not exist',
      );
      expect(profiles.update).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown employee', async () => {
      profiles.findOne.mockResolvedValue(null);
      await expect(service.update(99, {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('soft deletes: the account is deactivated, nothing is removed', async () => {
      profiles.findOne.mockResolvedValue({ user_id: 31 });
      await service.remove(31);
      await flushPromises();

      expect(users.update.mock.calls).toEqual([[31, { status: false }]]);
      expect(users.remove).not.toHaveBeenCalled();
      expect(profiles.remove).not.toHaveBeenCalled();
      expect(chat.calls).toEqual([['deactivate', 31]]);
    });

    it('tells the auth layer so cached sessions of the user are dropped', async () => {
      profiles.findOne.mockResolvedValue({ user_id: 31 });
      await service.remove(31);
      expect(accessChanged).toEqual([{ userId: 31 }]);
    });

    it('returns 404 for an unknown employee', async () => {
      await expect(service.remove(99)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findCard', () => {
    it('maps the raw row and turns counts into numbers', async () => {
      profiles.manager.query.mockResolvedValue([
        {
          userId: '31',
          fullName: 'Rana Saleh',
          email: 'rana@example.test',
          profileImage: null,
          position: 'QA',
          department: null,
          managerName: 'Majd Test',
          directReports: '2',
          todayStatus: undefined,
        },
      ]);

      await expect(service.findCard(31)).resolves.toEqual({
        userId: 31,
        fullName: 'Rana Saleh',
        email: 'rana@example.test',
        profileImage: null,
        position: 'QA',
        department: null,
        managerName: 'Majd Test',
        directReports: 2,
        todayStatus: null,
      });
    });

    it('returns 404 for an unknown or deactivated employee', async () => {
      profiles.manager.query.mockResolvedValue([]);
      await expect(service.findCard(31)).rejects.toThrow(
        'Employee #31 not found',
      );
    });
  });

  it('pages the employee list in id order', async () => {
    profiles.findAndCount.mockResolvedValue([[], 25]);
    const result = await service.findAll({ page: 3, limit: 10 });
    expect(profiles.findAndCount.mock.calls[0][0]).toMatchObject({
      order: { user_id: 'ASC' },
      skip: 20,
      take: 10,
    });
    expect(result.totalPages).toBe(3);
  });
});
