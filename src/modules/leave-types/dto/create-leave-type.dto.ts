import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsBoolean,
  IsOptional,
  Length,
  Max,
  Min,
} from 'class-validator';
import { PaymentType } from '../../../common/enums/enums';

export class CreateLeaveTypeDto {
  @ApiProperty({
    example: 'Maternity leave',
    minLength: 2,
    maxLength: 100,
    description: 'Must be unique',
  })
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  type_name!: string;

  @ApiProperty({ enum: PaymentType, example: PaymentType.PAID })
  @IsEnum(PaymentType)
  payment_type!: PaymentType;

  @ApiProperty({
    type: 'integer',
    example: 70,
    minimum: 0,
    maximum: 365,
    description: 'Days per year',
  })
  @IsInt()
  @Min(0)
  @Max(365)
  default_days!: number;

  @ApiPropertyOptional({
    example: true,
    description:
      'Entitlement grows with years of service, and unused days carry over',
  })
  @IsOptional()
  @IsBoolean()
  uses_service_tiers?: boolean;
}
