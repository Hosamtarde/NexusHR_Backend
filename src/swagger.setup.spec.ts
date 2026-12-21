import { NestFactory } from '@nestjs/core';
import { OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ACCESS } from './common/decorators/api-docs.decorator';
import { Role } from './common/enums/enums';
import { createSwaggerDocument } from './swagger.setup';
import { Access, ROUTE_POLICY } from '../test/support/route-policy';

type Operation = NonNullable<OpenAPIObject['paths'][string]['get']>;

/** "GET /employees/:id" and "GET /employees/{id}" are the same route. */
const keyOf = (method: string, path: string) =>
  `${method.toUpperCase()} ${path.replace(/:(\w+)/g, '{$1}')}`;

function accessLine(access: Access): string {
  if (access === 'public') return ACCESS.PUBLIC;
  if (access === 'authenticated') return ACCESS.AUTHENTICATED;
  if (access.includes(Role.EMPLOYEE)) return ACCESS.STAFF;
  return access.includes(Role.MANAGER) ? ACCESS.MANAGER_HR : ACCESS.HR;
}

describe('Swagger document', () => {
  let document: OpenAPIObject;
  let operations: Map<string, Operation>;

  beforeAll(async () => {
    // preview: reads the controllers without creating providers, so no database
    const app = await NestFactory.create(AppModule, {
      preview: true,
      logger: false,
    });
    document = createSwaggerDocument(app);
    operations = new Map(
      Object.entries(document.paths).flatMap(([path, item]) =>
        Object.entries(item).map(
          ([method, operation]) =>
            [keyOf(method, path), operation as Operation] as const,
        ),
      ),
    );
  });

  it('has every route and nothing else', () => {
    expect([...operations.keys()].sort()).toEqual(
      ROUTE_POLICY.map((rule) => keyOf(rule.method, rule.path)).sort(),
    );
  });

  it.each(ROUTE_POLICY.map((rule) => [keyOf(rule.method, rule.path), rule]))(
    'documents %s',
    (key, rule) => {
      const { access } = rule;
      const operation = operations.get(key)!;
      const tags = document.tags?.map((tag) => tag.name);

      expect(operation.summary).toBeTruthy();
      expect(tags).toEqual(expect.arrayContaining(operation.tags ?? ['none']));
      expect(operation.description?.split('\n')[0]).toBe(accessLine(access));
      expect(operation.security).toEqual(
        access === 'public' ? undefined : [{ bearer: [] }],
      );

      const statuses = Object.keys(operation.responses);
      // A shared-secret route skips the per-IP limit: it never answers 429.
      const expected = rule.sharedSecret ? [] : ['429'];
      if (access !== 'public') expected.push('401');
      if (Array.isArray(access)) expected.push('403');
      expect(statuses).toEqual(expect.arrayContaining(expected));

      for (const [status, response] of Object.entries(operation.responses)) {
        expect([status, response]).toEqual([
          status,
          expect.objectContaining({
            description: expect.stringMatching(/./) as string,
            content: expect.any(Object) as object,
          }),
        ]);
      }
    },
  );

  it('has no model without properties', () => {
    const empty = Object.entries(document.components?.schemas ?? {})
      .filter(
        ([, schema]) =>
          !('properties' in schema) ||
          !Object.keys(schema.properties ?? {}).length,
      )
      .map(([name]) => name);

    expect(empty).toEqual([]);
  });

  it('shows the fields of POST /requests', () => {
    expect(document.components?.schemas?.CreateRequestDto).toMatchObject({
      required: ['request_type', 'reason'],
      properties: {
        request_type: { enum: ['leave', 'loan', 'permission', 'custom'] },
        request_title: { type: 'string', minLength: 3, maxLength: 150 },
        leave_type_id: { type: 'integer', minimum: 1 },
        start_date: { type: 'string' },
        end_date: { type: 'string' },
        loan_amount: { type: 'number', minimum: 1 },
        repayment_period: { type: 'integer', minimum: 1 },
        reason: { type: 'string', minLength: 1 },
        attachment: { type: 'string' },
      },
    });
  });
});
