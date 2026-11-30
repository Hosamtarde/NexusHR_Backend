import { ConflictException, NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { repoStub, RepoStub } from '../../../../test/support/unit';

describe('CategoriesService', () => {
  let repo: RepoStub;
  let rows: Record<string, unknown>[];
  let service: CategoriesService;

  beforeEach(() => {
    repo = repoStub();
    rows = [
      { category_id: 1, category_name: 'Quality', is_active: true },
      { category_id: 2, category_name: 'Teamwork', is_active: false },
    ];
    repo.findOne.mockImplementation(
      ({
        where,
      }: {
        where: { category_id?: number; category_name?: string };
      }) =>
        Promise.resolve(
          rows.find(
            (row) =>
              row.category_id === where.category_id ||
              row.category_name === where.category_name,
          ) ?? null,
        ),
    );
    service = new CategoriesService(repo as never);
  });

  it('creates a category with a free name', async () => {
    await expect(
      service.create({ category_name: 'Initiative' }),
    ).resolves.toMatchObject({ category_name: 'Initiative' });
  });

  it('refuses a name that exists, even on an inactive category', async () => {
    await expect(service.create({ category_name: 'Teamwork' })).rejects.toThrow(
      'A criteria category named "Teamwork" already exists',
    );
  });

  it('allows an update that keeps the same name', async () => {
    await expect(
      service.update(1, { category_name: 'Quality', description: 'x' }),
    ).resolves.toMatchObject({ description: 'x' });
  });

  it('refuses renaming to a taken name', async () => {
    await expect(
      service.update(1, { category_name: 'Teamwork' }),
    ).rejects.toThrow(ConflictException);
  });

  it('deactivates instead of deleting, and only once', async () => {
    await expect(service.deactivate(1)).resolves.toEqual({
      message: 'Criteria category #1 has been deactivated',
    });
    expect(rows[0].is_active).toBe(false);
    expect(repo.remove).not.toHaveBeenCalled();
    await expect(service.deactivate(2)).rejects.toThrow('already inactive');
  });

  it('lists active categories unless inactive ones are asked for', async () => {
    await service.findAll({ page: 1, limit: 10 });
    await service.findAll({ page: 1, limit: 10 }, true);
    expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
      where: { is_active: true },
    });
    expect(repo.findAndCount.mock.calls[1][0]).toMatchObject({ where: {} });
  });

  it('returns 404 for unknown ids', async () => {
    await expect(service.findOne(9)).rejects.toThrow(NotFoundException);
    await expect(service.deactivate(9)).rejects.toThrow(NotFoundException);
  });
});
