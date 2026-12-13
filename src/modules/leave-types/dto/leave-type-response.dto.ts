import { ApiProperty } from '@nestjs/swagger';
import { PaymentType } from '../../../common/enums/enums';

export class LeaveTypeResponseDto {
  @ApiProperty({ type: 'integer' })
  leave_type_id!: number;

  @ApiProperty()
  type_name!: string;

  @ApiProperty({ enum: PaymentType })
  payment_type!: PaymentType;

  @ApiProperty({ type: 'integer' })
  default_days!: number;

  @ApiProperty()
  uses_service_tiers!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}
