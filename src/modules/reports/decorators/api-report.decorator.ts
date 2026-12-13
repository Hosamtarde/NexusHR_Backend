import { applyDecorators, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import {
  ApiErrorResponses,
  envelopeSchema,
} from '../../../common/decorators/api-docs.decorator';
import { ReportResponseDto } from '../dto/report-response.dto';
import { MAX_REPORT_ROWS } from '../report.constants';

const FILE = { schema: { type: 'string', format: 'binary' } };

/** Swagger responses of a report: JSON with these rows, or a file. */
export function ApiReportResponses(
  row: Type<unknown>,
  errors: { badRequest: string; forbidden: string },
) {
  return applyDecorators(
    ApiExtraModels(ReportResponseDto, row),
    ApiResponse({
      status: 200,
      description:
        'The report as JSON, or a file download when `format` is `excel` or `pdf`',
      content: {
        'application/json': {
          schema: envelopeSchema({
            allOf: [
              { $ref: getSchemaPath(ReportResponseDto) },
              {
                type: 'object',
                required: ['rows'],
                properties: {
                  rows: {
                    type: 'array',
                    items: { $ref: getSchemaPath(row) },
                  },
                },
              },
            ],
          }),
        },
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
          FILE,
        'application/pdf': FILE,
      },
    }),
    ApiErrorResponses({
      400: errors.badRequest,
      403: errors.forbidden,
      413: `The report has more than ${MAX_REPORT_ROWS} rows`,
    }),
  );
}
