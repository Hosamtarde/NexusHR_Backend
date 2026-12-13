import { ApiProperty } from '@nestjs/swagger';
import { PlanStatus } from '../../../../common/enums/enums';
import { DepartmentResponseDto } from '../../../departments/dto/department-response.dto';
import { CategoryResponseDto } from '../../categories/dto/category-response.dto';

export class PlanCriterionResponseDto {
  @ApiProperty({ type: 'integer' })
  criteria_id!: number;

  @ApiProperty({ type: 'integer' })
  plan_id!: number;

  @ApiProperty({ type: 'integer' })
  category_id!: number;

  @ApiProperty({ type: CategoryResponseDto })
  category!: CategoryResponseDto;

  @ApiProperty()
  criteria_text!: string;

  @ApiProperty({
    description: 'Percent. Decimal as a string, 2 decimal places.',
  })
  weight!: string;

  @ApiProperty({ type: 'integer' })
  max_score!: number;

  @ApiProperty({ type: 'integer' })
  display_order!: number;
}

export class PlanResponseDto {
  @ApiProperty({ type: 'integer' })
  plan_id!: number;

  @ApiProperty()
  plan_name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Null when the plan covers every department',
  })
  department_id!: number | null;

  @ApiProperty({ type: 'integer', description: 'User id' })
  created_by!: number;

  @ApiProperty({ type: String, format: 'date' })
  period_start!: string;

  @ApiProperty({ type: String, format: 'date' })
  period_end!: string;

  @ApiProperty({ type: String, format: 'date' })
  submission_start!: string;

  @ApiProperty({ type: String, format: 'date' })
  submission_end!: string;

  @ApiProperty({ enum: PlanStatus })
  plan_status!: PlanStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

export class PlanListItemResponseDto extends PlanResponseDto {
  @ApiProperty({ type: DepartmentResponseDto, nullable: true })
  department!: DepartmentResponseDto | null;
}

export class PlanDetailResponseDto extends PlanListItemResponseDto {
  @ApiProperty({
    type: [PlanCriterionResponseDto],
    description: 'Ordered by display_order',
  })
  criteria!: PlanCriterionResponseDto[];
}
