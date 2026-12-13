import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsEnum,
  IsString,
  IsNotEmpty,
  MaxLength,
  IsOptional,
} from 'class-validator';
import { NotificationType } from '../../../common/enums/enums';

export class CreateNotificationDto {
  @ApiProperty({ type: 'integer', example: 3 })
  @IsInt()
  user_id!: number;

  @ApiProperty({ enum: NotificationType })
  @IsEnum(NotificationType)
  type!: NotificationType;

  @ApiProperty({
    example: 'Leave request approved',
    minLength: 1,
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title!: string;

  @ApiProperty({
    example: 'Khaled Mansour approved your leave from October 5 to 8.',
    minLength: 1,
    maxLength: 500,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  message!: string;

  @ApiPropertyOptional({ example: '/requests/12', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  link?: string;
}
