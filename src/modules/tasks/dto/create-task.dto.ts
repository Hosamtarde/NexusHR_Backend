import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsDateString,
  IsEnum,
  IsArray,
  IsInt,
  ArrayMinSize,
  ArrayUnique,
} from 'class-validator';
import { TaskPriority } from '../../../common/enums/enums';

export class CreateTaskDto {
  @ApiProperty({ minLength: 1, maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  task_title!: string;

  @ApiProperty({ minLength: 1 })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty({ description: 'ISO 8601 date, for example `YYYY-MM-DD`' })
  @IsDateString()
  deadline!: string;

  @ApiProperty({ enum: TaskPriority })
  @IsEnum(TaskPriority)
  task_priority!: TaskPriority;

  @ApiProperty({
    type: 'array',
    items: { type: 'integer' },
    minItems: 1,
    uniqueItems: true,
    description: 'User ids of active users',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique({ message: 'assigned_user_ids must not contain duplicates' })
  @IsInt({ each: true })
  assigned_user_ids!: number[];
}
