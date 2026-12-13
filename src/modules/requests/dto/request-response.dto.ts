import { ApiProperty } from '@nestjs/swagger';
import { RequestStatus, RequestType } from '../../../common/enums/enums';
import { UserResponseDto } from '../../users/dto/user-response.dto';

class RequestBaseDto {
  @ApiProperty({ type: 'integer' })
  request_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ enum: RequestType })
  request_type!: RequestType;

  @ApiProperty({ type: String, nullable: true })
  request_title!: string | null;

  @ApiProperty({ type: 'integer', nullable: true })
  leave_type_id!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Date as `YYYY-MM-DD`',
  })
  start_date!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Date as `YYYY-MM-DD`',
  })
  end_date!: string | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Number of monthly instalments',
  })
  repayment_period!: number | null;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ type: String, nullable: true })
  attachment!: string | null;

  @ApiProperty({ enum: RequestStatus })
  request_status!: RequestStatus;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'User id of the reviewer',
  })
  reviewed_by!: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

export class CreatedRequestResponseDto extends RequestBaseDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The number that was sent',
  })
  loan_amount!: number | null;
}

export class ReviewedRequestResponseDto extends RequestBaseDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Decimal as a string, 2 decimal places',
  })
  loan_amount!: string | null;
}

export class RequestResponseDto extends ReviewedRequestResponseDto {
  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({ type: UserResponseDto, nullable: true })
  reviewer!: UserResponseDto | null;
}
