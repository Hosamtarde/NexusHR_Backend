import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReportQueryDto } from '../../modules/reports/dto/report-query.dto';

describe('IsNotBefore (via ReportQueryDto)', () => {
  const errorsFor = async (query: Record<string, unknown>) => {
    const errors = await validate(plainToInstance(ReportQueryDto, query));
    return errors.map((error) => error.property);
  };

  it('accepts a range that ends after it starts', async () => {
    expect(await errorsFor({ from: '2026-01-01', to: '2026-01-31' })).toEqual(
      [],
    );
  });

  it('accepts a single-day range', async () => {
    expect(await errorsFor({ from: '2026-03-05', to: '2026-03-05' })).toEqual(
      [],
    );
  });

  it('rejects a range that ends before it starts', async () => {
    expect(await errorsFor({ from: '2026-02-01', to: '2026-01-31' })).toEqual([
      'to',
    ]);
  });

  it('leaves malformed dates to IsDateString instead of failing twice', async () => {
    expect(await errorsFor({ from: 'not-a-date', to: '2026-01-31' })).toEqual([
      'from',
    ]);
  });

  it('rejects an unknown export format and a non-integer department', async () => {
    expect(
      await errorsFor({
        from: '2026-01-01',
        to: '2026-01-02',
        format: 'csv',
        departmentId: '1.5',
      }),
    ).toEqual(['departmentId', 'format']);
  });
});
