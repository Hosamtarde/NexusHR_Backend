import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentScope } from '../../src/modules/reports/decorators/report-scope.decorator';
import type { ReportScope } from '../../src/modules/reports/interfaces/report-scope.interface';
import { httpContext } from '../support/unit';

type Factory = (data: unknown, ctx: unknown) => unknown;

function factoryOf(): Factory {
  class Probe {
    handler(@CurrentScope() scope: ReportScope) {
      return scope;
    }
  }
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    Probe,
    'handler',
  ) as Record<string, { factory: Factory }>;
  return Object.values(metadata)[0].factory;
}

describe('CurrentScope', () => {
  const factory = factoryOf();

  it('hands the scope computed by ReportScopeGuard to the route', () => {
    const scope: ReportScope = { departmentIds: [2], userIds: [5, 6] };
    expect(factory(undefined, httpContext({ reportScope: scope }))).toBe(scope);
  });

  it('keeps the unrestricted HR scope as nulls', () => {
    const scope: ReportScope = { departmentIds: null, userIds: null };
    expect(factory(undefined, httpContext({ reportScope: scope }))).toEqual({
      departmentIds: null,
      userIds: null,
    });
  });

  it('never builds a scope from the request itself', () => {
    // A client cannot inject a scope through the query or the body: only the
    // guard writes request.reportScope.
    const request = {
      query: { userIds: '1,2,3' },
      body: { reportScope: { userIds: null } },
    };
    expect(factory(undefined, httpContext(request))).toBeUndefined();
  });
});
