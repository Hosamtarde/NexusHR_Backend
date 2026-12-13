import { ApiProperty } from '@nestjs/swagger';
import { AttendanceStatus } from '../../../common/enums/enums';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class AttendanceResponseDto {
  @ApiProperty({ type: 'integer' })
  attendance_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Server time as `HH:MM:SS`',
  })
  check_in_time!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Server time as `HH:MM:SS`, null before check-out',
  })
  check_out_time!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Hours between check-in and check-out, null before check-out',
  })
  working_hours!: number | null;

  @ApiProperty({ enum: AttendanceStatus })
  attendance_status!: AttendanceStatus;

  @ApiProperty({ type: String, format: 'date' })
  attendance_date!: string;
}

export class AttendanceWithUserResponseDto extends AttendanceResponseDto {
  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
