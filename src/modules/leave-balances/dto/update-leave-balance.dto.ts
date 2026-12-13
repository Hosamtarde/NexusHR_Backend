import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';

export class UpdateLeaveBalanceDto {
  @ApiPropertyOptional({
    example: 21,
    minimum: 0,
    maximum: 365,
    description: 'Yearly entitlement. At most 1 decimal place.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(365)
  total_days?: number;

  @ApiPropertyOptional({
    example: 3,
    minimum: 0,
    maximum: 365,
    description:
      'Days brought from the previous year. At most 1 decimal place.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(365)
  carried_over?: number;

  @ApiPropertyOptional({
    example: 5,
    minimum: 0,
    maximum: 365,
    description: 'At most 1 decimal place',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(365)
  used_days?: number;
}
