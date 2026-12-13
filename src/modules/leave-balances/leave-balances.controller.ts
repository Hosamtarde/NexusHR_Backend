import {
  Body,
  Controller,
  Post,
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
  ApiQuery,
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
  CalculateBalancesResponseDto,
  LeaveBalanceRecordResponseDto,
  LeaveBalanceResponseDto,
  MyLeaveBalanceResponseDto,
} from './dto/leave-balance-response.dto';
import { LeaveBalancesService } from './leave-balances.service';
import { UpdateLeaveBalanceDto } from './dto/update-leave-balance.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/enums';
import { QueryLeaveBalancesDto } from './dto/query-leave-balances.dto';
import {
  MAX_YEAR,
  MIN_YEAR,
  ParseYearPipe,
} from '../../common/pipes/parse-year.pipe';

@ApiTags('leave-balances')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('leave-balances')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class LeaveBalancesController {
  constructor(private readonly leaveBalancesService: LeaveBalancesService) {}

  @ApiOperation({
    summary: 'Get my leave balances',
    description: `${ACCESS.STAFF}\n\nOne balance per leave type. Empty when the year has not been calculated.`,
  })
  @ApiQuery({
    name: 'year',
    required: false,
    schema: {
      type: 'integer',
      minimum: MIN_YEAR,
      maximum: MAX_YEAR,
      example: 2026,
    },
    description: 'Defaults to the current year',
  })
  @ApiSuccessResponse({
    type: MyLeaveBalanceResponseDto,
    as: 'array',
    description: 'The balances of the year',
  })
  @ApiErrorResponses({
    400: 'The year is not a whole number between 2000 and 2100',
  })
  @Get('me')
  @Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
  findMine(
    @CurrentUser('user_id') userId: number,
    @Query('year', ParseYearPipe) year?: number,
  ) {
    const targetYear = year ?? new Date().getFullYear();
    return this.leaveBalancesService.findByUser(userId, targetYear);
  }

  @ApiOperation({ summary: 'List leave balances', description: ACCESS.HR })
  @ApiSuccessResponse({
    type: LeaveBalanceResponseDto,
    as: 'page',
    description: 'A page of balances, newest year first',
  })
  @ApiErrorResponses({ 400: 'An invalid or unknown query parameter' })
  @Get()
  findAll(@Query() query: QueryLeaveBalancesDto) {
    return this.leaveBalancesService.findAll(query, query.year);
  }

  @ApiOperation({
    summary: 'Get a leave balance',
    description: `${ACCESS.HR}\n\nReturns the stored row: the days are strings and there is no \`available_days\`, unlike the other endpoints.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Balance id' })
  @ApiSuccessResponse({
    type: LeaveBalanceRecordResponseDto,
    description: 'The stored balance',
  })
  @ApiErrorResponses({ 400: INVALID_ID, 404: 'The balance does not exist' })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.leaveBalancesService.findOne(id);
  }

  @ApiOperation({
    summary: 'Adjust a leave balance',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed. The balance is marked as manual, so a later calculation leaves it alone.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Balance id' })
  @ApiSuccessResponse({
    type: LeaveBalanceResponseDto,
    description: 'The adjusted balance',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    404: 'The balance does not exist',
  })
  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLeaveBalanceDto,
  ) {
    return this.leaveBalancesService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Calculate the balances of a year',
    description: `${ACCESS.HR}\n\nTakes no body. Creates or recalculates one balance per active employee and leave type. Used days are kept and manual balances are left alone.`,
  })
  @ApiQuery({
    name: 'year',
    required: false,
    schema: {
      type: 'integer',
      minimum: MIN_YEAR,
      maximum: MAX_YEAR,
      example: 2026,
    },
    description: 'Defaults to the current year',
  })
  @ApiSuccessResponse({
    status: 201,
    type: CalculateBalancesResponseDto,
    description: 'What was done',
  })
  @ApiErrorResponses({
    400: 'The year is not a whole number between 2000 and 2100',
  })
  @Post('calculate')
  calculate(@Query('year', ParseYearPipe) year?: number) {
    const targetYear = year ?? new Date().getFullYear();
    return this.leaveBalancesService.calculateForYear(targetYear);
  }
}
