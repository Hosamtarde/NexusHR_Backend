import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, ValidateIf } from 'class-validator';

export class ChangeManagerDto {
  @ApiProperty({
    type: 'integer',
    example: 5,
    minimum: 1,
    nullable: true,
    description: 'User id of the new manager, or null to detach',
  })
  @ValidateIf((o: ChangeManagerDto) => o.managerId !== null)
  @IsInt()
  @IsPositive()
  managerId!: number | null;
}
