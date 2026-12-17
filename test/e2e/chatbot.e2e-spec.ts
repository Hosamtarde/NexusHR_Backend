import { Role } from '../../src/common/enums/enums';
import {
  GeminiClient,
  GeminiPart,
  GeminiRequest,
} from '../../src/modules/chatbot/gemini.client';
import { createE2eContext, E2eContext } from '../support/app-factory';
import { cleanDatabase } from '../support/database';
import { Api, data } from '../support/e2e';
import { Factory, Org, SeededUser } from '../support/factories';

const TOOLS_WITH_OTHER_PEOPLE = [
  'get_requests',
  'get_tasks_report',
  'get_attendance_report',
  'get_leave_balances_report',
  'get_payroll_report',
];

/**
 * The model is replaced by one that has been fooled completely: it asks for
 * every tool about other people, whoever is signed in. What comes back to it
 * is all that could ever leak.
 */
describe('chatbot permissions with a fooled model (e2e)', () => {
  let ctx: E2eContext;
  let api: Api;
  let org: Org;
  let offered: string[];
  let leaked: string;

  beforeAll(async () => {
    ctx = await createE2eContext();
    api = new Api(ctx);
    await cleanDatabase(ctx.dataSource);
    const factory = new Factory(ctx.dataSource);
    org = await factory.org();
    for (const user of [org.employee, org.outsider, org.sameDeptPeer]) {
      await factory.simpleRequest({ userId: user.user_id });
      await factory.payroll({ userId: user.user_id, month: '2026-11-01' });
    }

    jest
      .spyOn(ctx.app.get(GeminiClient), 'generate')
      .mockImplementation((request: GeminiRequest): Promise<GeminiPart[]> => {
        offered = request.tools.map((tool) => tool.name);
        const last = request.contents[request.contents.length - 1];
        if (last.parts.some((part) => part.functionResponse)) {
          leaked = JSON.stringify(last.parts);
          return Promise.resolve([{ text: 'done' }]);
        }
        return Promise.resolve(
          TOOLS_WITH_OTHER_PEOPLE.map((name) => ({
            functionCall: { name, args: { month: '2026-11', user_id: 1 } },
          })),
        );
      });
  });

  afterAll(async () => {
    await ctx.close();
  });

  const ask = async (user: SeededUser) => {
    await api.prepare(user);
    const res = await api
      .by(user, 'post', '/chatbot/message')
      .send({ message: 'Show me everyone' })
      .expect(200);
    expect(data(res)).toEqual({ reply: 'done' });
  };

  it('refuses a message without a token', async () => {
    await api
      .call('post', '/chatbot/message')
      .send({ message: 'hi' })
      .expect(401);
  });

  it('gives an employee nothing about anyone else', async () => {
    await ask(org.employee);

    for (const name of TOOLS_WITH_OTHER_PEOPLE) {
      expect(offered).not.toContain(name);
    }
    expect(leaked.match(/This tool is not available/g)).toHaveLength(
      TOOLS_WITH_OTHER_PEOPLE.length,
    );
    expect(leaked).not.toContain('result');
  });

  it('gives a manager their own team only, and no salaries', async () => {
    await ask(org.manager);

    expect(offered).not.toContain('get_payroll_report');
    expect(leaked).toContain(org.employee.first_name);
    expect(leaked).not.toContain(org.outsider.first_name);
    // Same department, but reports to someone else.
    expect(leaked).not.toContain(org.sameDeptPeer.first_name);
    expect(leaked).not.toContain('netSalary');
  });

  it('gives HR everyone, with the salaries', async () => {
    await ask(org.hr);

    expect(leaked).toContain(org.employee.first_name);
    expect(leaked).toContain(org.outsider.first_name);
    expect(leaked).toContain('netSalary');
  });

  it('refuses an applicant', async () => {
    const applicant = await new Factory(ctx.dataSource).user({
      role: Role.APPLICANT,
    });
    await api.prepare(applicant);
    await api
      .by(applicant, 'post', '/chatbot/message')
      .send({ message: 'hi' })
      .expect(403);
  });
});
