import { ApiProperty } from '@nestjs/swagger';

export class CategoryResponseDto {
  @ApiProperty({ type: 'integer' })
  category_id!: number;

  @ApiProperty()
  category_name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ description: 'false after the category was deactivated' })
  is_active!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  created_at!: Date;
}
