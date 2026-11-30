import { lastValueFrom, of, throwError } from 'rxjs';
import { ActivityLogInterceptor } from './activity-log.interceptor';
import { ActivityAction } from '../enums/enums';
import { httpContext, flushPromises } from '../../../test/support/unit';

describe('ActivityLogInterceptor', () => {
  let recorded: Record<string, unknown>[];
  let interceptor: ActivityLogInterceptor;

  beforeEach(() => {
    recorded = [];
    interceptor = new ActivityLogInterceptor({
      record: (data: Record<string, unknown>) => {
        recorded.push(data);
        return Promise.resolve();
      },
    } as never);
  });

  const call = async (
    request: Record<string, unknown>,
    outcome: 'ok' | 'error' = 'ok',
  ) => {
    const handler = {
      handle: () =>
        outcome === 'ok'
          ? of({ done: true })
          : throwError(() => new Error('boom')),
    };
    try {
      await lastValueFrom(interceptor.intercept(httpContext(request), handler));
    } catch {
      // the error itself is not under test here
    }
    await flushPromises();
  };

  it.each([
    ['POST', ActivityAction.CREATE],
    ['PUT', ActivityAction.UPDATE],
    ['PATCH', ActivityAction.UPDATE],
    ['DELETE', ActivityAction.DELETE],
  ])('records %s as %s', async (method, action) => {
    await call({
      method,
      route: { path: '/employees/:id' },
      originalUrl: '/employees/12',
      params: { id: '12' },
      user: { user_id: 3 },
    });

    expect(recorded).toEqual([
      {
        user_id: 3,
        action,
        entity: 'employees',
        entity_id: 12,
        method,
        path: '/employees/12',
      },
    ]);
  });

  it('does not record reads', async () => {
    await call({ method: 'GET', route: { path: '/employees' } });
    expect(recorded).toEqual([]);
  });

  it('never records the auth routes (login carries passwords)', async () => {
    await call({ method: 'POST', route: { path: '/auth/login' } });
    expect(recorded).toEqual([]);
  });

  it('records nothing when the handler fails', async () => {
    await call(
      { method: 'POST', route: { path: '/departments' }, user: { user_id: 1 } },
      'error',
    );
    expect(recorded).toEqual([]);
  });

  it('leaves entity_id empty for a non-numeric id and keeps anonymous users', async () => {
    await call({
      method: 'POST',
      url: '/recruitment/apply',
      params: { id: 'abc' },
    });

    expect(recorded[0]).toMatchObject({
      user_id: undefined,
      entity: 'recruitment',
      entity_id: undefined,
      path: '/recruitment/apply',
    });
  });

  it('falls back to "unknown" for the root path', async () => {
    await call({ method: 'POST', route: { path: '/' }, originalUrl: '/' });
    expect(recorded[0]).toMatchObject({ entity: 'unknown' });
  });
});
