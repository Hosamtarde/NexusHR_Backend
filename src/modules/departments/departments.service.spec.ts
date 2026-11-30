import { NotFoundException } from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('DepartmentsService', () => {
  let repo: RepoStub;
  let service: DepartmentsService;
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

  it('removes an existing department', async () => {
    await service.remove(2);
    expect(repo.remove.mock.calls[0][0]).toMatchObject({ department_id: 2 });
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
