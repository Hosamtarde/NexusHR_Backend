import { createE2eContext, E2eContext } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org, SeededUser } from '../support/factories';
import { Api, Method } from '../support/e2e';
import { Access, ROUTE_POLICY } from '../support/route-policy';
import { Role } from '../../src/common/enums/enums';

type Actor = 'anonymous' | Role.EMPLOYEE | Role.MANAGER | Role.HR_ADMIN;
const ACTORS: Actor[] = [
  'anonymous',
  Role.EMPLOYEE,
  Role.MANAGER,
  Role.HR_ADMIN,
];

/** What a request by this actor should get, given the policy. */
function expectation(access: Access, actor: Actor): 'allowed' | 401 | 403 {
  if (access === 'public') return 'allowed';
  if (actor === 'anonymous') return 401;
  if (access === 'authenticated') return 'allowed';
  return access.includes(actor) ? 'allowed' : 403;
}

const cases = ROUTE_POLICY.flatMap((rule) =>
  ACTORS.map((actor) => ({
    name: `${rule.method} ${rule.path}`,
    rule,
    actor,
    expected: expectation(rule.access, actor),
  })),
);

describe('RBAC matrix: every route x every role (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let users: Record<Exclude<Actor, 'anonymous'>, SeededUser>;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    users = {
      [Role.EMPLOYEE]: org.employee,
      [Role.MANAGER]: org.manager,
      [Role.HR_ADMIN]: org.hr,
    };
  });

  afterAll(async () => {
    await ctx.close();
  });

  it(`covers all ${ROUTE_POLICY.length} routes for ${ACTORS.length} actors`, () => {
    expect(cases).toHaveLength(ROUTE_POLICY.length * ACTORS.length);
  });

  it.each(cases)(
    '$name as $actor -> $expected',
    async ({ rule, actor, expected }) => {
      // Unknown ids keep every allowed call side-effect free (404/400). Routes
      // that read one employee also check the manager scope, so they target an
      // employee who reports to the manager: this matrix is about roles only.
      const target = rule.path.includes('/employee/')
        ? String(org.employee.user_id)
        : '999999';
      const path =
        rule.path.replace(/:id|:userId/g, target) +
        (rule.query ? `?${rule.query}` : '');
      const method = rule.method.toLowerCase() as Method;
      const res =
        actor === 'anonymous'
          ? await api.call(method, path)
          : await api.as(users[actor], method, path);

      if (rule.sharedSecret) {
        // The only exemption: a token gives nothing here, the secret is what
        // counts. .env.test leaves it empty, so the route is disabled (503).
        expect([401, 503]).toContain(res.status);
      } else if (expected === 'allowed') {
        expect([401, 403]).not.toContain(res.status);
        expect(res.status).toBeLessThan(500);
      } else {
        expect(res.status).toBe(expected);
      }
    },
  );
});
