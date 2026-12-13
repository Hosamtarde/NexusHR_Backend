import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Validate,
} from 'class-validator';
import { ReportFormat } from '../../../common/enums/enums';
import { IsNotBeforeConstraint } from '../../../common/validators/date-range.validator';

export class ReportQueryDto {
  @ApiProperty({
    description: 'Start of the range. ISO 8601 date, for example `YYYY-MM-DD`.',
  })
  @IsDateString()
  from!: string;

  @ApiProperty({
    description:
      'End of the range, not before `from`. ISO 8601 date, for example `YYYY-MM-DD`.',
  })
  @IsDateString()
  @Validate(IsNotBeforeConstraint, ['from'])
  to!: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description:
      'Only this department. A manager can only use a department their team belongs to.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @ApiPropertyOptional({
    enum: ReportFormat,
    default: ReportFormat.JSON,
    description: 'Response format. `excel` and `pdf` download a file.',
  })
  @IsOptional()
  @IsEnum(ReportFormat)
  format?: ReportFormat;
}
