import { ApiProperty } from '@nestjs/swagger';
import { ApplyDto } from './apply.dto';

/**
 * Swagger model of the multipart form: ApplyDto plus the file, which
 * FileInterceptor takes out of the body before ApplyDto is validated.
 */
export class ApplyFormDto extends ApplyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'The CV: one PDF file of at most 5 MB',
  })
  cv_file!: unknown;
}
