import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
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
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  ManagerChangeResponseDto,
  OrgCircleResponseDto,
  OrgListItemResponseDto,
  OrgNodeResponseDto,
} from './dto/org-chart-response.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/enums';
import { OrgChartService } from './org-chart.service';
import { ChangeManagerDto } from './dto/change-manager.dto';
import { OrgListQueryDto } from './dto/org-list-query.dto';

interface JwtUser {
  user_id: number;
  email: string;
  role: Role;
}

@ApiTags('org-chart')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('org-chart')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN, Role.MANAGER, Role.EMPLOYEE)
export class OrgChartController {
  constructor(private readonly orgChartService: OrgChartService) {}

  @ApiOperation({
    summary: 'Get the top of the chart',
    description: `${ACCESS.STAFF}\n\nThe root and two levels below it. Deactivated people are left out. Use \`GET /org-chart/{userId}\` to go deeper.`,
  })
  @ApiSuccessResponse({
    type: OrgNodeResponseDto,
    description: 'The root with its tree',
  })
  @ApiErrorResponses({ 404: 'The chart has no root' })
  @Get()
  getChart() {
    return this.orgChartService.getChart();
  }

  @ApiOperation({
    summary: 'Get my place in the chart',
    description: `${ACCESS.STAFF}\n\nThe signed-in user with their manager, peers, direct reports and the chain of managers above them.`,
  })
  @ApiSuccessResponse({
    type: OrgCircleResponseDto,
    description: 'The people around the user',
  })
  @ApiErrorResponses({ 404: 'You have no employee profile' })
  @Get('me')
  getMyCircle(@CurrentUser() user: JwtUser) {
    return this.orgChartService.getCircle(user.user_id);
  }

  @ApiOperation({
    summary: 'Search the chart as a list',
    description: ACCESS.STAFF,
  })
  @ApiSuccessResponse({
    type: OrgListItemResponseDto,
    as: 'page',
    description: 'A page of active people',
  })
  @ApiErrorResponses({ 400: 'An invalid or unknown query parameter' })
  @Get('list')
  getList(@Query() query: OrgListQueryDto) {
    return this.orgChartService.getList(query);
  }

  @ApiOperation({
    summary: 'Get a branch of the chart',
    description: `${ACCESS.STAFF}\n\nThe user and two levels below them.`,
  })
  @ApiParam({
    name: 'userId',
    type: 'integer',
    description: 'User id of the top of the branch',
  })
  @ApiSuccessResponse({
    type: OrgNodeResponseDto,
    description: 'The user with their tree',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    404: 'The user has no employee profile or is inactive',
  })
  @Get(':userId')
  getBranch(@Param('userId', ParseIntPipe) userId: number) {
    return this.orgChartService.getChart(userId);
  }

  @ApiOperation({
    summary: 'Change the manager of an employee',
    description: ACCESS.HR,
  })
  @ApiParam({
    name: 'userId',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: ManagerChangeResponseDto,
    description: 'The previous and the new manager',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, the new manager has no employee profile, the change would create a cycle, or there would be a second root',
    404: 'The employee has no profile',
  })
  @Put(':userId/manager')
  @Roles(Role.HR_ADMIN)
  changeManager(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: ChangeManagerDto,
  ) {
    return this.orgChartService.changeManager(userId, dto.managerId);
  }
}
