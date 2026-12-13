import { ApiProperty } from '@nestjs/swagger';
import type {
  ReportColumn,
  ReportColumnType,
  ReportResult,
  ReportSummaryItem,
} from '../interfaces/report-result.interface';

const COLUMN_TYPES: ReportColumnType[] = [
  'text',
  'number',
  'money',
  'percent',
  'date',
];

export class ReportPeriodResponseDto {
  @ApiProperty({
    description: 'As sent in the query. Today for the dashboard.',
  })
  from!: string;

  @ApiProperty({
    description: 'As sent in the query. Today for the dashboard.',
  })
  to!: string;
}

export class ReportColumnResponseDto implements ReportColumn {
  @ApiProperty({ description: 'The property of each row to show' })
  key!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ enum: COLUMN_TYPES })
  type!: ReportColumnType;

  @ApiProperty({ type: Number, required: false })
  width?: number;
}

export class ReportSummaryItemResponseDto implements ReportSummaryItem {
  @ApiProperty()
  label!: string;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'number' }] })
  value!: string | number;
}

/** Every report without its rows, which differ per report. */
export class ReportResponseDto implements Omit<ReportResult, 'rows'> {
  @ApiProperty()
  title!: string;

  @ApiProperty({ type: ReportPeriodResponseDto })
  period!: ReportPeriodResponseDto;

  @ApiProperty({ type: [ReportColumnResponseDto] })
  columns!: ReportColumnResponseDto[];

  @ApiProperty({ type: [ReportSummaryItemResponseDto] })
  summary!: ReportSummaryItemResponseDto[];

  @ApiProperty({ type: String, format: 'date-time' })
  generatedAt!: string;
}

export class DashboardReportRowDto {
  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty({ type: 'integer', description: 'Active employees' })
  employees!: number;

  @ApiProperty({ type: 'integer', description: 'Present or late today' })
  presentToday!: number;

  @ApiProperty({ type: 'integer' })
  pendingRequests!: number;

  @ApiProperty({ type: 'integer' })
  overdueTasks!: number;

  @ApiProperty({ type: 'integer' })
  pendingReviews!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  presenceRate!: number;
}

export class AttendanceReportRowDto {
  @ApiProperty()
  employee!: string;

  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty({ type: 'integer' })
  presentDays!: number;

  @ApiProperty({ type: 'integer' })
  lateDays!: number;

  @ApiProperty({ type: 'integer' })
  absentDays!: number;

  @ApiProperty({ type: 'integer' })
  leaveDays!: number;

  @ApiProperty()
  totalHours!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  attendanceRate!: number;
}

export class LeaveBalancesReportRowDto {
  @ApiProperty()
  employee!: string;

  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty()
  leaveType!: string;

  @ApiProperty({ description: 'Yearly days plus carried over days' })
  entitled!: number;

  @ApiProperty()
  usedDays!: number;

  @ApiProperty()
  remaining!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  usageRate!: number;
}

export class PayrollReportRowDto {
  @ApiProperty()
  employee!: string;

  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty({ description: 'Month as `YYYY-MM`' })
  salaryMonth!: string;

  @ApiProperty()
  basicSalary!: number;

  @ApiProperty()
  bonuses!: number;

  @ApiProperty()
  deductions!: number;

  @ApiProperty({
    description: 'The part of the deductions that paid loan instalments',
  })
  loanPortion!: number;

  @ApiProperty()
  netSalary!: number;
}

export class PerformanceReportRowDto {
  @ApiProperty()
  employee!: string;

  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty()
  planName!: string;

  @ApiProperty({
    description: 'Full name, or a dash when there is no reviewer yet',
  })
  reviewer!: string;

  @ApiProperty({ description: '`Pending review` or `Submitted`' })
  reviewStatus!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null until the review is submitted',
  })
  totalScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null until the review is submitted',
  })
  finalPercentage!: number | null;
}

export class TasksReportRowDto {
  @ApiProperty()
  employee!: string;

  @ApiProperty({ description: '`No department` when there is none' })
  department!: string;

  @ApiProperty({ type: 'integer' })
  totalTasks!: number;

  @ApiProperty({ type: 'integer', description: 'Tasks at 100%' })
  completed!: number;

  @ApiProperty({ type: 'integer', description: 'Tasks below 100%' })
  inProgress!: number;

  @ApiProperty({ type: 'integer' })
  overdue!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  avgCompletion!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  completionRate!: number;
}

export class RecruitmentReportRowDto {
  @ApiProperty()
  position!: string;

  @ApiProperty({ type: 'integer' })
  total!: number;

  @ApiProperty({ type: 'integer' })
  pending!: number;

  @ApiProperty({ type: 'integer' })
  shortlisted!: number;

  @ApiProperty({ type: 'integer' })
  interview!: number;

  @ApiProperty({ type: 'integer' })
  accepted!: number;

  @ApiProperty({ type: 'integer' })
  rejected!: number;

  @ApiProperty({ description: 'Percent, 1 decimal place' })
  acceptanceRate!: number;
}
