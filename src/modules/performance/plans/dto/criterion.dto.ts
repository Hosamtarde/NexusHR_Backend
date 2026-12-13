import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsNotEmpty,
  MaxLength,
  IsNumber,
  Min,
  Max,
  IsOptional,
} from 'class-validator';
import { DEFAULT_MAX_SCORE, TOTAL_WEIGHT } from '../../performance.constants';

export class CriterionDto {
  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'An active criteria category.',
  })
  @IsInt()
  category_id!: number;

  @ApiProperty({
    example: 'Accuracy and completeness of delivered tasks',
    minLength: 1,
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  criteria_text!: string;

  @ApiProperty({
    example: 40,
    minimum: 0.01,
    maximum: TOTAL_WEIGHT,
    description:
      'Percent, at most 2 decimal places. All weights must total 100 before the plan can be activated.',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(TOTAL_WEIGHT)
  weight!: number;

  @ApiPropertyOptional({
    type: 'integer',
    example: 5,
    default: DEFAULT_MAX_SCORE,
    minimum: 1,
    maximum: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  max_score?: number;

  @ApiPropertyOptional({
    type: 'integer',
    example: 1,
    minimum: 0,
    description: 'Defaults to the position in the list, starting from 0',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  display_order?: number;
}
