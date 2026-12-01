import { Role } from '../../common/enums/enums';
import {
  distinctDepartmentIds,
  INVALID_DEPARTMENT,
  parseDepartmentId,
  applyReportScope,
  resolveReportScope,
  ScopeFacts,
  scopeDenialReason,
} from './report-scope.helper';
import { chainStub } from '../../../test/support/unit';

describe('report-scope.helper', () => {
  describe('parseDepartmentId', () => {
    it('reads a missing parameter as no filter', () => {
      expect(parseDepartmentId(undefined)).toBeNull();
    });

    it('reads an empty parameter as no filter', () => {
      expect(parseDepartmentId('')).toBeNull();
    });

    it('reads a whole number', () => {
      expect(parseDepartmentId('5')).toBe(5);
    });

    it('rejects text', () => {
      expect(parseDepartmentId('abc')).toBe(INVALID_DEPARTMENT);
    });

    it('rejects zero', () => {
      expect(parseDepartmentId('0')).toBe(INVALID_DEPARTMENT);
    });

    it('rejects a negative number', () => {
      expect(parseDepartmentId('-3')).toBe(INVALID_DEPARTMENT);
    });

    it('rejects a fraction', () => {
      expect(parseDepartmentId('2.5')).toBe(INVALID_DEPARTMENT);
    });
  });

  describe('distinctDepartmentIds', () => {
    it('removes duplicates', () => {
      expect(
        distinctDepartmentIds([
          { department_id: 3 },
          { department_id: 3 },
          { department_id: 7 },
        ]),
      ).toEqual([3, 7]);
    });

    it('drops employees with no department', () => {
      expect(
        distinctDepartmentIds([
          { department_id: 3 },
          { department_id: null },
          { department_id: undefined },
        ]),
      ).toEqual([3]);
    });

    it('returns an empty list when nobody has a department', () => {
      expect(distinctDepartmentIds([{ department_id: null }])).toEqual([]);
    });
  });

  describe('scopeDenialReason', () => {
    const facts = (overrides: Partial<ScopeFacts>): ScopeFacts => ({
      role: Role.MANAGER,
      requestedDepartmentId: null,
      allowedDepartmentIds: [3, 7],
      teamUserIds: [11, 12],
      ...overrides,
    });

    it('never blocks HR', () => {
      expect(
        scopeDenialReason(
          facts({
            role: Role.HR_ADMIN,
            requestedDepartmentId: 99,
            allowedDepartmentIds: [],
            teamUserIds: [],
          }),
        ),
      ).toBeNull();
    });

    it('blocks a manager with nobody in the reporting line', () => {
      expect(
        scopeDenialReason(facts({ teamUserIds: [], allowedDepartmentIds: [] })),
      ).toBe('no_team');
    });

    it('blocks a manager with no reports even when he has a department', () => {
      expect(
        scopeDenialReason(
          facts({ teamUserIds: [], allowedDepartmentIds: [3] }),
        ),
      ).toBe('no_team');
    });

    it('blocks a manager asking for a department outside their team', () => {
      expect(scopeDenialReason(facts({ requestedDepartmentId: 9 }))).toBe(
        'department_out_of_scope',
      );
    });

    it('allows a manager asking for one of their team departments', () => {
      expect(scopeDenialReason(facts({ requestedDepartmentId: 7 }))).toBeNull();
    });

    it('allows a manager asking for no department in particular', () => {
      expect(scopeDenialReason(facts({}))).toBeNull();
    });
  });

  describe('resolveReportScope', () => {
    it('gives HR the whole company when no department is named', () => {
      expect(
        resolveReportScope({
          role: Role.HR_ADMIN,
          requestedDepartmentId: null,
          allowedDepartmentIds: [],
          teamUserIds: [],
        }),
      ).toEqual({ departmentIds: null, userIds: null });
    });

    it('narrows HR to the department they named', () => {
      expect(
        resolveReportScope({
          role: Role.HR_ADMIN,
          requestedDepartmentId: 3,
          allowedDepartmentIds: [],
          teamUserIds: [],
        }),
      ).toEqual({ departmentIds: [3], userIds: null });
    });

    it('limits a manager to the people in the reporting line', () => {
      expect(
        resolveReportScope({
          role: Role.MANAGER,
          requestedDepartmentId: null,
          allowedDepartmentIds: [3, 7],
          teamUserIds: [11, 12],
        }),
      ).toEqual({ departmentIds: null, userIds: [11, 12] });
    });

    it('narrows a manager to one department of the team on request', () => {
      expect(
        resolveReportScope({
          role: Role.MANAGER,
          requestedDepartmentId: 7,
          allowedDepartmentIds: [3, 7],
          teamUserIds: [11, 12],
        }),
      ).toEqual({ departmentIds: [7], userIds: [11, 12] });
    });
  });

  describe('applyReportScope', () => {
    it('adds the department and people filters on the profile alias', () => {
      const chain = chainStub({});
      applyReportScope(chain.builder as never, {
        departmentIds: [7],
        userIds: [11, 12],
      });
      expect(chain.argsOf('andWhere')).toEqual([
        [
          'p.department_id IN (:...scopeDepartmentIds)',
          { scopeDepartmentIds: [7] },
        ],
        ['p.user_id IN (:...scopeUserIds)', { scopeUserIds: [11, 12] }],
      ]);
    });

    it('adds nothing for HR without a department filter', () => {
      const chain = chainStub({});
      applyReportScope(chain.builder as never, {
        departmentIds: null,
        userIds: null,
      });
      expect(chain.argsOf('andWhere')).toEqual([]);
    });
  });
});
