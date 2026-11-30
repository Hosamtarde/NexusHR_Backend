import { Logger } from '@nestjs/common';
import { ActivityLogsService } from './activity-logs.service';
import { ActivityAction } from '../../common/enums/enums';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('ActivityLogsService', () => {
  let repo: RepoStub;
  let service: ActivityLogsService;

  beforeEach(() => {
    repo = repoStub();
    service = new ActivityLogsService(repo as never);
  });

  afterEach(() => jest.restoreAllMocks());

  const entry = {
    user_id: 1,
    action: ActivityAction.DELETE,
    entity: 'employees',
    entity_id: 7,
    method: 'DELETE',
    path: '/employees/7',
  };

  it('stores the entry', async () => {
    await service.record(entry);
    expect(repo.save.mock.calls[0][0]).toEqual(entry);
  });

  it('never fails the user request when logging fails', async () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    repo.save.mockRejectedValue(new Error('db down'));

    await expect(service.record(entry)).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('DELETE /employees/7: db down'),
    );
  });

  it('pages the log newest first with the user', async () => {
    repo.findAndCount.mockResolvedValue([[entry], 31]);
    const result = await service.findAll({ page: 2, limit: 15 });
    expect(repo.findAndCount.mock.calls[0][0]).toEqual({
      relations: { user: true },
      order: { log_id: 'DESC' },
      skip: 15,
      take: 15,
    });
    expect(result).toMatchObject({ total: 31, totalPages: 3 });
  });
});
