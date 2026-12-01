import { IsIn, IsOptional, IsString } from 'class-validator';
import { RequestStatus } from '../../../common/enums/enums';

/** A review is a decision: only approved or rejected. */
export const REVIEW_DECISIONS = [
  RequestStatus.APPROVED,
  RequestStatus.REJECTED,
] as const;

export class ReviewRequestDto {
  @IsIn(REVIEW_DECISIONS)
  status!: RequestStatus;

  @IsOptional()
  @IsString()
  review_notes?: string;
}
