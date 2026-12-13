import {
  Body,
  Controller,
  Delete,
  Get,
  Query,
  Param,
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
  CreatedEmployeeResponseDto,
  EmployeeCardResponseDto,
  EmployeeResponseDto,
} from './dto/employee-response.dto';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('employees')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @ApiOperation({
    summary: 'List employees',
    description: `${ACCESS.HR}\n\nDeactivated employees are included, with \`user.status\` false.`,
  })
  @ApiSuccessResponse({
    type: EmployeeResponseDto,
    as: 'page',
    description: 'A page of employee profiles',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION, 403: ROLE_FORBIDDEN })
  @Get()
  findAll(@Query() paginationDto: PaginationDto) {
    return this.employeesService.findAll(paginationDto);
  }

  @ApiOperation({
    summary: 'Get the card of an employee',
    description: `${ACCESS.STAFF}\n\nA short profile without the salary, with the attendance status of today.`,
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: EmployeeCardResponseDto,
    description: 'The card',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The user does not exist or is inactive',
  })
  @Get(':id/card')
  @Roles(Role.HR_ADMIN, Role.MANAGER, Role.EMPLOYEE)
  findCard(@Param('id', ParseIntPipe) id: number) {
    return this.employeesService.findCard(id);
  }

  @ApiOperation({ summary: 'Get an employee', description: ACCESS.HR })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: EmployeeResponseDto,
    description: 'The employee profile',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The employee does not exist',
  })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.employeesService.findOne(id);
  }

  @ApiOperation({
    summary: 'Create an employee',
    description: `${ACCESS.HR}\n\nCreates the user account, with the role \`employee\`, and its profile.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: CreatedEmployeeResponseDto,
    description: 'The new profile',
  })
  @ApiErrorResponses({
    400: 'The body is invalid, or the department does not exist',
    403: ROLE_FORBIDDEN,
    409: 'Another user already has this email',
  })
  @Post()
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeesService.create(dto);
  }

  @ApiOperation({
    summary: 'Update an employee',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed. \`email\` and \`password\` are validated but not changed by this endpoint.`,
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: EmployeeResponseDto,
    description: 'The updated profile',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, or the department does not exist',
    403: ROLE_FORBIDDEN,
    404: 'The employee does not exist',
  })
  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employeesService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Deactivate an employee',
    description: `${ACCESS.HR}\n\nA soft delete: the account is deactivated and its data is kept.`,
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({ description: 'Deactivated' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The employee does not exist',
  })
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.employeesService.remove(id);
  }
}
