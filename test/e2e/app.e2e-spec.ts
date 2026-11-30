import { createE2eContext, E2eContext } from '../support/app-factory';
import { Api } from '../support/e2e';

describe('App pipeline (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('GET / answers inside the { success, data, timestamp } wrapper', async () => {
    const res = await api.call('get', '/').expect(200);
    expect(res.body).toEqual({
      success: true,
      data: 'Hello World!',
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/) as unknown,
    });
  });

  it('answers an unknown route with the error shape of the exception filter', async () => {
    const res = await api.call('get', '/does-not-exist').expect(404);
    expect(res.body).toEqual({
      statusCode: 404,
      message: 'Cannot GET /does-not-exist',
      path: '/does-not-exist',
      timestamp: expect.any(String) as unknown,
    });
  });

  it('sends the helmet security headers', async () => {
    const res = await api.call('get', '/');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows the configured front-end origin only', async () => {
    const allowed = await api
      .call('get', '/')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    const other = await api
      .call('get', '/')
      .set('Origin', 'http://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
