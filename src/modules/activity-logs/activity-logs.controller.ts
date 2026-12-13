import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import { ActivityLogResponseDto } from './dto/activity-log-response.dto';
import { ActivityLogsService } from './activity-logs.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('activity-logs')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('activity-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class ActivityLogsController {
  constructor(private readonly activityLogsService: ActivityLogsService) {}

  @ApiOperation({
    summary: 'List activity logs',
    description: `${ACCESS.HR}\n\nSuccessful write requests, newest first. Requests under \`/auth\` are not logged.`,
  })
  @ApiSuccessResponse({
    type: ActivityLogResponseDto,
    as: 'page',
    description: 'A page of log entries',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION, 403: ROLE_FORBIDDEN })
  @Get()
  findAll(@Query() paginationDto: PaginationDto) {
    return this.activityLogsService.findAll(paginationDto);
  }
}
