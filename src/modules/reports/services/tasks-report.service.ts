import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssignedTaskEntity } from '../../tasks/assigned-task.entity';
import { EmployeeProfileEntity } from '../../employees/employee-profile.entity';
import { DepartmentEntity } from '../../departments/department.entity';
import { ReportQueryDto } from '../dto/report-query.dto';
import { ReportResult } from '../interfaces/report-result.interface';
import { ReportScope } from '../interfaces/report-scope.interface';
import { applyReportScope } from '../report-scope.helper';

interface TaskRow {
  employee: string;
  department: string | null;
  totalTasks: string;
  completed: string;
  overdue: string;
  avgCompletion: string | null;
}

@Injectable()
export class TasksReportService {
  constructor(
    @InjectRepository(AssignedTaskEntity)
    private readonly assignedTasksRepository: Repository<AssignedTaskEntity>,
  ) {}

  async build(
    query: ReportQueryDto,
    scope: ReportScope,
  ): Promise<ReportResult> {
    const builder = this.assignedTasksRepository
      .createQueryBuilder('a')
      .innerJoin('a.task', 't')
      .innerJoin('a.user', 'u')
      .innerJoin(EmployeeProfileEntity, 'p', 'p.user_id = a.user_id')
      .leftJoin(DepartmentEntity, 'd', 'd.department_id = p.department_id')
      .select("CONCAT(u.first_name, ' ', u.last_name)", 'employee')
      .addSelect('d.department_name', 'department')
      .addSelect('COUNT(*)', 'totalTasks')
      .addSelect(
        'SUM(CASE WHEN a.completion_percentage = 100 THEN 1 ELSE 0 END)',
        'completed',
      )
      .addSelect(
        "SUM(CASE WHEN a.completion_percentage = 100 THEN 0 WHEN t.task_status = 'cancelled' THEN 0 WHEN t.deadline < CURDATE() THEN 1 ELSE 0 END)",
        'overdue',
      )
      .addSelect('AVG(a.completion_percentage)', 'avgCompletion')
      .where('t.deadline BETWEEN :from AND :to', {
        from: query.from,
        to: query.to,
      })
      .groupBy('u.user_id')
      .addGroupBy('u.first_name')
      .addGroupBy('u.last_name')
      .addGroupBy('d.department_name')
      .orderBy('d.department_name', 'ASC')
      .addOrderBy('u.first_name', 'ASC');

    applyReportScope(builder, scope);

    const raw = await builder.getRawMany<TaskRow>();

    const rows = raw.map((row) => {
      const total = Number(row.totalTasks);
      const completed = Number(row.completed);

      return {
        employee: row.employee,
        department: row.department ?? 'No department',
        totalTasks: total,
        completed,
        inProgress: total - completed,
        overdue: Number(row.overdue),
        avgCompletion: Math.round(Number(row.avgCompletion ?? 0) * 10) / 10,
        completionRate:
          total === 0 ? 0 : Math.round((completed / total) * 1000) / 10,
      };
    });

    const totalTasks = rows.reduce((sum, row) => sum + row.totalTasks, 0);
    const totalCompleted = rows.reduce((sum, row) => sum + row.completed, 0);
    const totalOverdue = rows.reduce((sum, row) => sum + row.overdue, 0);

    return {
      title: 'Tasks Report',
      period: { from: query.from, to: query.to },
      generatedAt: new Date().toISOString(),
      columns: [
        { key: 'employee', label: 'Employee', type: 'text', width: 24 },
        { key: 'department', label: 'Department', type: 'text', width: 18 },
        { key: 'totalTasks', label: 'Tasks', type: 'number', width: 14 },
        { key: 'completed', label: 'Completed', type: 'number', width: 12 },
        { key: 'inProgress', label: 'In progress', type: 'number', width: 14 },
        { key: 'overdue', label: 'Overdue', type: 'number', width: 12 },
        {
          key: 'avgCompletion',
          label: 'Average progress',
          type: 'percent',
          width: 16,
        },
        {
          key: 'completionRate',
          label: 'Completion rate',
          type: 'percent',
          width: 14,
        },
      ],
      rows,
      summary: [
        { label: 'Employees', value: rows.length },
        { label: 'Total tasks', value: totalTasks },
        { label: 'Fully completed', value: totalCompleted },
        { label: 'Overdue', value: totalOverdue },
        {
          label: 'Overall completion rate',
          value:
            totalTasks === 0
              ? '—'
              : `${Math.round((totalCompleted / totalTasks) * 1000) / 10}%`,
        },
      ],
    };
  }
}
