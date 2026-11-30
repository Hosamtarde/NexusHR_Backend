import { StreamableFile } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { ResponseInterceptor } from './response.interceptor';
import { httpContext } from '../../../test/support/unit';

describe('ResponseInterceptor', () => {
  const interceptor = new ResponseInterceptor<unknown>();
  const run = (data: unknown) =>
    lastValueFrom(
      interceptor.intercept(httpContext({}), { handle: () => of(data) }),
    );

  it('wraps the handler result in { success, data, timestamp }', async () => {
    const before = Date.now();
    const result = (await run({ id: 1 })) as {
      success: boolean;
      data: unknown;
      timestamp: string;
    };

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: 1 });
    expect(new Date(result.timestamp).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    expect(result.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it('keeps null and empty results inside the wrapper', async () => {
    expect(await run(null)).toMatchObject({ success: true, data: null });
    expect(await run([])).toMatchObject({ success: true, data: [] });
  });

  it('passes file downloads through untouched', async () => {
    const file = new StreamableFile(Buffer.from('pdf'));
    expect(await run(file)).toBe(file);
  });
});
