import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { Role } from '../../common/enums/enums';
import { ReportScope } from './interfaces/report-scope.interface';

export const INVALID_DEPARTMENT = 'invalid';

export type ParsedDepartmentId = number | null | typeof INVALID_DEPARTMENT;

export type ScopeDenial = 'no_team' | 'department_out_of_scope' | null;

export interface ScopeFacts {
  role: Role;
  requestedDepartmentId: number | null;
  /** Departments of the people in the manager's reporting line. */
  allowedDepartmentIds: number[];
  /** The manager's direct and indirect reports, without the manager. */
  teamUserIds: number[];
}

export function parseDepartmentId(raw?: string): ParsedDepartmentId {
  if (raw === undefined || raw === '') {
    return null;
  }

  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return INVALID_DEPARTMENT;
  }

  return parsed;
}

export function distinctDepartmentIds(
  rows: { department_id?: number | null }[],
): number[] {
  return [
    ...new Set(
      rows
        .map((row) => row.department_id)
        .filter((id): id is number => id !== null && id !== undefined),
    ),
  ];
}

export function scopeDenialReason(facts: ScopeFacts): ScopeDenial {
  const { role, requestedDepartmentId, allowedDepartmentIds, teamUserIds } =
    facts;

  if (role === Role.HR_ADMIN) {
    return null;
  }
  if (teamUserIds.length === 0) {
    return 'no_team';
  }
  if (
    requestedDepartmentId !== null &&
    !allowedDepartmentIds.includes(requestedDepartmentId)
  ) {
    return 'department_out_of_scope';
  }
  return null;
}

export function resolveReportScope(facts: ScopeFacts): ReportScope {
  const { role, requestedDepartmentId, teamUserIds } = facts;

  return {
    departmentIds:
      requestedDepartmentId === null ? null : [requestedDepartmentId],
    userIds: role === Role.HR_ADMIN ? null : teamUserIds,
  };
}

/**
 * Restricts a report query to the scope. `alias` is the query alias of a
 * table that has both user_id and department_id (the employee profile).
 */
export function applyReportScope<T extends ObjectLiteral>(
  builder: SelectQueryBuilder<T>,
  scope: ReportScope,
  alias = 'p',
): SelectQueryBuilder<T> {
  if (scope.departmentIds) {
    builder.andWhere(`${alias}.department_id IN (:...scopeDepartmentIds)`, {
      scopeDepartmentIds: scope.departmentIds,
    });
  }
  if (scope.userIds) {
    builder.andWhere(`${alias}.user_id IN (:...scopeUserIds)`, {
      scopeUserIds: scope.userIds.length ? scope.userIds : [0],
    });
  }
  return builder;
}
