import { ApiProperty } from '@nestjs/swagger';

/**
 * Swagger models of the response shapes shared by every module. They only
 * describe what HttpExceptionFilter and the services already return.
 */
export class ErrorResponseDto {
  @ApiProperty({ type: 'integer', description: 'The HTTP status code' })
  statusCode!: number;

  @ApiProperty({
    description:
      'One message, or a list with one message per broken validation rule',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[];

  @ApiProperty({ description: 'The requested URL, query string included' })
  path!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  timestamp!: string;
}

export class MessageResponseDto {
  @ApiProperty({ description: 'Confirmation text' })
  message!: string;
}
