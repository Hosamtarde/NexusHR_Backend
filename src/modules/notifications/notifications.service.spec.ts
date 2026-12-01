import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationType } from '../../common/enums/enums';
import { repoStub, RepoStub, flushPromises } from '../../../test/support/unit';

describe('NotificationsService', () => {
  let repo: RepoStub;
  let pushed: { userIds: number[]; payload: Record<string, unknown> }[];
  let delivered: unknown[][];
  let pushFails: boolean;
  let service: NotificationsService;

  const item = (userId: number) => ({
    user_id: userId,
    type: NotificationType.TASK_ASSIGNED,
    title: 'New task',
    message: 'Do it',
    link: '/tasks/1',
  });

  beforeEach(() => {
    repo = repoStub();
    pushed = [];
    delivered = [];
    pushFails = false;
    repo.save.mockImplementation((value: Record<string, unknown>) => {
      value.notification_id = 10;
      return Promise.resolve(value);
    });
    const gateway = {
      pushToUsers: (userIds: number[], payload: Record<string, unknown>) => {
        if (pushFails) throw new Error('socket server down');
        pushed.push({ userIds, payload });
      },
    };
    const chat = {
      deliver: (items: unknown[]) => {
        delivered.push(items);
        return Promise.resolve();
      },
    };
    service = new NotificationsService(
      repo as never,
      gateway as never,
      chat as never,
    );
  });

  describe('create', () => {
    it('stores it, pushes it live and sends it to the chat', async () => {
      const saved = await service.create(item(7));
      await flushPromises();

      expect(saved).toMatchObject({ notification_id: 10, user_id: 7 });
      expect(pushed).toEqual([
        {
          userIds: [7],
          payload: {
            type: NotificationType.TASK_ASSIGNED,
            title: 'New task',
            message: 'Do it',
            link: '/tasks/1',
          },
        },
      ]);
      expect(delivered).toEqual([[item(7)]]);
    });

    it('still returns the saved notification when the live push fails', async () => {
      pushFails = true;
      await expect(service.create(item(7))).resolves.toMatchObject({
        notification_id: 10,
      });
    });

    it('pushes a null link when none was given', async () => {
      await service.create({ ...item(7), link: undefined });
      expect(pushed[0].payload.link).toBeNull();
    });
  });

  describe('createMany', () => {
    it('writes all rows in one insert and pushes to every recipient', async () => {
      await service.createMany([item(7), item(8)]);
      expect(repo.insert).toHaveBeenCalledTimes(1);
      expect(pushed[0].userIds).toEqual([7, 8]);
    });

    it('does nothing for an empty list', async () => {
      await expect(service.createMany([])).resolves.toEqual([]);
      expect(repo.insert).not.toHaveBeenCalled();
      expect(pushed).toEqual([]);
    });
  });

  describe('reading', () => {
    it('filters unread ones when asked, newest first', async () => {
      await service.findMine(7, { page: 1, limit: 10, unreadOnly: true });
      await service.findMine(7, { page: 1, limit: 10 });
      expect(repo.findAndCount.mock.calls[0][0]).toMatchObject({
        where: { user_id: 7, is_read: false },
        order: { created_at: 'DESC', notification_id: 'DESC' },
      });
      expect(repo.findAndCount.mock.calls[1][0]).toMatchObject({
        where: { user_id: 7 },
      });
    });

    it('counts unread ones', async () => {
      repo.count.mockResolvedValue(4);
      await expect(service.countUnread(7)).resolves.toEqual({ unread: 4 });
    });
  });

  describe('ownership', () => {
    beforeEach(() => {
      repo.findOne.mockImplementation(
        ({ where }: { where: { notification_id: number } }) =>
          Promise.resolve(
            where.notification_id === 1
              ? { notification_id: 1, user_id: 7, is_read: false }
              : null,
          ),
      );
    });

    it('marks your own notification read', async () => {
      await expect(service.markAsRead(1, 7)).resolves.toMatchObject({
        is_read: true,
      });
    });

    it('does not write again when it is already read', async () => {
      repo.findOne.mockResolvedValue({
        notification_id: 1,
        user_id: 7,
        is_read: true,
      });
      await service.markAsRead(1, 7);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('forbids touching another user notification', async () => {
      await expect(service.markAsRead(1, 8)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.remove(1, 8)).rejects.toThrow(
        'This notification is not yours',
      );
      expect(repo.remove).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown notification', async () => {
      await expect(service.remove(2, 7)).rejects.toThrow(NotFoundException);
    });

    it('deletes your own notification', async () => {
      await expect(service.remove(1, 7)).resolves.toEqual({
        message: 'Notification #1 has been deleted',
      });
    });
  });

  describe('bulk actions', () => {
    it('reports how many were marked read', async () => {
      repo.update.mockResolvedValue({ affected: 3 });
      await expect(service.markAllAsRead(7)).resolves.toEqual({ updated: 3 });
      expect(repo.update.mock.calls[0][0]).toEqual({
        user_id: 7,
        is_read: false,
      });
    });

    it('deletes only the read ones and reports the count', async () => {
      repo.delete.mockResolvedValue({ affected: undefined });
      await expect(service.removeRead(7)).resolves.toEqual({ deleted: 0 });
      expect(repo.delete.mock.calls[0][0]).toEqual({
        user_id: 7,
        is_read: true,
      });
    });
  });
});
