import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, Min } from 'class-validator';

export class UpdatePayrollDto {
  @ApiPropertyOptional({
    example: 500,
    minimum: 0,
    description: 'At most 2 decimal places',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  bonuses?: number;

  @ApiPropertyOptional({
    example: 200,
    minimum: 0,
    description: 'At most 2 decimal places',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  deductions?: number;
}
