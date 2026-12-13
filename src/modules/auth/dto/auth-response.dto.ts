import { ApiProperty, OmitType, PickType } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class ChatSessionResponseDto {
  @ApiProperty({ description: 'Rocket.Chat user id' })
  user_id!: string;

  @ApiProperty({ description: 'Rocket.Chat auth token' })
  auth_token!: string;
}

export class TokensResponseDto {
  @ApiProperty({ description: 'JWT for the Authorization header' })
  access_token!: string;

  @ApiProperty({
    description: 'JWT for `POST /auth/refresh`. It can be used once.',
  })
  refresh_token!: string;

  @ApiProperty({
    type: ChatSessionResponseDto,
    nullable: true,
    description:
      'Rocket.Chat session, or null when the chat is disabled or unavailable',
  })
  chat!: ChatSessionResponseDto | null;
}

export class LoginUserResponseDto extends PickType(UserResponseDto, [
  'user_id',
  'first_name',
  'last_name',
  'email',
  'role',
] as const) {}

export class LoginResponseDto extends TokensResponseDto {
  @ApiProperty({ type: LoginUserResponseDto })
  user!: LoginUserResponseDto;
}

export class CurrentAccountResponseDto extends OmitType(UserResponseDto, [
  'created_at',
] as const) {}
