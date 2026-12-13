import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { PaymentType } from '../../../common/enums/enums';
import { LeaveTypeResponseDto } from '../../leave-types/dto/leave-type-response.dto';
import { UserResponseDto } from '../../users/dto/user-response.dto';

/** The computed view of a balance, with numbers and `available_days`. */
export class LeaveBalanceResponseDto {
  @ApiProperty({ type: 'integer' })
  balance_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({ type: 'integer' })
  leave_type_id!: number;

  @ApiPropertyOptional()
  type_name?: string;

  @ApiPropertyOptional({ enum: PaymentType })
  payment_type?: PaymentType;

  @ApiProperty({ type: 'integer' })
  year!: number;

  @ApiProperty()
  total_days!: number;

  @ApiProperty()
  carried_over!: number;

  @ApiProperty()
  used_days!: number;

  @ApiProperty({ description: 'total_days + carried_over - used_days' })
  available_days!: number;

  @ApiProperty({
    description: 'true after a manual edit: recalculation leaves the row alone',
  })
  is_manual!: boolean;
}

export class MyLeaveBalanceResponseDto extends OmitType(
  LeaveBalanceResponseDto,
  ['user'] as const,
) {}

/** The stored row, as `GET /leave-balances/:id` returns it. */
export class LeaveBalanceRecordResponseDto {
  @ApiProperty({ type: 'integer' })
  balance_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({ type: 'integer' })
  leave_type_id!: number;

  @ApiProperty({ type: LeaveTypeResponseDto })
  leaveType!: LeaveTypeResponseDto;

  @ApiProperty({ type: 'integer' })
  year!: number;

  @ApiProperty({ description: 'Decimal as a string, 1 decimal place' })
  total_days!: string;

  @ApiProperty({ description: 'Decimal as a string, 1 decimal place' })
  carried_over!: string;

  @ApiProperty({ description: 'Decimal as a string, 1 decimal place' })
  used_days!: string;

  @ApiProperty()
  is_manual!: boolean;
}

export class CalculateBalancesResponseDto {
  @ApiProperty({ type: 'integer' })
  year!: number;

  @ApiProperty({ type: 'integer', description: 'New balances' })
  created!: number;

  @ApiProperty({ type: 'integer', description: 'Recalculated balances' })
  updated!: number;

  @ApiProperty({
    type: 'integer',
    description: 'Manually edited balances that were left alone',
  })
  skippedManual!: number;

  @ApiProperty({
    type: 'integer',
    description: 'Employees hired after this year',
  })
  skippedNotHired!: number;
}
