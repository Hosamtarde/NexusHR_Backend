import { createE2eContext, E2eContext } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory } from '../support/factories';
import { Api } from '../support/e2e';

/**
 * The only suite that runs with rate limiting on, as in production. Each
 * suite boots its own app, so the in-memory counters start from zero.
 */
describe('Rate limiting (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let previous: string | undefined;

  beforeAll(async () => {
    previous = process.env.THROTTLE_DISABLED;
    process.env.THROTTLE_DISABLED = 'false';
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
  });

  afterAll(async () => {
    process.env.THROTTLE_DISABLED = previous;
    await ctx.close();
  });

  it('allows 5 login attempts a minute, then answers 429', async () => {
    const user = await new Factory(ctx.dataSource).user();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await api
        .call('post', '/auth/login')
        .send({ email: user.email, password: 'wrong-password' });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('answers 429 in the standard error shape with a retry hint', async () => {
    const res = await api
      .call('post', '/auth/login')
      .send({ email: 'x@example.test', password: 'whatever1' })
      .expect(429);
    expect(res.body).toMatchObject({ statusCode: 429, path: '/auth/login' });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('allows 10 refresh attempts a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push(
        (await api.call('post', '/auth/refresh').send({ refresh_token: 'x' }))
          .status,
      );
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('allows 3 job applications an hour', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      statuses.push((await api.call('post', '/recruitment/apply')).status);
    }
    expect(statuses).toEqual([400, 400, 400, 429]);
  });

  it('applies the default limit of 120 requests a minute elsewhere', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 121; i += 1) {
      statuses.push((await api.call('get', '/')).status);
    }
    expect(statuses.filter((status) => status === 200)).toHaveLength(120);
    expect(statuses[120]).toBe(429);
  });
});
