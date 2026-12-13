import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/dto/user-response.dto';

const DECIMAL = { description: 'Decimal as a string, 2 decimal places' };
const DECIMAL_OR_SENT_NUMBER = {
  oneOf: [{ type: 'string' }, { type: 'number' }],
  description: 'The number that was sent, or the stored decimal as a string',
};

class PayrollBaseDto {
  @ApiProperty({ type: 'integer' })
  payroll_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'First day of the month',
  })
  salary_month!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  generated_at!: Date;
}

export class PayrollResponseDto extends PayrollBaseDto {
  @ApiProperty(DECIMAL)
  basic_salary!: string;

  @ApiProperty(DECIMAL)
  bonuses!: string;

  @ApiProperty(DECIMAL)
  deductions!: string;

  @ApiProperty(DECIMAL)
  net_salary!: string;
}

export class PayrollWithUserResponseDto extends PayrollResponseDto {
  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}

export class GeneratedPayrollResponseDto extends PayrollBaseDto {
  @ApiProperty()
  basic_salary!: number;

  @ApiProperty(DECIMAL)
  bonuses!: string;

  @ApiProperty(DECIMAL)
  deductions!: string;

  @ApiProperty()
  net_salary!: number;
}

export class UpdatedPayrollResponseDto extends PayrollBaseDto {
  @ApiProperty(DECIMAL)
  basic_salary!: string;

  @ApiProperty(DECIMAL_OR_SENT_NUMBER)
  bonuses!: string | number;

  @ApiProperty(DECIMAL_OR_SENT_NUMBER)
  deductions!: string | number;

  @ApiProperty()
  net_salary!: number;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
