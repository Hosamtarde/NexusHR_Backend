import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_BODY,
  RATE_LIMITED,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  CurrentAccountResponseDto,
  LoginResponseDto,
  TokensResponseDto,
} from './dto/auth-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Sign in',
    description: `${ACCESS.PUBLIC}\n\nReturns an access token, a refresh token, the signed-in user and a chat session.`,
  })
  @ApiSuccessResponse({ type: LoginResponseDto, description: 'Signed in' })
  @ApiErrorResponses({
    400: INVALID_BODY,
    401: 'Wrong email or password, or the account is inactive',
    429: 'More than 5 attempts per minute',
  })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Get new tokens',
    description: `${ACCESS.PUBLIC}\n\nEach refresh token works once: the one that was sent is revoked and a new pair is returned. Sending a used or unknown token revokes every refresh token of the user.`,
  })
  @ApiSuccessResponse({
    type: TokensResponseDto,
    description: 'The new token pair',
  })
  @ApiErrorResponses({
    400: INVALID_BODY,
    401: 'The refresh token is invalid, expired or already used, or the account is inactive',
    429: 'More than 10 attempts per minute',
  })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refresh_token);
  }

  @ApiOperation({
    summary: 'Get the signed-in account',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiBearerAuth()
  @ApiSuccessResponse({
    type: CurrentAccountResponseDto,
    description: 'The account',
  })
  @ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser('user_id') userId: number) {
    return this.authService.me(userId);
  }

  @ApiOperation({
    summary: 'Sign out',
    description: `${ACCESS.AUTHENTICATED}\n\nRevokes every refresh token of the user. Access tokens already issued work until they expire.`,
  })
  @ApiBearerAuth()
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Signed out' })
  @ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  logout(@CurrentUser('user_id') userId: number) {
    return this.authService.logout(userId);
  }
}
