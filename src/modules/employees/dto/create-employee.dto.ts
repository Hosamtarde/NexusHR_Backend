import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsInt,
  IsOptional,
  IsEnum,
  IsDateString,
  IsNumber,
  Min,
  MinLength,
  MaxLength,
} from 'class-validator';
import { EmploymentType } from '../../../common/enums/enums';

export class CreateEmployeeDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  first_name!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  last_name!: string;

  @ApiProperty({
    format: 'email',
    description: 'Must not belong to another user. Used to sign in.',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone_number?: string;

  @ApiPropertyOptional({
    type: 'integer',
    description: 'An existing department',
  })
  @IsOptional()
  @IsInt()
  department_id?: number;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  position!: string;

  @ApiProperty({ description: 'ISO 8601 date, for example `YYYY-MM-DD`' })
  @IsDateString()
  hire_date!: string;

  @ApiProperty({
    type: Number,
    minimum: 0,
    description: 'Monthly basic salary',
  })
  @IsNumber()
  @Min(0)
  basic_salary!: number;

  @ApiProperty({ enum: EmploymentType })
  @IsEnum(EmploymentType)
  employment_type!: EmploymentType;
}
