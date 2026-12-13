import { ApiProperty } from '@nestjs/swagger';
import { ReviewStatus } from '../../../../common/enums/enums';
import { UserResponseDto } from '../../../users/dto/user-response.dto';
import {
  PlanCriterionResponseDto,
  PlanResponseDto,
} from '../../plans/dto/plan-response.dto';

export class ReviewScoreResponseDto {
  @ApiProperty({ type: 'integer' })
  review_id!: number;

  @ApiProperty({ type: 'integer' })
  criteria_id!: number;

  @ApiProperty({ type: PlanCriterionResponseDto })
  criterion!: PlanCriterionResponseDto;

  @ApiProperty({ type: 'integer' })
  score!: number;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

/** A review with its plan, as in an employee's history. */
export class ReviewResponseDto {
  @ApiProperty({ type: 'integer' })
  review_id!: number;

  @ApiProperty({ type: 'integer' })
  plan_id!: number;

  @ApiProperty({ type: PlanResponseDto })
  plan!: PlanResponseDto;

  @ApiProperty({ type: 'integer' })
  reviewed_user_id!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'User id of the reviewer, null until the review is submitted',
  })
  reviewed_by!: number | null;

  @ApiProperty({ enum: ReviewStatus })
  review_status!: ReviewStatus;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Sum of the scores. Decimal as a string, null until the review is submitted.',
  })
  total_score!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Weighted result out of 100. Decimal as a string, null until the review is submitted.',
  })
  final_percentage!: string | null;

  @ApiProperty({ type: String, nullable: true })
  reviewer_comment!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  submitted_at!: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

export class PendingReviewResponseDto extends ReviewResponseDto {
  @ApiProperty({ type: UserResponseDto })
  reviewedUser!: UserResponseDto;
}

export class MyReviewResponseDto extends ReviewResponseDto {
  @ApiProperty({ type: [ReviewScoreResponseDto] })
  scores!: ReviewScoreResponseDto[];
}

export class ReviewDetailResponseDto extends MyReviewResponseDto {
  @ApiProperty({ type: UserResponseDto })
  reviewedUser!: UserResponseDto;

  @ApiProperty({ type: UserResponseDto, nullable: true })
  reviewer!: UserResponseDto | null;
}
