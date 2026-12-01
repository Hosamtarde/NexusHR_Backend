import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ReportScopeGuard } from './report-scope.guard';
import { Role } from '../../common/enums/enums';
import { httpContext, repoStub, RepoStub } from '../../../test/support/unit';

describe('ReportScopeGuard', () => {
  let profiles: RepoStub;
  let subtree: number[];
  let guard: ReportScopeGuard;

  beforeEach(() => {
    profiles = repoStub();
    subtree = [];
    profiles.find.mockImplementation(() =>
      Promise.resolve(
        subtree.map((id) => ({
          department_id: id === 9 ? null : id < 10 ? 2 : 3,
        })),
      ),
    );
    guard = new ReportScopeGuard(
      profiles as never,
      {
        getSubtreeIds: () => Promise.resolve(subtree),
      } as never,
    );
  });

  const run = async (role: Role, departmentId?: string) => {
    const request: Record<string, unknown> = {
      user: { user_id: 5, role },
      query: departmentId === undefined ? {} : { departmentId },
    };
    const allowed = await guard.canActivate(httpContext(request));
    return { allowed, scope: request.reportScope };
  };

  it('gives HR the whole company by default', async () => {
    await expect(run(Role.HR_ADMIN)).resolves.toEqual({
      allowed: true,
      scope: { departmentIds: null, userIds: null },
    });
  });

  it('lets HR narrow the report to any department', async () => {
    await expect(run(Role.HR_ADMIN, '7')).resolves.toMatchObject({
      scope: { departmentIds: [7] },
    });
  });

  it('limits a manager to the reporting line, without himself', async () => {
    subtree = [5, 6, 9, 12];
    await expect(run(Role.MANAGER)).resolves.toMatchObject({
      scope: { departmentIds: null, userIds: [6, 9, 12] },
    });
  });

  it('refuses a manager whose only member of the subtree is himself', async () => {
    subtree = [5];
    await expect(run(Role.MANAGER)).rejects.toThrow(
      'No employees report to you, so no report scope applies to you',
    );
  });

  it('lets a manager pick one of those departments', async () => {
    subtree = [5, 12];
    await expect(run(Role.MANAGER, '3')).resolves.toMatchObject({
      scope: { departmentIds: [3] },
    });
  });

  it('forbids a manager from asking for another department', async () => {
    subtree = [5, 6];
    await expect(run(Role.MANAGER, '3')).rejects.toThrow(
      'You can only view reports for departments your team belongs to',
    );
  });

  it('forbids a manager with nobody in scope', async () => {
    await expect(run(Role.MANAGER)).rejects.toThrow(ForbiddenException);
  });

  it.each(['abc', '0', '-1', '1.5'])(
    'rejects departmentId=%s before any lookup',
    async (value) => {
      await expect(run(Role.HR_ADMIN, value)).rejects.toThrow(
        BadRequestException,
      );
    },
  );
});
