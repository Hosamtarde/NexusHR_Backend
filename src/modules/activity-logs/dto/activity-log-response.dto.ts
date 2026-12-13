import { ApiProperty } from '@nestjs/swagger';
import { ActivityAction } from '../../../common/enums/enums';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class ActivityLogResponseDto {
  @ApiProperty({ type: 'integer' })
  log_id!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Who sent the request, null when nobody was signed in',
  })
  user_id!: number | null;

  @ApiProperty({ type: UserResponseDto, nullable: true })
  user!: UserResponseDto | null;

  @ApiProperty({ enum: ActivityAction })
  action!: ActivityAction;

  @ApiProperty({ description: 'First segment of the route' })
  entity!: string;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'The `id` path parameter, when the route has one',
  })
  entity_id!: number | null;

  @ApiProperty({ description: 'HTTP method' })
  method!: string;

  @ApiProperty({ description: 'The requested URL' })
  path!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}
