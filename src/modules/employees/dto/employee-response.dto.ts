import { ApiProperty } from '@nestjs/swagger';
import { AttendanceStatus, EmploymentType } from '../../../common/enums/enums';
import { DepartmentResponseDto } from '../../departments/dto/department-response.dto';
import { UserResponseDto } from '../../users/dto/user-response.dto';
import { EmployeeCard } from '../interfaces/employee-card.interface';

class EmployeeProfileBaseDto {
  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ type: 'integer', nullable: true })
  department_id!: number | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'User id of the direct manager',
  })
  reports_to!: number | null;

  @ApiProperty()
  position!: string;

  @ApiProperty({ description: 'Date as `YYYY-MM-DD`' })
  hire_date!: string;

  @ApiProperty({ enum: EmploymentType })
  employment_type!: EmploymentType;
}

export class EmployeeResponseDto extends EmployeeProfileBaseDto {
  @ApiProperty({ description: 'Decimal as a string, 2 decimal places' })
  basic_salary!: string;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({ type: DepartmentResponseDto, nullable: true })
  department!: DepartmentResponseDto | null;
}

export class CreatedEmployeeResponseDto extends EmployeeProfileBaseDto {
  @ApiProperty({ description: 'The number that was sent' })
  basic_salary!: number;
}

export class EmployeeCardResponseDto implements EmployeeCard {
  @ApiProperty({ type: 'integer' })
  userId!: number;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ type: String, nullable: true })
  profileImage!: string | null;

  @ApiProperty({ type: String, nullable: true })
  position!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Name' })
  department!: string | null;

  @ApiProperty({ type: String, nullable: true })
  managerName!: string | null;

  @ApiProperty({ type: 'integer', description: 'Number of direct reports' })
  directReports!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: `Today's attendance status (${Object.values(AttendanceStatus).join(', ')}), or null without a record`,
  })
  todayStatus!: string | null;
}
