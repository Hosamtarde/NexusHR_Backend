import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsDateString,
  IsNumber,
  IsInt,
  Min,
  Length,
  ValidateIf,
} from 'class-validator';
import { RequestType } from '../../../common/enums/enums';

export class CreateRequestDto {
  @ApiProperty({
    enum: RequestType,
    description: 'Decides which of the other fields are required',
  })
  @IsEnum(RequestType)
  request_type!: RequestType;

  @ApiPropertyOptional({
    minLength: 3,
    maxLength: 150,
    description:
      '**Required when `request_type` is `custom`.** Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.CUSTOM)
  @IsString()
  @IsNotEmpty()
  @Length(3, 150)
  request_title?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description:
      '**Required when `request_type` is `leave`.** An existing leave type. Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.LEAVE)
  @IsInt()
  @Min(1)
  leave_type_id?: number;

  @ApiPropertyOptional({
    description:
      '**Required when `request_type` is `leave`.** ISO 8601 date, for example `YYYY-MM-DD`. Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.LEAVE)
  @IsDateString()
  start_date?: string;

  @ApiPropertyOptional({
    description:
      '**Required when `request_type` is `leave`.** ISO 8601 date, not before `start_date`. Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.LEAVE)
  @IsDateString()
  end_date?: string;

  @ApiPropertyOptional({
    minimum: 1,
    description:
      '**Required when `request_type` is `loan`.** Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.LOAN)
  @IsNumber()
  @Min(1)
  loan_amount?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description:
      '**Required when `request_type` is `loan`.** Number of monthly instalments. Not validated for other types.',
  })
  @ValidateIf((o: CreateRequestDto) => o.request_type === RequestType.LOAN)
  @IsInt()
  @Min(1)
  repayment_period?: number;

  @ApiProperty({ minLength: 1 })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({
    description: 'Stored as given. This endpoint does not upload files.',
  })
  @IsOptional()
  @IsString()
  attachment?: string;
}
