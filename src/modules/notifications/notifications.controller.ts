import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_ID,
  RATE_LIMITED,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  DeletedCountResponseDto,
  NotificationResponseDto,
  UnreadCountResponseDto,
  UpdatedCountResponseDto,
} from './dto/notification-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { NotificationsService } from './notifications.service';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('notifications')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @ApiOperation({
    summary: 'List my notifications',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: NotificationResponseDto,
    as: 'page',
    description: 'A page of notifications, newest first',
  })
  @ApiErrorResponses({ 400: 'An invalid or unknown query parameter' })
  @Get()
  findMine(
    @Query() query: QueryNotificationsDto,
    @CurrentUser() user: { user_id: number },
  ) {
    return this.notificationsService.findMine(user.user_id, query);
  }

  @ApiOperation({
    summary: 'Count my unread notifications',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: UnreadCountResponseDto,
    description: 'The count',
  })
  @Get('count')
  countUnread(@CurrentUser() user: { user_id: number }) {
    return this.notificationsService.countUnread(user.user_id);
  }

  @ApiOperation({
    summary: 'Mark all my notifications as read',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: UpdatedCountResponseDto,
    description: 'How many were changed',
  })
  @Patch('read-all')
  markAllAsRead(@CurrentUser() user: { user_id: number }) {
    return this.notificationsService.markAllAsRead(user.user_id);
  }

  @ApiOperation({
    summary: 'Mark a notification as read',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Notification id' })
  @ApiSuccessResponse({
    type: NotificationResponseDto,
    description: 'The notification',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'The notification belongs to another user',
    404: 'The notification does not exist',
  })
  @Patch(':id/read')
  markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { user_id: number },
  ) {
    return this.notificationsService.markAsRead(id, user.user_id);
  }

  @ApiOperation({
    summary: 'Delete my read notifications',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: DeletedCountResponseDto,
    description: 'How many were deleted',
  })
  @Delete('read')
  removeRead(@CurrentUser() user: { user_id: number }) {
    return this.notificationsService.removeRead(user.user_id);
  }

  @ApiOperation({
    summary: 'Delete a notification',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Notification id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'The notification belongs to another user',
    404: 'The notification does not exist',
  })
  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { user_id: number },
  ) {
    return this.notificationsService.remove(id, user.user_id);
  }
}
