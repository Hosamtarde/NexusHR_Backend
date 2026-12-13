import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ahmad', minLength: 2, maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  first_name?: string;

  @ApiPropertyOptional({ example: 'Khalil', minLength: 2, maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  last_name?: string;

  @ApiPropertyOptional({
    example: '0599123456',
    pattern: '^[0-9+\\-\\s]{7,20}$',
    description: '7 to 20 digits, spaces, plus or minus signs',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s]{7,20}$/, {
    message: 'phone_number must be a valid phone number',
  })
  phone_number?: string;

  @ApiPropertyOptional({
    example: 'profile_42.png',
    minLength: 1,
    maxLength: 255,
    description: 'Stored as given. This endpoint does not upload files.',
  })
  @IsOptional()
  @IsString()
  @Length(1, 255)
  profile_image?: string;
}
