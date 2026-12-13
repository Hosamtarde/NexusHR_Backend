import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Post,
  Put,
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
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  DepartmentResponseDto,
  DepartmentWithManagerResponseDto,
} from './dto/department-response.dto';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('departments')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @ApiOperation({
    summary: 'List departments',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: DepartmentWithManagerResponseDto,
    as: 'page',
    description: 'A page of departments',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  findAll(@Query() paginationDto: PaginationDto) {
    return this.departmentsService.findAll(paginationDto);
  }

  @ApiOperation({
    summary: 'Get a department',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Department id' })
  @ApiSuccessResponse({
    type: DepartmentWithManagerResponseDto,
    description: 'The department',
  })
  @ApiErrorResponses({ 400: INVALID_ID, 404: 'The department does not exist' })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.departmentsService.findOne(id);
  }

  @ApiOperation({ summary: 'Create a department', description: ACCESS.HR })
  @ApiSuccessResponse({
    status: 201,
    type: DepartmentResponseDto,
    description: 'The new department',
  })
  @ApiErrorResponses({
    400: 'The body is invalid, or manager_id is not an existing user',
    403: ROLE_FORBIDDEN,
  })
  @Post()
  @Roles(Role.HR_ADMIN)
  create(@Body() dto: CreateDepartmentDto) {
    return this.departmentsService.create(dto);
  }

  @ApiOperation({
    summary: 'Update a department',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Department id' })
  @ApiSuccessResponse({
    type: DepartmentWithManagerResponseDto,
    description: 'The updated department',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, or manager_id is not an existing user',
    403: ROLE_FORBIDDEN,
    404: 'The department does not exist',
  })
  @Put(':id')
  @Roles(Role.HR_ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.update(id, dto);
  }

  @ApiOperation({ summary: 'Delete a department', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Department id' })
  @ApiSuccessResponse({ description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The department does not exist',
    409: 'The department still has employees or is used elsewhere, for example by an evaluation plan',
  })
  @Delete(':id')
  @Roles(Role.HR_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.departmentsService.remove(id);
  }
}
