import {
  Controller,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import { ApiReportResponses } from './decorators/api-report.decorator';
import {
  AttendanceReportRowDto,
  DashboardReportRowDto,
  LeaveBalancesReportRowDto,
  PayrollReportRowDto,
  PerformanceReportRowDto,
  RecruitmentReportRowDto,
  TasksReportRowDto,
} from './dto/report-response.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ReportFormat, Role } from '../../common/enums/enums';
import { ReportQueryDto } from './dto/report-query.dto';
import { ReportFormatInterceptor } from './report-format.interceptor';
import { ReportScopeGuard } from './report-scope.guard';
import { CurrentScope } from './decorators/report-scope.decorator';
import type { ReportScope } from './interfaces/report-scope.interface';
import { AttendanceReportService } from './services/attendance-report.service';
import { LeaveReportService } from './services/leave-report.service';
import { PayrollReportService } from './services/payroll-report.service';
import { PerformanceReportService } from './services/performance-report.service';
import { TasksReportService } from './services/tasks-report.service';
import { RecruitmentReportService } from './services/recruitment-report.service';
import { DashboardService } from './services/dashboard.service';

const INVALID_QUERY =
  'A query parameter is missing, invalid or unknown, or `to` is before `from`';
const OUT_OF_SCOPE =
  'Your role is not allowed, nobody reports to you, or your team does not belong to this department';

@ApiTags('reports')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard, ReportScopeGuard)
@Roles(Role.HR_ADMIN, Role.MANAGER)
@UseInterceptors(ReportFormatInterceptor)
export class ReportsController {
  constructor(
    private readonly attendanceReportService: AttendanceReportService,
    private readonly leaveReportService: LeaveReportService,
    private readonly payrollReportService: PayrollReportService,
    private readonly performanceReportService: PerformanceReportService,
    private readonly tasksReportService: TasksReportService,
    private readonly recruitmentReportService: RecruitmentReportService,
    private readonly dashboardService: DashboardService,
  ) {}

  @ApiOperation({
    summary: 'Dashboard of today',
    description: `${ACCESS.MANAGER_HR}\n\nOne row per department. A manager gets the people below them in the org chart.`,
  })
  @ApiQuery({
    name: 'departmentId',
    required: false,
    schema: { type: 'integer', minimum: 1 },
    description:
      'Only this department. A manager can only use a department their team belongs to.',
  })
  @ApiQuery({
    name: 'format',
    required: false,
    schema: {
      type: 'string',
      enum: Object.values(ReportFormat),
      default: ReportFormat.JSON,
    },
    description: 'Response format. Any other value returns JSON.',
  })
  @ApiReportResponses(DashboardReportRowDto, {
    badRequest: 'departmentId is not a positive whole number',
    forbidden: OUT_OF_SCOPE,
  })
  @Get('dashboard')
  dashboard(@CurrentScope() scope: ReportScope) {
    return this.dashboardService.build(scope);
  }

  @ApiOperation({
    summary: 'Attendance report',
    description: `${ACCESS.MANAGER_HR}\n\nOne row per active employee, with their days in the range. A manager gets the people below them in the org chart.`,
  })
  @ApiReportResponses(AttendanceReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: OUT_OF_SCOPE,
  })
  @Get('attendance')
  attendance(
    @Query() query: ReportQueryDto,
    @CurrentScope() scope: ReportScope,
  ) {
    return this.attendanceReportService.build(query, scope);
  }

  @ApiOperation({
    summary: 'Leave balances report',
    description: `${ACCESS.MANAGER_HR}\n\nOne row per active employee and leave type. Balances are yearly: only the year of \`from\` is used. A manager gets the people below them in the org chart.`,
  })
  @ApiReportResponses(LeaveBalancesReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: OUT_OF_SCOPE,
  })
  @Get('leave-balances')
  leaveBalances(
    @Query() query: ReportQueryDto,
    @CurrentScope() scope: ReportScope,
  ) {
    return this.leaveReportService.build(query, scope);
  }

  @Roles(Role.HR_ADMIN)
  @ApiOperation({
    summary: 'Payroll report',
    description: `${ACCESS.HR}\n\nOne row per payslip whose month starts in the range.`,
  })
  @ApiReportResponses(PayrollReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: ROLE_FORBIDDEN,
  })
  @Get('payroll')
  payroll(@Query() query: ReportQueryDto, @CurrentScope() scope: ReportScope) {
    return this.payrollReportService.build(query, scope);
  }

  @ApiOperation({
    summary: 'Performance report',
    description: `${ACCESS.MANAGER_HR}\n\nOne row per review of the plans whose period overlaps the range. A manager gets the people below them in the org chart.`,
  })
  @ApiReportResponses(PerformanceReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: OUT_OF_SCOPE,
  })
  @Get('performance')
  performance(
    @Query() query: ReportQueryDto,
    @CurrentScope() scope: ReportScope,
  ) {
    return this.performanceReportService.build(query, scope);
  }

  @ApiOperation({
    summary: 'Tasks report',
    description: `${ACCESS.MANAGER_HR}\n\nOne row per employee, for the tasks with a deadline in the range. A manager gets the people below them in the org chart.`,
  })
  @ApiReportResponses(TasksReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: OUT_OF_SCOPE,
  })
  @Get('tasks')
  tasks(@Query() query: ReportQueryDto, @CurrentScope() scope: ReportScope) {
    return this.tasksReportService.build(query, scope);
  }

  @Roles(Role.HR_ADMIN)
  @ApiOperation({
    summary: 'Recruitment report',
    description: `${ACCESS.HR}\n\nOne row per position, for the applications submitted in the range. \`departmentId\` has no effect on this report.`,
  })
  @ApiReportResponses(RecruitmentReportRowDto, {
    badRequest: INVALID_QUERY,
    forbidden: ROLE_FORBIDDEN,
  })
  @Get('recruitment')
  recruitment(@Query() query: ReportQueryDto) {
    return this.recruitmentReportService.build(query);
  }
}
