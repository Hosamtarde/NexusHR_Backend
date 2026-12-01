import { Workbook } from 'exceljs';
import { ExcelService } from './excel.service';
import { ReportResult } from '../interfaces/report-result.interface';

describe('ExcelService', () => {
  const report: ReportResult = {
    title: 'Payroll Report',
    period: { from: '2026-11-01', to: '2026-11-30' },
    columns: [
      { key: 'employee', label: 'Employee', type: 'text', width: 24 },
      { key: 'net', label: 'Net', type: 'money' },
      { key: 'rate', label: 'Percentage', type: 'percent' },
      { key: 'month', label: 'Month', type: 'date' },
    ],
    rows: [
      { employee: 'Eyad', net: '2666.67', rate: 68, month: '2026-11-01' },
      { employee: 'Ehab', net: 3000, rate: null, month: undefined },
    ],
    summary: [{ label: 'Total', value: '5,666.67' }],
    generatedAt: '2026-11-30T10:00:00.000Z',
  };

  it('writes a workbook that Excel can open back, with every value in place', async () => {
    const buffer = await new ExcelService().build(report);

    const workbook = new Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.getWorksheet('Report')!;

    expect(sheet.views[0]).toMatchObject({ rightToLeft: true });
    expect(sheet.getCell(1, 1).value).toBe('Payroll Report');
    expect(sheet.getCell(2, 1).text).toContain('2026-11-01');
    expect(
      [1, 2, 3, 4].map((col) => sheet.getRow(4).getCell(col).value),
    ).toEqual(['Employee', 'Net', 'Percentage', 'Month']);

    expect(sheet.getCell(5, 1).value).toBe('Eyad');
    expect(sheet.getCell(5, 2).value).toBe(2666.67);
    expect(sheet.getCell(5, 3).value).toBe(68);
    expect(sheet.getCell(5, 4).value).toBe('2026-11-01');
    expect(sheet.getCell(6, 3).value).toBe('');
    expect(sheet.getColumn(2).numFmt).toContain('#,##0.00');

    expect(sheet.getCell(9, 1).value).toBe('Total');
    expect(sheet.getCell(9, 2).value).toBe('5,666.67');
  });

  it('builds an empty report with headers only', async () => {
    const buffer = await new ExcelService().build({ ...report, rows: [] });
    const workbook = new Workbook();
    await workbook.xlsx.load(buffer as never);
    expect(workbook.getWorksheet('Report')!.getCell(4, 1).value).toBe(
      'Employee',
    );
  });
});
