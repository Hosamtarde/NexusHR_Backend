import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { DepartmentsService } from './departments.service';
import { repoStub, RepoStub, stubFn } from '../../../test/support/unit';

describe('DepartmentsService', () => {
  let repo: RepoStub;
  let service: DepartmentsService;
  let employeesInDepartment: number;
  let knownUsers: number[];
  let stored: Record<string, unknown> | null;

  beforeEach(() => {
    repo = repoStub();
    stored = { department_id: 2, department_name: 'Sales', manager_id: 5 };
    repo.findOne.mockImplementation(() =>
      Promise.resolve(stored ? { ...stored } : null),
    );
    repo.save.mockImplementation((value: Record<string, unknown>) => {
      stored = { ...value };
      return Promise.resolve(value);
    });
    employeesInDepartment = 0;
    knownUsers = [5];
    repo.manager.count = stubFn((entity, options) => {
      const name = (entity as { name: string }).name;
      const where = (options as { where: Record<string, number> }).where;
      return Promise.resolve(
        name === 'EmployeeProfileEntity'
          ? employeesInDepartment
          : knownUsers.includes(where.user_id)
            ? 1
            : 0,
      );
    });
    service = new DepartmentsService(repo as never);
  });

  it('creates a department', async () => {
    await expect(
      service.create({ department_name: 'R&D' }),
    ).resolves.toMatchObject({ department_name: 'R&D' });
  });

  it('merges an update and returns the fresh row', async () => {
    const updated = await service.update(2, { department_name: 'Sales MENA' });
    expect(updated).toMatchObject({
      department_id: 2,
      department_name: 'Sales MENA',
      manager_id: 5,
    });
  });

  it('returns 404 for unknown ids', async () => {
    stored = null;
    await expect(service.findOne(9)).rejects.toThrow(NotFoundException);
    await expect(service.update(9, {})).rejects.toThrow(
      'Department #9 not found',
    );
    await expect(service.remove(9)).rejects.toThrow(NotFoundException);
  });

  it('removes an empty department', async () => {
    await service.remove(2);
    expect(repo.remove.mock.calls[0][0]).toMatchObject({ department_id: 2 });
  });

  it('refuses with 409 to delete a department that still has employees', async () => {
    employeesInDepartment = 3;
    await expect(service.remove(2)).rejects.toThrow(
      new ConflictException(
        'Department #2 still has 3 employee(s). Move them to another department first.',
      ),
    );
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('answers 409 when something else still references the department', async () => {
    repo.remove.mockRejectedValue(
      new QueryFailedError('DELETE', [], {
        code: 'ER_ROW_IS_REFERENCED_2',
      } as never),
    );
    await expect(service.remove(2)).rejects.toThrow(
      'Department #2 is still in use and cannot be deleted',
    );
  });

  it('rejects a manager that does not exist with 400', async () => {
    await expect(
      service.create({ department_name: 'Legal', manager_id: 77 }),
    ).rejects.toThrow(new BadRequestException('User #77 does not exist'));
    await expect(service.update(2, { manager_id: 77 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.create({ department_name: 'Legal', manager_id: 5 }),
    ).resolves.toBeDefined();
  });

  it('pages the list in id order with the manager loaded', async () => {
    repo.findAndCount.mockResolvedValue([[], 11]);
    const result = await service.findAll({ page: 2, limit: 5 });
    expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
      relations: { manager: true },
      order: { department_id: 'ASC' },
      skip: 5,
      take: 5,
    });
    expect(result).toMatchObject({ total: 11, totalPages: 3 });
  });
});
