import { existsSync } from 'fs';
import { Workbook } from 'exceljs';
import { executablePath } from 'puppeteer';
import type { Response } from 'supertest';
import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import { Role } from '../../src/common/enums/enums';

const RANGE = 'from=2026-11-01&to=2026-11-30';
const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Collects a binary response body into a Buffer. */
const binary = (
  res: Response,
  done: (error: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

interface Report {
  title: string;
  rows: Record<string, unknown>[];
  summary: { label: string; value: unknown }[];
}

describe('Reports (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let hasBrowser: boolean;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    const factory = new Factory(ctx.dataSource);
    org = await factory.org();
    for (const user of [
      org.employee,
      org.employee2,
      org.sameDeptPeer,
      org.outsider,
    ]) {
      await factory.attendance({
        userId: user.user_id,
        date: '2026-11-02',
        hours: 8,
      });
    }
    await factory.payroll({
      userId: org.employee.user_id,
      month: '2026-11-01',
    });
    await api.prepare(org.hr, org.manager, org.employee);
    hasBrowser = existsSync(await executablePath());
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  describe('formats', () => {
    it.each([
      'dashboard',
      'attendance',
      'leave-balances',
      'payroll',
      'performance',
      'tasks',
      'recruitment',
    ])(
      'HR gets the %s report as JSON in the standard wrapper',
      async (name) => {
        const res = await api
          .by(org.hr, 'get', `/reports/${name}?${RANGE}`)
          .expect(200);
        const report = data<Report>(res);
        expect(typeof report.title).toBe('string');
        expect(Array.isArray(report.rows)).toBe(true);
        expect(report.summary.length).toBeGreaterThan(0);
      },
    );

    it('exports Excel as a real workbook download, not wrapped', async () => {
      const res = await api
        .by(org.hr, 'get', `/reports/attendance?${RANGE}&format=excel`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(res.headers['content-type']).toBe(XLSX);
      expect(res.headers['content-disposition']).toContain(
        'filename="report_2026-11-01_2026-11-30.xlsx"',
      );
      const workbook = new Workbook();
      await workbook.xlsx.load(res.body as never);
      const sheet = workbook.getWorksheet('Report')!;
      expect(sheet.getCell(1, 1).text).toBe('تقرير الحضور والغياب');
      expect(sheet.rowCount).toBeGreaterThan(7);
    });

    it('exports the dashboard to Excel too', async () => {
      const res = await api
        .by(org.manager, 'get', '/reports/dashboard?format=excel')
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(res.headers['content-type']).toBe(XLSX);
      expect((res.body as Buffer).length).toBeGreaterThan(1000);
    });

    it('exports PDF when a Chromium is installed (skipped otherwise)', async () => {
      if (!hasBrowser) {
        console.warn(
          'PDF export not checked: no Chromium for Puppeteer on this machine',
        );
        return;
      }
      const res = await api
        .by(org.hr, 'get', `/reports/payroll?${RANGE}&format=pdf`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      const body = res.body as Buffer;
      expect(body.subarray(0, 5).toString()).toBe('%PDF-');
      expect(body.length).toBeGreaterThan(2000);
    }, 60_000);

    it('rejects an unknown format and a broken range', async () => {
      await api
        .by(org.hr, 'get', `/reports/attendance?${RANGE}&format=csv`)
        .expect(400);
      await api
        .by(org.hr, 'get', '/reports/attendance?from=2026-11-30&to=2026-11-01')
        .expect(400);
      await api
        .by(org.hr, 'get', '/reports/attendance?to=2026-11-01')
        .expect(400);
      await api
        .by(org.hr, 'get', `/reports/attendance?${RANGE}&departmentId=abc`)
        .expect(400);
    });
  });

  describe('manager scope', () => {
    it('lets a manager run team reports but not payroll or recruitment', async () => {
      await api
        .by(org.manager, 'get', `/reports/attendance?${RANGE}`)
        .expect(200);
      await api.by(org.manager, 'get', `/reports/payroll?${RANGE}`).expect(403);
      await api
        .by(org.manager, 'get', `/reports/recruitment?${RANGE}`)
        .expect(403);
    });

    it('keeps a manager inside the departments of the team', async () => {
      const res = await api
        .by(
          org.manager,
          'get',
          `/reports/attendance?${RANGE}&departmentId=${org.sales.department_id}`,
        )
        .expect(403);
      expect(message(res)).toBe(
        'You can only view reports for departments your team belongs to',
      );
      const own = await api
        .by(
          org.manager,
          'get',
          `/reports/attendance?${RANGE}&departmentId=${org.engineering.department_id}`,
        )
        .expect(200);
      const departments = new Set(
        data<Report>(own).rows.map((row) => row.department),
      );
      expect([...departments]).toEqual(['Engineering']);
    });

    describe('a manager with nobody reporting to them', () => {
      let lonely: Awaited<ReturnType<Factory['user']>>;

      beforeAll(async () => {
        lonely = await new Factory(ctx.dataSource).user({
          role: Role.MANAGER,
          departmentId: org.sales.department_id,
          reportsTo: org.hr.user_id,
        });
        await api.prepare(lonely);
      });

      // TODO: known bug. The subtree of a manager always contains the manager,
      // so their own department becomes the scope and the "no team" branch
      // of ReportScopeGuard is never reached for a manager with a department.
      it.failing('is refused', async () => {
        const res = await api
          .by(lonely, 'get', `/reports/attendance?${RANGE}`)
          .expect(403);
        expect(message(res)).toBe(
          'No employees report to you, so no report scope applies to you',
        );
      });

      it('today sees the whole department instead', async () => {
        const res = await api
          .by(lonely, 'get', `/reports/attendance?${RANGE}`)
          .expect(200);
        expect(data<Report>(res).rows.map((row) => row.employee)).toContain(
          org.outsider.fullName,
        );
      });

      it('is refused when they have no department at all', async () => {
        const detached = await new Factory(ctx.dataSource).user({
          role: Role.MANAGER,
        });
        await api.prepare(detached);
        await api
          .by(detached, 'get', `/reports/attendance?${RANGE}`)
          .expect(403);
      });
    });

    it('keeps reports away from employees', async () => {
      await api.by(org.employee, 'get', '/reports/dashboard').expect(403);
    });

    // TODO: known bug. The manager scope is the set of departments of the
    // team, so colleagues in the same department who report to another
    // manager (Sami here) show up in the manager's reports.
    it.failing(
      'shows a manager only the people in the reporting line',
      async () => {
        const res = await api
          .by(org.manager, 'get', `/reports/attendance?${RANGE}`)
          .expect(200);
        expect(data<Report>(res).rows.map((row) => row.employee)).not.toContain(
          org.sameDeptPeer.fullName,
        );
      },
    );
  });
});
