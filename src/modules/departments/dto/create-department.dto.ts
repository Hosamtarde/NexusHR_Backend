import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateDepartmentDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @IsNotEmpty({ message: 'Department name is required' })
  @MaxLength(100)
  department_name!: string;

  @ApiPropertyOptional({
    type: 'integer',
    description: 'User id of an existing user',
  })
  @IsOptional()
  @IsInt({ message: 'manager_id must be a valid user id' })
  manager_id?: number;
}
