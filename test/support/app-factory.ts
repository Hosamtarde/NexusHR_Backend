import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { RocketChatService } from '../../src/modules/rocketchat/rocketchat.service';
import { MailService } from '../../src/modules/mail/mail.service';
import { NotificationsGateway } from '../../src/modules/notifications/notifications.gateway';
import { FakeRocketChat } from './fake-rocket-chat';

export interface SentMail {
  to: string;
  subject: string;
  template: string;
  context: Record<string, unknown>;
}

export interface TestContext {
  moduleRef: TestingModule;
  dataSource: DataSource;
  chat: FakeRocketChat;
  /** Mails rendered through the real MailService (JSON transport, no SMTP). */
  mails: SentMail[];
  close(): Promise<void>;
}

/** Records live pushes; used where no WebSocket server is running. */
export class RecordingGateway {
  pushes: { userIds: number[]; payload: unknown }[] = [];

  pushToUsers(userIds: number[], payload: unknown): void {
    if (userIds.length) this.pushes.push({ userIds, payload });
  }

  pushToUser(userId: number, payload: unknown): void {
    this.pushes.push({ userIds: [userId], payload });
  }
}

async function compileModule(
  chat: FakeRocketChat,
  gateway?: RecordingGateway,
): Promise<TestingModule> {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RocketChatService)
    .useValue(chat);
  if (gateway) {
    builder = builder.overrideProvider(NotificationsGateway).useValue(gateway);
  }
  return builder.compile();
}

function captureMails(moduleRef: TestingModule): SentMail[] {
  const mails: SentMail[] = [];
  const mailService = moduleRef.get(MailService);
  const original = mailService.send.bind(mailService) as MailService['send'];
  mailService.send = async (to, subject, template, context) => {
    mails.push({ to, subject, template, context });
    await original(to, subject, template, context);
  };
  return mails;
}

export interface IntegrationContext extends TestContext {
  gateway: RecordingGateway;
}

/** Full AppModule against hrms_test, without an HTTP server. */
export async function createIntegrationContext(): Promise<IntegrationContext> {
  const chat = new FakeRocketChat();
  const gateway = new RecordingGateway();
  const moduleRef = await compileModule(chat, gateway);
  moduleRef.useLogger(['error']);
  await moduleRef.init();
  const mails = captureMails(moduleRef);
  return {
    moduleRef,
    dataSource: moduleRef.get(DataSource),
    chat,
    gateway,
    mails,
    close: () => moduleRef.close(),
  };
}

export interface E2eContext extends TestContext {
  app: INestApplication;
}

/** Full HTTP app with the same pipeline as production (see app.setup.ts). */
export async function createE2eContext(): Promise<E2eContext> {
  const chat = new FakeRocketChat();
  const moduleRef = await compileModule(chat);
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  await app.init();
  const mails = captureMails(moduleRef);
  return {
    app,
    moduleRef,
    dataSource: moduleRef.get(DataSource),
    chat,
    mails,
    close: () => app.close(),
  };
}

/** Lets fire-and-forget event listeners finish their database writes. */
export async function settle(ms = 150): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
