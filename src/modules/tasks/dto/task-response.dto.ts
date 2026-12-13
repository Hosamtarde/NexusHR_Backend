import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskPriority, TaskStatus } from '../../../common/enums/enums';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class TaskResponseDto {
  @ApiProperty({ type: 'integer' })
  task_id!: number;

  @ApiProperty({ type: 'integer', description: 'User id of the creator' })
  assigned_by!: number;

  @ApiProperty()
  task_title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ description: 'Date as `YYYY-MM-DD`' })
  deadline!: string;

  @ApiProperty({ enum: TaskPriority })
  task_priority!: TaskPriority;

  @ApiProperty({ enum: TaskStatus })
  task_status!: TaskStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

export class TaskListItemResponseDto extends TaskResponseDto {
  @ApiPropertyOptional({
    type: UserResponseDto,
    description: 'Only for managers and HR, not in the list of an employee',
  })
  assigner?: UserResponseDto;
}

export class TaskWithAssignerResponseDto extends TaskResponseDto {
  @ApiProperty({ type: UserResponseDto })
  assigner!: UserResponseDto;
}

export class AssignedTaskResponseDto {
  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ type: 'integer' })
  task_id!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  assigned_at!: Date;

  @ApiProperty({ type: 'integer', minimum: 0, maximum: 100 })
  completion_percentage!: number;
}
