import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiResponse,
  ApiResponseSchemaHost,
  getSchemaPath,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../dto/api-response.dto';
import { Role } from '../enums/enums';

/*
 * Swagger helpers. They only write OpenAPI metadata: access is enforced by the
 * guards and @Roles, and the response wrapper by ResponseInterceptor.
 */

type Schema = ApiResponseSchemaHost['schema'];

const accessLine = (...roles: Role[]) =>
  `**Allowed roles:** ${roles.map((role) => `\`${role}\``).join(', ')}.`;

/** First line of an operation description: who may call the endpoint. */
export const ACCESS = {
  PUBLIC: '**Public:** no token needed.',
  AUTHENTICATED: '**Any signed-in user.**',
  HR: accessLine(Role.HR_ADMIN),
  MANAGER_HR: accessLine(Role.MANAGER, Role.HR_ADMIN),
  STAFF: accessLine(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN),
} as const;

export const UNAUTHORIZED =
  'The access token is missing, invalid or expired, or the account is inactive';
export const ROLE_FORBIDDEN = 'Your role is not allowed to use this endpoint';
export const INVALID_ID = 'The id in the path is not a whole number';
export const INVALID_PAGINATION =
  'Invalid `page` or `limit`, or an unknown query parameter';
export const INVALID_BODY =
  'The body breaks a validation rule or has an unknown property';
export const RATE_LIMITED = 'Rate limit exceeded';

/** The { success, data, timestamp } wrapper added by ResponseInterceptor. */
export function envelopeSchema(data?: Schema): Schema {
  return {
    type: 'object',
    required: data
      ? ['success', 'data', 'timestamp']
      : ['success', 'timestamp'],
    properties: {
      success: { type: 'boolean', enum: [true] },
      ...(data ? { data } : {}),
      timestamp: { type: 'string', format: 'date-time' },
    },
  };
}

/** The page built by buildPaginatedResult. */
function pageSchema(items: Schema): Schema {
  return {
    type: 'object',
    required: ['data', 'total', 'page', 'limit', 'totalPages'],
    properties: {
      data: { type: 'array', items },
      total: { type: 'integer', description: 'Rows on all pages together' },
      page: { type: 'integer' },
      limit: { type: 'integer' },
      totalPages: { type: 'integer' },
    },
  };
}

export interface SuccessResponseOptions {
  description: string;
  /** Defaults to 200. */
  status?: HttpStatus;
  /** The model inside `data`. Without it the response has no `data` key. */
  type?: Type<unknown>;
  /** `array`: data is a list. `page`: data is a paginated result. */
  as?: 'object' | 'array' | 'page';
}

/** A success response: the model, inside the wrapper every endpoint returns. */
export function ApiSuccessResponse(options: SuccessResponseOptions) {
  const { description, status = HttpStatus.OK, type, as = 'object' } = options;

  if (!type) {
    return ApiResponse({ status, description, schema: envelopeSchema() });
  }

  const model: Schema = { $ref: getSchemaPath(type) };
  const data: Record<typeof as, Schema> = {
    object: model,
    array: { type: 'array', items: model },
    page: pageSchema(model),
  };

  return applyDecorators(
    ApiExtraModels(type),
    ApiResponse({ status, description, schema: envelopeSchema(data[as]) }),
  );
}

/** Error responses by status code, all in the HttpExceptionFilter shape. */
export function ApiErrorResponses(errors: Record<number, string>) {
  return applyDecorators(
    ...Object.entries(errors).map(([status, description]) =>
      ApiResponse({
        status: Number(status),
        description,
        type: ErrorResponseDto,
      }),
    ),
  );
}
