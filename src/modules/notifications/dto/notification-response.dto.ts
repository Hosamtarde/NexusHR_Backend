import { ApiProperty } from '@nestjs/swagger';
import { NotificationType } from '../../../common/enums/enums';

export class NotificationResponseDto {
  @ApiProperty({ type: 'integer' })
  notification_id!: number;

  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty({ enum: NotificationType })
  type!: NotificationType;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  message!: string;

  @ApiProperty({ type: String, nullable: true })
  link!: string | null;

  @ApiProperty()
  is_read!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

export class UnreadCountResponseDto {
  @ApiProperty({ type: 'integer' })
  unread!: number;
}

export class UpdatedCountResponseDto {
  @ApiProperty({ type: 'integer', description: 'Notifications marked as read' })
  updated!: number;
}

export class DeletedCountResponseDto {
  @ApiProperty({ type: 'integer', description: 'Notifications deleted' })
  deleted!: number;
}
