import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, Min, IsOptional, IsString, MaxLength } from 'class-validator';

export class ScoreItemDto {
  @ApiProperty({
    type: 'integer',
    example: 7,
    description: 'A criterion belonging to this plan.',
  })
  @IsInt()
  criteria_id!: number;

  @ApiProperty({
    type: 'integer',
    example: 4,
    minimum: 1,
    description: 'Between 1 and the criterion max_score.',
  })
  @IsInt()
  @Min(1)
  score!: number;

  @ApiPropertyOptional({
    example: 'Delivered every task on time',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}
