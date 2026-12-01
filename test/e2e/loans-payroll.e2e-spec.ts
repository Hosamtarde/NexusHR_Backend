import { createE2eContext, E2eContext, settle } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Factory, Org } from '../support/factories';
import { Api, data, message } from '../support/e2e';
import {
  NotificationType,
  RepaymentStatus,
} from '../../src/common/enums/enums';

interface Schedule {
  loan_amount: number;
  installments_total: number;
  installments_paid: number;
  paid_amount: number;
  remaining_amount: number;
  is_settled: boolean;
  installments: {
    installment_no: number;
    amount: number;
    repayment_status: string;
    payroll_id: number | null;
    due_date: string;
  }[];
}

interface Payslip {
  payroll_id: number;
  user_id: number;
  basic_salary: number | string;
  bonuses: number | string;
  deductions: number | string;
  net_salary: number | string;
}

describe('Loan and payroll flow (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let loanId: number;
  let payslip: Payslip;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    org = await new Factory(ctx.dataSource).org();
    await api.prepare(org.hr, org.manager, org.employee, org.employee2);
  });

  afterAll(async () => {
    await settle();
    await ctx.close();
  });

  const schedule = async () =>
    data<Schedule>(
      await api
        .by(org.hr, 'get', `/loan-repayments/loan/${loanId}`)
        .expect(200),
    );

  it('the employee asks for a 1200 loan over 3 months', async () => {
    const res = await api
      .by(org.employee, 'post', '/requests')
      .send({
        request_type: 'loan',
        loan_amount: 1200,
        repayment_period: 3,
        reason: 'Car',
      })
      .expect(201);
    loanId = data<{ request_id: number }>(res).request_id;
  });

  it('has no schedule before approval', async () => {
    await api.by(org.hr, 'get', `/loan-repayments/loan/${loanId}`).expect(404);
  });

  it('HR approves and the monthly schedule is generated', async () => {
    await api
      .by(org.hr, 'put', `/requests/${loanId}/review`)
      .send({ status: 'approved' })
      .expect(200);
    const s = await schedule();
    expect(s).toMatchObject({
      loan_amount: 1200,
      installments_total: 3,
      installments_paid: 0,
      remaining_amount: 1200,
      is_settled: false,
    });
    expect(s.installments.map((i) => i.amount)).toEqual([400, 400, 400]);
    const dueDates = s.installments.map((i) => i.due_date);
    expect(dueDates).toEqual([...dueDates].sort());
  });

  it('payroll deducts the first instalment and links it to the payslip', async () => {
    const res = await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({
        salary_month: '2099-01-01',
        user_id: org.employee.user_id,
        bonuses: 100,
      })
      .expect(201);
    payslip = data<Payslip>(res);
    // decimal columns with a default come back as strings: compare numbers
    expect(
      [
        payslip.basic_salary,
        payslip.bonuses,
        payslip.deductions,
        payslip.net_salary,
      ].map(Number),
    ).toEqual([3000, 100, 400, 2700]);
    expect(payslip.user_id).toBe(org.employee.user_id);

    const s = await schedule();
    expect(s).toMatchObject({
      installments_paid: 1,
      paid_amount: 400,
      remaining_amount: 800,
    });
    expect(s.installments[0]).toMatchObject({
      repayment_status: RepaymentStatus.PAID,
      payroll_id: payslip.payroll_id,
    });
  });

  it('notifies the employee about the payslip and the instalment', async () => {
    await settle();
    const res = await api.by(org.employee, 'get', '/notifications').expect(200);
    const types = data<{ data: { type: string }[] }>(res).data.map(
      (n) => n.type,
    );
    expect(types).toEqual(
      expect.arrayContaining([
        NotificationType.PAYSLIP_GENERATED,
        NotificationType.LOAN_INSTALMENT_PAID,
      ]),
    );
  });

  it('refuses a second payslip for the same salary_month', async () => {
    const res = await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: '2099-01-01', user_id: org.employee.user_id })
      .expect(409);
    expect(message(res)).toContain('already generated');
  });

  it('lets the employee read their own payslips only', async () => {
    const mine = await api.by(org.employee, 'get', '/payroll/me').expect(200);
    expect(
      data<{ data: Payslip[] }>(mine).data.every(
        (p) => p.user_id === org.employee.user_id,
      ),
    ).toBe(true);
    await api
      .by(org.employee, 'get', `/payroll/${payslip.payroll_id}`)
      .expect(403);
    await api
      .by(org.employee2, 'get', `/payroll/employee/${org.employee.user_id}`)
      .expect(403);
    await api
      .by(org.employee, 'get', `/loan-repayments/loan/${loanId}`)
      .expect(403);
  });

  it('answers 404 to an employee who has no payslip yet', async () => {
    const res = await api.by(org.employee2, 'get', '/payroll/me').expect(404);
    expect(message(res)).toBe(
      `No payroll records found for user #${org.employee2.user_id}`,
    );
  });

  it('recomputes the net salary when HR edits the payslip', async () => {
    const res = await api
      .by(org.hr, 'put', `/payroll/${payslip.payroll_id}`)
      .send({ bonuses: 250 })
      .expect(200);
    const edited = data<Payslip>(res);
    expect([edited.bonuses, edited.net_salary].map(Number)).toEqual([
      250, 2850,
    ]);
  });

  it('bulk generation pays every active employee and takes the next instalment', async () => {
    const res = await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: '2099-02-01' })
      .expect(201);
    expect(data<Payslip[]>(res)).toHaveLength(7);
    const s = await schedule();
    expect(s.installments.map((i) => i.repayment_status)).toEqual([
      RepaymentStatus.PAID,
      RepaymentStatus.PAID,
      RepaymentStatus.PENDING,
    ]);
  });

  it('validates the generation request', async () => {
    await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: 'Jan' })
      .expect(400);
    await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: '2099-03-01', bonuses: -1 })
      .expect(400);
  });

  it('refuses with 409 to delete a payslip that paid an instalment', async () => {
    const res = await api
      .by(org.hr, 'delete', `/payroll/${payslip.payroll_id}`)
      .expect(409);
    expect(message(res)).toBe(
      `Payroll record #${payslip.payroll_id} paid a loan instalment and cannot be deleted`,
    );
    await api.by(org.hr, 'get', `/payroll/${payslip.payroll_id}`).expect(200);
  });

  it('still deletes a payslip without a linked instalment', async () => {
    const res = await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: '2099-05-01', user_id: org.employee2.user_id })
      .expect(201);
    const id = data<Payslip>(res).payroll_id;
    await api.by(org.hr, 'delete', `/payroll/${id}`).expect(200);
    await api.by(org.hr, 'get', `/payroll/${id}`).expect(404);
  });

  it('refuses a second payslip for the same month sent with another day', async () => {
    const before = await schedule();
    const res = await api
      .by(org.hr, 'post', '/payroll/generate')
      .send({ salary_month: '2099-01-15', user_id: org.employee.user_id })
      .expect(409);
    expect(message(res)).toBe(
      'Payroll for this employee already generated for 2099-01-01',
    );
    expect((await schedule()).installments_paid).toBe(before.installments_paid);
  });
});
