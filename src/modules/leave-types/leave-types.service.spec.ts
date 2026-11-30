import { ConflictException, NotFoundException } from '@nestjs/common';
import { LeaveTypesService } from './leave-types.service';
import { PaymentType } from '../../common/enums/enums';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('LeaveTypesService', () => {
  let repo: RepoStub;
  let service: LeaveTypesService;
  const annual = {
    leave_type_id: 1,
    type_name: 'Annual',
    payment_type: PaymentType.PAID,
    default_days: 21,
  };

  beforeEach(() => {
    repo = repoStub();
    repo.findOne.mockImplementation(
      ({ where }: { where: { leave_type_id?: number; type_name?: string } }) =>
        Promise.resolve(
          where.leave_type_id === 1 || where.type_name === 'Annual'
            ? { ...annual }
            : null,
        ),
    );
    service = new LeaveTypesService(repo as never);
  });

  it('creates a new type', async () => {
    await expect(
      service.create({
        type_name: 'Maternity',
        payment_type: PaymentType.PAID,
        default_days: 70,
      }),
    ).resolves.toMatchObject({ type_name: 'Maternity', default_days: 70 });
  });

  it('refuses a duplicate name', async () => {
    await expect(
      service.create({
        type_name: 'Annual',
        payment_type: PaymentType.PAID,
        default_days: 21,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('allows an update that keeps the same name', async () => {
    await expect(
      service.update(1, { type_name: 'Annual', default_days: 25 }),
    ).resolves.toMatchObject({ default_days: 25 });
  });

  it('refuses renaming to a name that is taken', async () => {
    repo.findOne.mockImplementation(
      ({ where }: { where: { leave_type_id?: number; type_name?: string } }) =>
        Promise.resolve(
          where.leave_type_id === 2
            ? { leave_type_id: 2, type_name: 'Sick' }
            : where.type_name === 'Annual'
              ? annual
              : null,
        ),
    );
    await expect(service.update(2, { type_name: 'Annual' })).rejects.toThrow(
      'Leave type "Annual" already exists',
    );
  });

  it('returns 404 for unknown ids on read, update and delete', async () => {
    await expect(service.findOne(9)).rejects.toThrow(NotFoundException);
    await expect(service.update(9, {})).rejects.toThrow(NotFoundException);
    await expect(service.remove(9)).rejects.toThrow(NotFoundException);
  });

  it('deletes an existing type', async () => {
    await expect(service.remove(1)).resolves.toEqual({
      message: 'Leave type #1 deleted successfully',
    });
  });

  it('pages the list in id order', async () => {
    repo.findAndCount.mockResolvedValue([[annual], 4]);
    const result = await service.findAll({ page: 2, limit: 3 });
    expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
      order: { leave_type_id: 'ASC' },
      skip: 3,
      take: 3,
    });
    expect(result).toMatchObject({ total: 4, totalPages: 2 });
  });
});
