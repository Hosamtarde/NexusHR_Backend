import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, MaxLength, IsOptional } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'Work quality',
    minLength: 1,
    maxLength: 100,
    description: 'Must be unique',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category_name!: string;

  @ApiPropertyOptional({
    example: 'Accuracy and completeness of delivered tasks',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
