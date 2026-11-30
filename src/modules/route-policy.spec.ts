import 'reflect-metadata';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { RequestMethod, Type } from '@nestjs/common';
import { AppModule } from '../app.module';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../common/enums/enums';
import { ReportScopeGuard } from './reports/report-scope.guard';
import { Access, ROUTE_POLICY } from '../../test/support/route-policy';

interface DeclaredRoute {
  key: string;
  access: Access;
  guards: unknown[];
}

/** Every controller reachable from AppModule, following module imports. */
function controllersOf(root: Type<unknown>): Type<unknown>[] {
  const seen = new Set<unknown>();
  const controllers: Type<unknown>[] = [];
  const visit = (module: unknown) => {
    if (!module || seen.has(module)) return;
    seen.add(module);
    const imports = (Reflect.getMetadata(MODULE_METADATA.IMPORTS, module) ??
      []) as unknown[];
    const own = (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, module) ??
      []) as Type<unknown>[];
    controllers.push(...own);
    imports.forEach(visit);
  };
  visit(root);
  return [...new Set(controllers)];
}

const join = (...parts: string[]) =>
  '/' +
  parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/');

function declaredRoutes(): DeclaredRoute[] {
  const routes: DeclaredRoute[] = [];
  for (const controller of controllersOf(AppModule)) {
    const base = (Reflect.getMetadata(PATH_METADATA, controller) ??
      '') as string;
    const classGuards = (Reflect.getMetadata(GUARDS_METADATA, controller) ??
      []) as unknown[];
    const classRoles = Reflect.getMetadata(ROLES_KEY, controller) as
      Role[] | undefined;

    const proto = controller.prototype as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      const handler = proto[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as
        RequestMethod | undefined;
      if (method === undefined) continue;
      const path = (Reflect.getMetadata(PATH_METADATA, handler) ??
        '') as string;
      const guards = [
        ...classGuards,
        ...((Reflect.getMetadata(GUARDS_METADATA, handler) ?? []) as unknown[]),
      ];
      const roles =
        (Reflect.getMetadata(ROLES_KEY, handler) as Role[] | undefined) ??
        classRoles;
      const access: Access = !guards.includes(JwtAuthGuard)
        ? 'public'
        : roles?.length
          ? [...roles].sort()
          : 'authenticated';
      routes.push({
        key: `${RequestMethod[method]} ${join(base, path)}`,
        access,
        guards,
      });
    }
  }
  return routes;
}

describe('route access policy', () => {
  const declared = declaredRoutes();
  const byKey = new Map(declared.map((route) => [route.key, route]));
  const expected = ROUTE_POLICY.map((rule) => ({
    key: `${rule.method} ${rule.path}`,
    access: Array.isArray(rule.access) ? [...rule.access].sort() : rule.access,
  }));

  it('has a policy entry for every route, and a route for every entry', () => {
    const missingPolicy = declared
      .map((route) => route.key)
      .filter((key) => !expected.some((rule) => rule.key === key));
    const missingRoute = expected
      .map((rule) => rule.key)
      .filter((key) => !byKey.has(key));
    expect({ missingPolicy, missingRoute }).toEqual({
      missingPolicy: [],
      missingRoute: [],
    });
    expect(declared).toHaveLength(ROUTE_POLICY.length);
  });

  it.each(expected.map((rule) => [rule.key, rule.access] as const))(
    '%s is %j',
    (key, access) => {
      expect(byKey.get(key)?.access).toEqual(access);
    },
  );

  it('checks roles on every route that lists roles', () => {
    const unchecked = declared.filter(
      (route) =>
        Array.isArray(route.access) && !route.guards.includes(RolesGuard),
    );
    expect(unchecked.map((route) => route.key)).toEqual([]);
  });

  it('runs the report scope guard on every report', () => {
    const reports = declared.filter((route) =>
      route.key.includes(' /reports/'),
    );
    expect(reports).toHaveLength(7);
    expect(
      reports.every((route) => route.guards.includes(ReportScopeGuard)),
    ).toBe(true);
  });
});
