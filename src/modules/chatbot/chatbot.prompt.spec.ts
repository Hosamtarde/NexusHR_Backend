import { Role } from '../../common/enums/enums';
import { buildSystemPrompt } from './chatbot.prompt';

describe('buildSystemPrompt', () => {
  const today = '2026-12-21';

  it.each([Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN])(
    'tells the %s model to follow the language of the latest message',
    (role) => {
      const prompt = buildSystemPrompt(today, role);
      expect(prompt).toContain(
        "Reply in the language of the user's latest message",
      );
      expect(prompt).toContain('This includes refusals and error messages.');
    },
  );

  it('includes the date it was given', () => {
    expect(buildSystemPrompt(today, Role.EMPLOYEE)).toContain(
      `Today is ${today}.`,
    );
  });

  it('tells the manager model it cannot see the salaries of the team', () => {
    expect(buildSystemPrompt(today, Role.MANAGER)).toContain(
      'You cannot see the salaries of their team.',
    );
  });

  it("limits the employee model to the user's own data", () => {
    expect(buildSystemPrompt(today, Role.EMPLOYEE)).toContain(
      "You can only see the signed-in user's own data.",
    );
  });
});
