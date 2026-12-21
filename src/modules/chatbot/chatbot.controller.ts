import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_BODY,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../../common/interfaces/authenticated-request.interface';
import { ChatbotService } from './chatbot.service';
import { ChatbotReplyDto } from './dto/chatbot-response.dto';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('chatbot')
@ApiBearerAuth()
@Controller('chatbot')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Ask the assistant',
    description: `${ACCESS.STAFF}\n\nAnswers questions about the signed-in user's own data. It reads the API with the same token, so it never sees more than the user does.`,
  })
  @ApiSuccessResponse({ type: ChatbotReplyDto, description: 'The answer' })
  @ApiErrorResponses({
    400: INVALID_BODY,
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    429: 'More than 10 messages per minute',
    503: 'The language model is unavailable, busy or not set up',
  })
  @Post('message')
  @HttpCode(200)
  sendMessage(
    @Body() dto: SendMessageDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: AuthenticatedRequest,
  ) {
    // JwtAuthGuard has already checked this header.
    const authorization = request.headers.authorization!;
    return this.chatbotService.reply(dto.message, user, authorization);
  }
}
