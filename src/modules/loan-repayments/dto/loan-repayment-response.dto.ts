import { ApiProperty } from '@nestjs/swagger';
import { RepaymentStatus } from '../../../common/enums/enums';

export class LoanInstallmentResponseDto {
  @ApiProperty({ type: 'integer', description: 'Starts from 1' })
  installment_no!: number;

  @ApiProperty({ type: String, format: 'date' })
  due_date!: string;

  @ApiProperty()
  amount!: number;

  @ApiProperty({ enum: RepaymentStatus })
  repayment_status!: RepaymentStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  paid_at!: Date | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'The payslip that paid this instalment',
  })
  payroll_id!: number | null;
}

export class LoanScheduleResponseDto {
  @ApiProperty({ type: 'integer', description: 'The loan request' })
  request_id!: number;

  @ApiProperty()
  loan_amount!: number;

  @ApiProperty({ type: 'integer' })
  installments_total!: number;

  @ApiProperty({ type: 'integer' })
  installments_paid!: number;

  @ApiProperty()
  paid_amount!: number;

  @ApiProperty()
  remaining_amount!: number;

  @ApiProperty({ description: 'true when every instalment is paid' })
  is_settled!: boolean;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Null when the loan is settled',
  })
  next_due_date!: string | null;

  @ApiProperty({ type: [LoanInstallmentResponseDto] })
  installments!: LoanInstallmentResponseDto[];
}
