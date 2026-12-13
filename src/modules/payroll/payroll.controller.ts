import {
  Body,
  Controller,
  Get,
  Param,
  Query,
  Put,
  Delete,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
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
  envelopeSchema,
} from '../../common/decorators/api-docs.decorator';
import {
  GeneratedPayrollResponseDto,
  PayrollResponseDto,
  PayrollWithUserResponseDto,
  UpdatedPayrollResponseDto,
} from './dto/payroll-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { PayrollService } from './payroll.service';
import { GeneratePayrollDto } from './dto/generate-payroll.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { UpdatePayrollDto } from './dto/update-payroll.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('payroll')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @ApiOperation({
    summary: 'Generate payslips for a month',
    description: `${ACCESS.HR}\n\nWith \`user_id\`: one payslip, returned as an object. Without it: one for every active employee, returned as a list; employees whose payslip fails, for example because it already exists, are skipped. Deductions cover the next loan instalment, unpaid and half-paid leave, and absences.`,
  })
  @ApiExtraModels(GeneratedPayrollResponseDto)
  @ApiResponse({
    status: 201,
    description: 'The payslip, or the list of payslips',
    schema: envelopeSchema({
      oneOf: [
        { $ref: getSchemaPath(GeneratedPayrollResponseDto) },
        {
          type: 'array',
          items: { $ref: getSchemaPath(GeneratedPayrollResponseDto) },
        },
      ],
    }),
  })
  @ApiErrorResponses({
    400: INVALID_BODY,
    404: 'The employee in user_id does not exist',
    409: 'The employee in user_id already has a payslip for this month',
  })
  @Post('generate')
  generate(@Body() dto: GeneratePayrollDto) {
    return this.payrollService.generate(dto);
  }

  @ApiOperation({ summary: 'List payslips', description: ACCESS.HR })
  @ApiSuccessResponse({
    type: PayrollWithUserResponseDto,
    as: 'page',
    description: 'A page of payslips, newest first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  findAll(@Query() paginationDto: PaginationDto) {
    return this.payrollService.findAll(paginationDto);
  }

  @ApiOperation({
    summary: 'List the payslips of an employee',
    description: ACCESS.HR,
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: PayrollResponseDto,
    as: 'page',
    description: 'A page of payslips, newest month first',
  })
  @ApiErrorResponses({
    400: 'The id or the pagination is invalid',
    404: 'The employee has no payslips',
  })
  @Get('employee/:id')
  findByEmployee(
    @Param('id', ParseIntPipe) id: number,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.payrollService.findByEmployee(id, paginationDto);
  }

  @ApiOperation({ summary: 'List my payslips', description: ACCESS.STAFF })
  @ApiSuccessResponse({
    type: PayrollResponseDto,
    as: 'page',
    description: 'A page of payslips, newest month first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION, 404: 'You have no payslips' })
  @Get('me')
  @Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
  findMine(
    @CurrentUser('user_id') userId: number,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.payrollService.findByEmployee(userId, paginationDto);
  }

  @ApiOperation({ summary: 'Get a payslip', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Payslip id' })
  @ApiSuccessResponse({
    type: PayrollWithUserResponseDto,
    description: 'The payslip',
  })
  @ApiErrorResponses({ 400: INVALID_ID, 404: 'The payslip does not exist' })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.payrollService.findOne(id);
  }

  @ApiOperation({
    summary: 'Adjust a payslip',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed. The net salary is recalculated.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Payslip id' })
  @ApiSuccessResponse({
    type: UpdatedPayrollResponseDto,
    description: 'The adjusted payslip',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    404: 'The payslip does not exist',
  })
  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePayrollDto) {
    return this.payrollService.update(id, dto);
  }

  @ApiOperation({ summary: 'Delete a payslip', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Payslip id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    404: 'The payslip does not exist',
    409: 'The payslip paid a loan instalment',
  })
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.payrollService.remove(id);
  }
}
