import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class QueryLeaveBalancesDto extends PaginationDto {
  @ApiPropertyOptional({
    type: 'integer',
    example: 2026,
    minimum: 2000,
    maximum: 2100,
    description: 'Only balances of this year. Leave it out for every year.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}
