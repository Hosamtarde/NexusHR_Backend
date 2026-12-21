import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

const DESCRIPTION = `Human Resource Management System - Backend API Documentation

**Authentication.** Get an access token from \`POST /auth/login\` and send it as \`Authorization: Bearer <access_token>\`. Endpoints with a lock need it. The first line of each description says which roles may call the endpoint.

**Success responses** are wrapped as \`{ success, data, timestamp }\`. File downloads are sent as they are. Endpoints that return nothing have no \`data\` key.

**Error responses** are always \`{ statusCode, message, path, timestamp }\`. An unexpected failure is a \`500\` in the same shape.

**Validation.** Body properties that are not documented are rejected with \`400\`. Most endpoints that take query parameters reject unknown ones as well.

**Rate limit.** 120 requests per minute per client, unless the endpoint says otherwise. Above it the answer is \`429\`.

**Decimals.** Money and other decimal columns are read from the database as strings, for example salaries. Some write endpoints return the same field as a number. Each schema shows which one applies.`;

const TAGS: [name: string, description: string][] = [
  ['app', 'Service root'],
  ['auth', 'Login, token refresh, logout and the current account'],
  ['users', 'Own profile, passwords and roles'],
  ['employees', 'Employee profiles'],
  ['departments', 'Departments and their managers'],
  ['org-chart', 'Reporting lines'],
  ['attendance', 'Check-in, check-out and attendance records'],
  ['requests', 'Leave, loan, permission and custom requests'],
  ['leave-types', 'Kinds of leave and their yearly days'],
  ['leave-balances', 'Yearly leave balances'],
  ['loan-repayments', 'Repayment schedules of approved loans'],
  ['payroll', 'Monthly payslips'],
  ['tasks', 'Tasks and their progress'],
  ['performance-categories', 'Categories of evaluation criteria'],
  ['performance-plans', 'Evaluation plans and their criteria'],
  ['performance-reviews', 'Reviews of employees under a plan'],
  ['recruitment', 'Job applications and interviews'],
  ['notifications', 'Notifications of the signed-in user'],
  ['reports', 'Reports as JSON, Excel or PDF'],
  ['activity-logs', 'Audit trail of write operations'],
  [
    'chatbot',
    'The NexusHR assistant, for the signed-in user or through Rocket.Chat',
  ],
];

/** The OpenAPI document, shared by main.ts and the test that checks it. */
export function createSwaggerDocument(app: INestApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('HRMS API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth();

  for (const [name, description] of TAGS) {
    builder.addTag(name, description);
  }

  return SwaggerModule.createDocument(app, builder.build());
}
