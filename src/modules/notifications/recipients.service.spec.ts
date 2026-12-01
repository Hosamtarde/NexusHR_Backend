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
    const managedBy = (manager: Record<string, unknown> | null) =>
      profiles.findOne.mockResolvedValue({ user_id: 7, manager });

    it('sends requests to the direct manager in the reporting line', async () => {
      managedBy({ user_id: 2, role: Role.MANAGER, status: true });
      await expect(service.getApproverIds(7)).resolves.toEqual([2]);
      expect(profiles.findOne.mock.calls[0][0]).toMatchObject({
        relations: { manager: true },
      });
    });

    it('sends them to an HR admin who is the direct manager', async () => {
      managedBy({ user_id: 1, role: Role.HR_ADMIN, status: true });
      await expect(service.getApproverIds(7)).resolves.toEqual([1]);
    });

    it('falls back to every active HR admin when the person above cannot review', async () => {
      managedBy({ user_id: 6, role: Role.EMPLOYEE, status: true });
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
      expect(users.find.mock.calls[0][0]).toMatchObject({
        where: { role: Role.HR_ADMIN, status: true },
      });
    });

    it('falls back to HR when the manager is deactivated', async () => {
      managedBy({ user_id: 2, role: Role.MANAGER, status: false });
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
    });

    it('falls back to HR at the top of the chart or without a profile', async () => {
      managedBy(null);
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
      profiles.findOne.mockResolvedValue(null);
      await expect(service.getApproverIds(7)).resolves.toEqual([1, 4]);
    });
  });

  it('builds the full name, with a generic word for a missing user', async () => {
    users.findOne.mockResolvedValueOnce({
      first_name: 'Eyad',
      last_name: 'Ali',
    });
    await expect(service.getName(7)).resolves.toBe('Eyad Ali');
    await expect(service.getName(8)).resolves.toBe('Employee');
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
