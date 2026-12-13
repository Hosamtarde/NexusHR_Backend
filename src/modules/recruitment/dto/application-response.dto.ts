import { ApiProperty } from '@nestjs/swagger';
import { RecruitmentStatus } from '../../../common/enums/enums';

export class ApplicationResponseDto {
  @ApiProperty({ type: 'integer' })
  application_id!: number;

  @ApiProperty()
  applicant_name!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ type: String, nullable: true })
  phone_number!: string | null;

  @ApiProperty({ description: 'Name of the stored CV file' })
  cv_file!: string;

  @ApiProperty()
  applied_position!: string;

  @ApiProperty({ enum: RecruitmentStatus })
  application_status!: RecruitmentStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  interview_at!: Date | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Video meeting link, set when an interview is scheduled',
  })
  meeting_url!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reminder_sent_at!: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  submission_date!: Date;
}
