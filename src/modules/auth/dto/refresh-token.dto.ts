import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'The latest refresh token. Each one works once.',
    minLength: 1,
  })
  @IsString()
  @IsNotEmpty({ message: 'Refresh token is required' })
  refresh_token!: string;
}
