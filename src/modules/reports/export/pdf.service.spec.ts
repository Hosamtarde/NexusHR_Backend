import { PdfService } from './pdf.service';
import { ReportResult } from '../interfaces/report-result.interface';

const browser = {
  launches: 0,
  connected: true,
  closed: false,
  pages: [] as {
    html: string;
    options: Record<string, unknown>;
    closed: boolean;
  }[],
  failPdf: false,
};

jest.mock('puppeteer', () => ({
  launch: () => {
    browser.launches += 1;
    return Promise.resolve({
      get connected() {
        return browser.connected;
      },
      close: () => {
        browser.closed = true;
        return Promise.resolve();
      },
      newPage: () => {
        const page = { html: '', options: {}, closed: false };
        browser.pages.push(page);
        return Promise.resolve({
          setContent: (html: string) => {
            page.html = html;
            return Promise.resolve();
          },
          pdf: (options: Record<string, unknown>) => {
            if (browser.failPdf) return Promise.reject(new Error('crash'));
            page.options = options;
            return Promise.resolve(new Uint8Array([37, 80, 68, 70]));
          },
          close: () => {
            page.closed = true;
            return Promise.resolve();
          },
        });
      },
    });
  },
}));

describe('PdfService', () => {
  const report = (columns = 3, rows = 1): ReportResult => ({
    title: 'Payroll <Report>',
    period: { from: '2026-11-01', to: '2026-11-30' },
    columns: Array.from({ length: columns }, (_, i) => ({
      key: `c${i}`,
      label: `Col ${i}`,
      type: i === 0 ? 'text' : 'money',
    })),
    rows: Array.from({ length: rows }, () => ({ c0: 'Eyad', c1: 1234.5 })),
    summary: [{ label: 'Total', value: 7 }],
    generatedAt: '2026-11-30T10:15:42.000Z',
  });

  beforeEach(() => {
    browser.launches = 0;
    browser.connected = true;
    browser.closed = false;
    browser.pages = [];
    browser.failPdf = false;
  });

  it('renders the report HTML with formatted, escaped values', async () => {
    const pdf = await new PdfService().build(report());

    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    const html = browser.pages[0].html;
    expect(html).toContain('Payroll &lt;Report&gt;');
    expect(html).toContain('2026-11-01 — 2026-11-30');
    expect(html).toContain('2026-11-30 10:15');
    expect(html).toContain('1,234.50 ₪');
    expect(html).toContain('—'); // empty money cell
    expect(html).toContain('<svg');
  });

  it('shows the empty state when there are no rows', async () => {
    await new PdfService().build(report(3, 0));
    expect(browser.pages[0].html).toContain('لا توجد بيانات ضمن هذه الفترة');
  });

  it('switches to landscape for wide reports', async () => {
    const service = new PdfService();
    await service.build(report(5));
    await service.build(report(6));
    expect(browser.pages.map((p) => p.options.landscape)).toEqual([
      false,
      true,
    ]);
    expect(browser.pages[0].options).toMatchObject({
      format: 'A4',
      printBackground: true,
    });
  });

  it('starts the browser once and relaunches it after a crash', async () => {
    const service = new PdfService();
    await service.build(report());
    await service.build(report());
    expect(browser.launches).toBe(1);

    browser.connected = false;
    await service.build(report());
    expect(browser.launches).toBe(2);
  });

  it('closes the page even when rendering fails', async () => {
    browser.failPdf = true;
    await expect(new PdfService().build(report())).rejects.toThrow('crash');
    expect(browser.pages[0].closed).toBe(true);
  });

  it('closes the browser on shutdown', async () => {
    const service = new PdfService();
    await service.onModuleDestroy();
    expect(browser.closed).toBe(false);
    await service.build(report());
    await service.onModuleDestroy();
    expect(browser.closed).toBe(true);
  });
});
