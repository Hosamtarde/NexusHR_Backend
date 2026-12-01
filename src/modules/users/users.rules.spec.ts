import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UsersService } from './users.service';
import { AUTH_EVENTS } from '../../common/events/auth-events';
import { Role } from '../../common/enums/enums';
import { chainStub, repoStub, RepoStub } from '../../../test/support/unit';

/** Role, profile and lookup rules. Password chat sync is in users.service.spec. */
describe('UsersService rules', () => {
  let repo: RepoStub;
  let service: UsersService;
  let accessChanged: unknown[];
  let stored: Record<string, unknown>;

  beforeEach(async () => {
    stored = {
      user_id: 3,
      email: 'e@example.test',
      role: Role.EMPLOYEE,
      status: true,
      password: await bcrypt.hash('OldPassw0rd', 4),
    };
    repo = repoStub();
    repo.findOne.mockImplementation(
      ({ where }: { where: { user_id: number } }) =>
        Promise.resolve(where.user_id === 3 ? stored : null),
    );
    repo.update.mockImplementation((_id: number, patch: object) => {
      Object.assign(stored, patch);
      return Promise.resolve({ affected: 1 });
    });
    repo.createQueryBuilder.mockImplementation(
      () => chainStub({ getOne: stored }).builder,
    );
    const chat = { syncPassword: () => Promise.resolve(true) };
    accessChanged = [];
    const emitter = new EventEmitter2();
    emitter.on(AUTH_EVENTS.USER_ACCESS_CHANGED, (event) =>
      accessChanged.push(event),
    );
    service = new UsersService(repo as never, chat as never, emitter);
  });

  describe('lookups', () => {
    it('findById throws 404 for an unknown user', async () => {
      await expect(service.findById(99)).rejects.toThrow(NotFoundException);
    });

    it('findByIdWithChat throws 404 when the query finds nothing', async () => {
      repo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: null }).builder,
      );
      await expect(service.findByIdWithChat(99)).rejects.toThrow(
        'User #99 not found',
      );
    });

    it('findByEmailWithPassword selects the hidden password and chat id', async () => {
      const chain = chainStub({ getOne: stored });
      repo.createQueryBuilder.mockReturnValue(chain.builder);
      await service.findByEmailWithPassword('e@example.test');
      expect(chain.argsOf('addSelect')).toEqual([
        [['user.password', 'user.chat_user_id']],
      ]);
    });
  });

  describe('updateRole', () => {
    it('refuses to change the role of the acting HR user', async () => {
      await expect(service.updateRole(3, Role.HR_ADMIN, 3)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('does not write when the role is unchanged', async () => {
      await service.updateRole(3, Role.EMPLOYEE, 1);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('saves the new role and drops cached sessions of the user', async () => {
      const result = await service.updateRole(3, Role.MANAGER, 1);
      expect(result.role).toBe(Role.MANAGER);
      expect(accessChanged).toEqual([{ userId: 3 }]);
    });

    it('does not announce anything when the role is unchanged', async () => {
      await service.updateRole(3, Role.EMPLOYEE, 1);
      expect(accessChanged).toEqual([]);
    });

    it('throws 404 for an unknown user', async () => {
      await expect(service.updateRole(77, Role.MANAGER, 1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateProfile', () => {
    it('merges only the given fields into the stored user', async () => {
      const result = await service.updateProfile(3, { phone_number: '0599' });
      expect(result).toMatchObject({
        user_id: 3,
        phone_number: '0599',
        role: Role.EMPLOYEE,
      });
    });
  });

  describe('password hashes', () => {
    it('HR reset stores a bcrypt hash, never the plain text', async () => {
      await service.setPassword(3, 'NewPassw0rd', 1);
      expect(stored.password).not.toBe('NewPassw0rd');
      expect(
        await bcrypt.compare('NewPassw0rd', stored.password as string),
      ).toBe(true);
    });

    it('own change invalidates the old password', async () => {
      await service.changePassword(3, {
        current_password: 'OldPassw0rd',
        new_password: 'NewPassw0rd',
      });
      expect(
        await bcrypt.compare('OldPassw0rd', stored.password as string),
      ).toBe(false);
    });

    it('own change throws 404 when the user row is gone', async () => {
      repo.createQueryBuilder.mockReturnValue(
        chainStub({ getOne: null }).builder,
      );
      await expect(
        service.changePassword(3, {
          current_password: 'OldPassw0rd',
          new_password: 'NewPassw0rd',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
