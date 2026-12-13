import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsOptional,
  IsString,
} from 'class-validator';
import { ScoreItemDto } from './score-item.dto';

export class SubmitReviewDto {
  @ApiPropertyOptional({
    example: 'Excellent performance this quarter, with a note on punctuality.',
  })
  @IsOptional()
  @IsString()
  reviewer_comment?: string;

  @ApiProperty({
    type: [ScoreItemDto],
    minItems: 1,
    description: 'Exactly one score for every criterion of the plan',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ScoreItemDto)
  scores!: ScoreItemDto[];
}
