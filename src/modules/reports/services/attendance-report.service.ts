import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmployeeProfileEntity } from '../../employees/employee-profile.entity';
import { AttendanceEntity } from '../../attendance/attendance.entity';
import { ReportQueryDto } from '../dto/report-query.dto';
import { ReportResult } from '../interfaces/report-result.interface';
import { ReportScope } from '../interfaces/report-scope.interface';
import { applyReportScope } from '../report-scope.helper';

interface AttendanceRow {
  employee: string;
  department: string | null;
  presentDays: string;
  lateDays: string;
  absentDays: string;
  leaveDays: string;
  totalHours: string | null;
}

@Injectable()
export class AttendanceReportService {
  constructor(
    @InjectRepository(EmployeeProfileEntity)
    private readonly profilesRepository: Repository<EmployeeProfileEntity>,
  ) {}

  async build(
    query: ReportQueryDto,
    scope: ReportScope,
  ): Promise<ReportResult> {
    const builder = this.profilesRepository
      .createQueryBuilder('p')
      .innerJoin('p.user', 'u')
      .leftJoin('p.department', 'd')
      .leftJoin(
        AttendanceEntity,
        'a',
        'a.user_id = p.user_id AND a.attendance_date BETWEEN :from AND :to',
        { from: query.from, to: query.to },
      )
      .select("CONCAT(u.first_name, ' ', u.last_name)", 'employee')
      .addSelect('d.department_name', 'department')
      .addSelect(
        "SUM(CASE WHEN a.attendance_status = 'present' THEN 1 ELSE 0 END)",
        'presentDays',
      )
      .addSelect(
        "SUM(CASE WHEN a.attendance_status = 'late' THEN 1 ELSE 0 END)",
        'lateDays',
      )
      .addSelect(
        "SUM(CASE WHEN a.attendance_status = 'absent' THEN 1 ELSE 0 END)",
        'absentDays',
      )
      .addSelect(
        "SUM(CASE WHEN a.attendance_status = 'on_leave' THEN 1 ELSE 0 END)",
        'leaveDays',
      )
      .addSelect('SUM(a.working_hours)', 'totalHours')
      .where('u.status = true')
      .groupBy('p.user_id')
      .addGroupBy('u.first_name')
      .addGroupBy('u.last_name')
      .addGroupBy('d.department_name')
      .orderBy('d.department_name', 'ASC')
      .addOrderBy('u.first_name', 'ASC');

    applyReportScope(builder, scope);

    const raw = await builder.getRawMany<AttendanceRow>();

    const rows = raw.map((row) => {
      const present = Number(row.presentDays);
      const late = Number(row.lateDays);
      const absent = Number(row.absentDays);
      const leave = Number(row.leaveDays);
      const workingDays = present + late + absent;

      return {
        employee: row.employee,
        department: row.department ?? 'No department',
        presentDays: present,
        lateDays: late,
        absentDays: absent,
        leaveDays: leave,
        totalHours: Math.round(Number(row.totalHours ?? 0) * 10) / 10,
        attendanceRate:
          workingDays === 0
            ? 0
            : Math.round(((present + late) / workingDays) * 1000) / 10,
      };
    });

    const totalPresent = rows.reduce((sum, row) => sum + row.presentDays, 0);
    const totalLate = rows.reduce((sum, row) => sum + row.lateDays, 0);
    const totalAbsent = rows.reduce((sum, row) => sum + row.absentDays, 0);
    const totalWorkingDays = totalPresent + totalLate + totalAbsent;

    return {
      title: 'Attendance Report',
      period: { from: query.from, to: query.to },
      generatedAt: new Date().toISOString(),
      columns: [
        { key: 'employee', label: 'Employee', type: 'text', width: 24 },
        { key: 'department', label: 'Department', type: 'text', width: 20 },
        {
          key: 'presentDays',
          label: 'Present days',
          type: 'number',
          width: 14,
        },
        { key: 'lateDays', label: 'Late days', type: 'number', width: 14 },
        { key: 'absentDays', label: 'Absent days', type: 'number', width: 14 },
        { key: 'leaveDays', label: 'Leave days', type: 'number', width: 14 },
        {
          key: 'totalHours',
          label: 'Total hours',
          type: 'number',
          width: 16,
        },
        {
          key: 'attendanceRate',
          label: 'Attendance rate',
          type: 'percent',
          width: 14,
        },
      ],
      rows,
      summary: [
        { label: 'Employees', value: rows.length },
        { label: 'Total present days', value: totalPresent },
        { label: 'Total absent days', value: totalAbsent },
        {
          label: 'Overall attendance rate',
          value:
            totalWorkingDays === 0
              ? '—'
              : `${Math.round(((totalPresent + totalLate) / totalWorkingDays) * 1000) / 10}%`,
        },
      ],
    };
  }
}
