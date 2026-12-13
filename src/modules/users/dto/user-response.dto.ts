import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Role } from '../../../common/enums/enums';

/** A user as returned by the API. The password is never selected. */
export class UserResponseDto {
  @ApiProperty({ type: 'integer' })
  user_id!: number;

  @ApiProperty()
  first_name!: string;

  @ApiProperty()
  last_name!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: Role })
  role!: Role;

  @ApiProperty({ type: String, nullable: true })
  phone_number!: string | null;

  @ApiProperty({ type: String, nullable: true })
  profile_image!: string | null;

  @ApiProperty({ description: 'false for a deactivated account' })
  status!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}

/** A user returned right after it was saved. */
export class SavedUserResponseDto extends UserResponseDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Present after a save, always null: the stored value is not loaded here',
  })
  chat_user_id?: string | null;
}

const EDITABLE_FIELDS = [
  'first_name',
  'last_name',
  'phone_number',
  'profile_image',
] as const;

/** PUT /users/me: the editable fields are only reliable when they were sent. */
export class UpdatedProfileResponseDto extends IntersectionType(
  OmitType(SavedUserResponseDto, EDITABLE_FIELDS),
  PartialType(PickType(SavedUserResponseDto, EDITABLE_FIELDS)),
) {}
