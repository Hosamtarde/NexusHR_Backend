import { RecipientsService } from './recipients.service';
import { Role } from '../../common/enums/enums';
import { repoStub, RepoStub } from '../../../test/support/unit';

describe('RecipientsService', () => {
  let users: RepoStub;
  let profiles: RepoStub;
  let service: RecipientsService;

  beforeEach(() => {
    users = repoStub();
    profiles = repoStub();
    users.find.mockResolvedValue([{ user_id: 1 }, { user_id: 4 }]);
    service = new RecipientsService(users as never, profiles as never);
  });

  describe('getApproverIds', () => {
    it('sends requests to the department manager', async () => {
      profiles.findOne.mockResolvedValue({ department: { manager_id: 2 } });
      await expect(service.getApproverIds(7)).resolves.toEqual([2]);
    });

    it('falls back to every active HR admin without a department manager', async () => {
      profiles.findOne.mockResolvedValue({ department: null });
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
      expect(users.find.mock.calls[0][0]).toMatchObject({
        where: { role: Role.HR_ADMIN, status: true },
      });
    });

    it('sends a manager own request to HR, not back to them', async () => {
      profiles.findOne.mockResolvedValue({ department: { manager_id: 2 } });
      await expect(service.getApproverIds(2)).resolves.toEqual([1, 4]);
    });

    it('falls back to HR for someone without a profile', async () => {
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
    });
  });

  it('builds the full name, with a generic word for a missing user', async () => {
    users.findOne.mockResolvedValueOnce({
      first_name: 'Eyad',
      last_name: 'Ali',
    });
    await expect(service.getName(7)).resolves.toBe('Eyad Ali');
    await expect(service.getName(8)).resolves.toBe('موظف');
  });

  it('returns the mail contact or null', async () => {
    users.findOne.mockResolvedValueOnce({
      first_name: 'Eyad',
      last_name: 'Ali',
      email: 'eyad@example.test',
    });
    await expect(service.getContact(7)).resolves.toEqual({
      name: 'Eyad Ali',
      email: 'eyad@example.test',
    });
    await expect(service.getContact(8)).resolves.toBeNull();
  });
});
