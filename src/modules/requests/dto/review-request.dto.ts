import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { RequestStatus } from '../../../common/enums/enums';

/** A review is a decision: only approved or rejected. */
export const REVIEW_DECISIONS = [
  RequestStatus.APPROVED,
  RequestStatus.REJECTED,
] as const;

export class ReviewRequestDto {
  @ApiProperty({ enum: REVIEW_DECISIONS })
  @IsIn(REVIEW_DECISIONS)
  status!: RequestStatus;

  @ApiPropertyOptional({
    description: 'Accepted but not stored or returned at the moment',
  })
  @IsOptional()
  @IsString()
  review_notes?: string;
}
