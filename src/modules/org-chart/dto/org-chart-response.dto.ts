import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../../common/enums/enums';
import {
  ManagerChangeResult,
  OrgAncestor,
  OrgCircle,
  OrgListItem,
  OrgNode,
  OrgPerson,
} from '../interfaces/org-chart.interface';

export class OrgPersonResponseDto implements OrgPerson {
  @ApiProperty({ type: 'integer' })
  userId!: number;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: Role })
  role!: string;

  @ApiProperty({ type: String, nullable: true })
  position!: string | null;

  @ApiProperty({ type: String, nullable: true })
  departmentName!: string | null;
}

export class OrgNodeResponseDto
  extends OrgPersonResponseDto
  implements OrgNode
{
  @ApiProperty({
    type: 'integer',
    description: 'Active direct reports, also when they are not in `children`',
  })
  directReportsCount!: number;

  @ApiProperty({
    type: () => [OrgNodeResponseDto],
    description: 'Direct reports. Empty on the deepest level returned.',
  })
  children!: OrgNodeResponseDto[];
}

export class OrgAncestorResponseDto
  extends OrgPersonResponseDto
  implements OrgAncestor
{
  @ApiProperty({
    type: 'integer',
    description: 'Distance from the user: 1 is the direct manager',
  })
  depth!: number;
}

export class OrgCircleResponseDto implements OrgCircle {
  @ApiProperty({ type: OrgPersonResponseDto })
  self!: OrgPersonResponseDto;

  @ApiProperty({ type: OrgPersonResponseDto, nullable: true })
  manager!: OrgPersonResponseDto | null;

  @ApiProperty({
    type: [OrgPersonResponseDto],
    description: 'Other people with the same manager',
  })
  peers!: OrgPersonResponseDto[];

  @ApiProperty({ type: [OrgPersonResponseDto] })
  directReports!: OrgPersonResponseDto[];

  @ApiProperty({
    type: [OrgAncestorResponseDto],
    description: 'Managers from the direct one up to the root',
  })
  chain!: OrgAncestorResponseDto[];
}

export class OrgListItemResponseDto
  extends OrgPersonResponseDto
  implements OrgListItem
{
  @ApiProperty({ type: 'integer', nullable: true })
  managerId!: number | null;

  @ApiProperty({ type: String, nullable: true })
  managerName!: string | null;

  @ApiProperty({ type: 'integer' })
  directReportsCount!: number;
}

export class ManagerChangeResponseDto implements ManagerChangeResult {
  @ApiProperty({ type: 'integer' })
  userId!: number;

  @ApiProperty({ type: 'integer', nullable: true })
  previousManagerId!: number | null;

  @ApiProperty({ type: 'integer', nullable: true })
  managerId!: number | null;
}
