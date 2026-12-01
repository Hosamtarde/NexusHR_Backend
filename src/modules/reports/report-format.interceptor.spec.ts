import { PayloadTooLargeException, StreamableFile } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { ReportFormatInterceptor } from './report-format.interceptor';
import { ReportResult } from './interfaces/report-result.interface';
import { MAX_REPORT_ROWS } from './report.constants';
import { httpContext } from '../../../test/support/unit';

describe('ReportFormatInterceptor', () => {
  let headers: Record<string, string>;
  let built: string[];
  let interceptor: ReportFormatInterceptor;

  const report = (rows = 2): ReportResult => ({
    title: 'Attendance Report: November/2026',
    period: { from: '2026-11-01', to: '2026-11-30' },
    columns: [{ key: 'a', label: 'A', type: 'text' }],
    rows: Array.from({ length: rows }, (_, i) => ({ a: i })),
    summary: [],
    generatedAt: '2026-11-30T10:00:00.000Z',
  });

  beforeEach(() => {
    headers = {};
    built = [];
    interceptor = new ReportFormatInterceptor(
      {
        build: () => {
          built.push('excel');
          return Promise.resolve(Buffer.from('xlsx'));
        },
      },
      {
        build: () => {
          built.push('pdf');
          return Promise.resolve(Buffer.from('%PDF'));
        },
      } as never,
    );
  });

  const run = (format: string | undefined, result: ReportResult) =>
    lastValueFrom(
      interceptor.intercept(
        httpContext(
          { query: { format } },
          {
            setHeader: (name: string, value: string) => {
              headers[name] = value;
            },
          },
        ),
        { handle: () => of(result) },
      ),
    );

  it('returns the JSON report untouched by default', async () => {
    const result = report();
    await expect(run(undefined, result)).resolves.toBe(result);
    await expect(run('json', result)).resolves.toBe(result);
    expect(built).toEqual([]);
  });

  it('turns the report into an Excel download', async () => {
    const file = await run('excel', report());
    expect(file).toBeInstanceOf(StreamableFile);
    expect(headers['Content-Type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(headers['Content-Disposition']).toContain(
      'filename="report_2026-11-01_2026-11-30.xlsx"',
    );
  });

  it('turns the report into a PDF with an encoded, filesystem-safe name', async () => {
    await run('pdf', report());
    expect(headers['Content-Type']).toBe('application/pdf');
    const encoded = headers['Content-Disposition'].split("UTF-8''")[1];
    const name = decodeURIComponent(encoded);
    expect(name).toBe(
      'Attendance Report November2026 2026-11-01_2026-11-30.pdf',
    );
    expect(built).toEqual(['pdf']);
  });

  it(`refuses reports over ${MAX_REPORT_ROWS} rows in every format`, async () => {
    await expect(run(undefined, report(MAX_REPORT_ROWS + 1))).rejects.toThrow(
      PayloadTooLargeException,
    );
    await expect(run('pdf', report(MAX_REPORT_ROWS + 1))).rejects.toThrow(
      'exceeds the limit of 5000',
    );
    await expect(run('json', report(MAX_REPORT_ROWS))).resolves.toBeDefined();
  });
});
