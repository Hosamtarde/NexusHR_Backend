import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
  Query,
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
  INVALID_BODY,
  INVALID_ID,
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import { LeaveTypeResponseDto } from './dto/leave-type-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { LeaveTypesService } from './leave-types.service';
import { CreateLeaveTypeDto } from './dto/create-leave-type.dto';
import { UpdateLeaveTypeDto } from './dto/update-leave-type.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('leave-types')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('leave-types')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class LeaveTypesController {
  constructor(private readonly leaveTypesService: LeaveTypesService) {}

  @ApiOperation({ summary: 'List leave types', description: ACCESS.STAFF })
  @ApiSuccessResponse({
    type: LeaveTypeResponseDto,
    as: 'page',
    description: 'A page of leave types',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  @Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
  findAll(@Query() pagination: PaginationDto) {
    return this.leaveTypesService.findAll(pagination);
  }
  @ApiOperation({ summary: 'Get a leave type', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Leave type id' })
  @ApiSuccessResponse({
    type: LeaveTypeResponseDto,
    description: 'The leave type',
  })
  @ApiErrorResponses({ 400: INVALID_ID, 404: 'The leave type does not exist' })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.leaveTypesService.findOne(id);
  }

  @ApiOperation({ summary: 'Create a leave type', description: ACCESS.HR })
  @ApiSuccessResponse({
    status: 201,
    type: LeaveTypeResponseDto,
    description: 'The new leave type',
  })
  @ApiErrorResponses({
    400: INVALID_BODY,
    409: 'A leave type with this name already exists',
  })
  @Post()
  create(@Body() dto: CreateLeaveTypeDto) {
    return this.leaveTypesService.create(dto);
  }

  @ApiOperation({
    summary: 'Update a leave type',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Leave type id' })
  @ApiSuccessResponse({
    type: LeaveTypeResponseDto,
    description: 'The updated leave type',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    404: 'The leave type does not exist',
    409: 'A leave type with this name already exists',
  })
  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLeaveTypeDto,
  ) {
    return this.leaveTypesService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Delete a leave type',
    description: `${ACCESS.HR}\n\nOnly works for a leave type that no balance or request uses.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Leave type id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    404: 'The leave type does not exist',
    500: 'The leave type is still used by a balance or a request',
  })
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.leaveTypesService.remove(id);
  }
}
