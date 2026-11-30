import { Logger } from '@nestjs/common';
import { MailService } from './mail.service';

describe('MailService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('passes the template and its context to the mailer', async () => {
    const sent: unknown[] = [];
    const service = new MailService({
      sendMail: (options: unknown) => {
        sent.push(options);
        return Promise.resolve();
      },
    } as never);

    await service.send('a@example.test', 'Hi', 'payslip-generated', { x: 1 });

    expect(sent).toEqual([
      {
        to: 'a@example.test',
        subject: 'Hi',
        template: 'payslip-generated',
        context: { x: 1 },
      },
    ]);
  });

  it('never throws when the SMTP server fails, so the request still succeeds', async () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const service = new MailService({
      sendMail: () => Promise.reject(new Error('ECONNREFUSED')),
    } as never);

    await expect(
      service.send('a@example.test', 'Hi', 'payslip-generated', {}),
    ).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      'Mail "payslip-generated" to a@example.test failed',
      expect.any(String),
    );
  });
});
