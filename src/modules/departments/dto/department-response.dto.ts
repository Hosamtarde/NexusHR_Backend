import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class DepartmentResponseDto {
  @ApiProperty({ type: 'integer' })
  department_id!: number;

  @ApiProperty()
  department_name!: string;

  @ApiProperty({ type: 'integer', nullable: true })
  manager_id!: number | null;
}

export class DepartmentWithManagerResponseDto extends DepartmentResponseDto {
  @ApiProperty({ type: UserResponseDto, nullable: true })
  manager!: UserResponseDto | null;
}
