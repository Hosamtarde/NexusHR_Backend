import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsOptional,
  IsInt,
  IsNumber,
  Min,
} from 'class-validator';

export class GeneratePayrollDto {
  @ApiProperty({
    description:
      'ISO 8601 date. Any day of the month works: the payslip is stored under the first day.',
  })
  @IsDateString()
  salary_month!: string;

  @ApiPropertyOptional({
    type: 'integer',
    description:
      'Generate for this employee only. Leave it out for every active employee.',
  })
  @IsOptional()
  @IsInt()
  user_id?: number;

  @ApiPropertyOptional({
    minimum: 0,
    default: 0,
    description: 'Added to each payslip that is generated',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  bonuses?: number;
}
