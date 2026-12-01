import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, MaxLength, IsOptional } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Work quality' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category_name!: string;

  @ApiPropertyOptional({
    example: 'Accuracy and completeness of delivered tasks',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
