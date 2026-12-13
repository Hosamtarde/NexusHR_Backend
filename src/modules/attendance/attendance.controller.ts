import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  ParseIntPipe,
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
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  AttendanceResponseDto,
  AttendanceWithUserResponseDto,
} from './dto/attendance-response.dto';
import { AttendanceService } from './attendance.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('attendance')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @ApiOperation({
    summary: 'Check in for today',
    description: `${ACCESS.AUTHENTICATED}\n\nTakes no body. The time and the status come from the server clock.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: AttendanceResponseDto,
    description: 'The record of today',
  })
  @ApiErrorResponses({ 400: 'You have already checked in today' })
  @Post('check-in')
  checkIn(@CurrentUser('user_id') userId: number) {
    return this.attendanceService.checkIn(userId);
  }

  @ApiOperation({
    summary: 'Check out for today',
    description: `${ACCESS.AUTHENTICATED}\n\nTakes no body. Sets the check-out time and the working hours.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: AttendanceResponseDto,
    description: 'The record of today',
  })
  @ApiErrorResponses({
    400: 'You have not checked in today, or you have already checked out',
  })
  @Post('check-out')
  checkOut(@CurrentUser('user_id') userId: number) {
    return this.attendanceService.checkOut(userId);
  }

  @ApiOperation({
    summary: 'List attendance records',
    description: `${ACCESS.MANAGER_HR}\n\nHR sees everyone. A manager sees themselves and everyone below them in the org chart.`,
  })
  @ApiSuccessResponse({
    type: AttendanceWithUserResponseDto,
    as: 'page',
    description: 'A page of records, newest day first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION, 403: ROLE_FORBIDDEN })
  @Get()
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  findAll(
    @CurrentUser('user_id') userId: number,
    @CurrentUser('role') role: Role,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.attendanceService.findAll(userId, role, paginationDto);
  }

  @ApiOperation({
    summary: 'List the attendance of an employee',
    description: `${ACCESS.STAFF}\n\nAn employee can only read their own records, a manager also those of everyone below them, HR everything.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'User id' })
  @ApiSuccessResponse({
    type: AttendanceWithUserResponseDto,
    as: 'page',
    description: 'A page of records, newest day first',
  })
  @ApiErrorResponses({
    400: 'The id or the pagination is invalid',
    403: 'Your role is not allowed, or this employee is outside your scope',
  })
  @Get('employee/:id')
  @Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
  findByEmployee(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('user_id') requesterId: number,
    @CurrentUser('role') role: Role,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.attendanceService.findByEmployee(
      id,
      requesterId,
      role,
      paginationDto,
    );
  }
}
