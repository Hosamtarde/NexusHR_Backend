import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Delete,
  Put,
  UseGuards,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_ID,
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../../common/decorators/api-docs.decorator';
import {
  PlanDetailResponseDto,
  PlanListItemResponseDto,
} from './dto/plan-response.dto';
import { MessageResponseDto } from '../../../common/dto/api-response.dto';
import { PlansService } from './plans.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Role } from '../../../common/enums/enums';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { PaginationDto } from '../../../common/dto/pagination.dto';

@ApiTags('performance-plans')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('performance/plans')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @ApiOperation({
    summary: 'List evaluation plans',
    description: `${ACCESS.MANAGER_HR}\n\nWithout the criteria, which \`GET /performance/plans/{id}\` returns.`,
  })
  @ApiSuccessResponse({
    type: PlanListItemResponseDto,
    as: 'page',
    description: 'A page of plans, newest first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  @Roles(Role.HR_ADMIN, Role.MANAGER)
  findAll(@Query() pagination: PaginationDto) {
    return this.plansService.findAll(pagination);
  }

  @ApiOperation({
    summary: 'Get an evaluation plan',
    description: ACCESS.MANAGER_HR,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Plan id' })
  @ApiSuccessResponse({
    type: PlanDetailResponseDto,
    description: 'The plan with its criteria',
  })
  @ApiErrorResponses({ 400: INVALID_ID, 404: 'The plan does not exist' })
  @Get(':id')
  @Roles(Role.HR_ADMIN, Role.MANAGER)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.plansService.findOne(id);
  }

  @ApiOperation({
    summary: 'Create an evaluation plan',
    description: `${ACCESS.HR}\n\nThe plan starts as a draft. The weights are only checked when it is activated.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: PlanDetailResponseDto,
    description: 'The new plan',
  })
  @ApiErrorResponses({
    400: 'The body is invalid, a category is unknown or inactive, or the dates are out of order',
    500: 'The department in department_id does not exist',
  })
  @Post()
  @Roles(Role.HR_ADMIN)
  create(@Body() dto: CreatePlanDto, @CurrentUser() user: { user_id: number }) {
    return this.plansService.create(dto, user.user_id);
  }

  @ApiOperation({
    summary: 'Update a draft plan',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed. When \`criteria\` is sent it replaces the whole list.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Plan id' })
  @ApiSuccessResponse({
    type: PlanDetailResponseDto,
    description: 'The updated plan',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, the plan is not a draft, a category is unknown or inactive, or the dates are out of order',
    404: 'The plan does not exist',
    500: 'The department in department_id does not exist',
  })
  @Put(':id')
  @Roles(Role.HR_ADMIN)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePlanDto) {
    return this.plansService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Activate a draft plan',
    description: `${ACCESS.HR}\n\nTakes no body. Creates a pending review for every active employee and manager the plan covers.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Plan id' })
  @ApiSuccessResponse({
    type: PlanDetailResponseDto,
    description: 'The active plan',
  })
  @ApiErrorResponses({
    400: 'The id is not a whole number, the plan is not a draft, the weights do not total 100, or the plan covers nobody',
    404: 'The plan does not exist',
  })
  @Patch(':id/activate')
  @Roles(Role.HR_ADMIN)
  activate(@Param('id', ParseIntPipe) id: number) {
    return this.plansService.activate(id);
  }

  @ApiOperation({
    summary: 'Close an active plan',
    description: `${ACCESS.HR}\n\nTakes no body. Reviews of a closed plan can no longer be submitted.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Plan id' })
  @ApiSuccessResponse({
    type: PlanDetailResponseDto,
    description: 'The closed plan',
  })
  @ApiErrorResponses({
    400: 'The id is not a whole number, or the plan is not active',
    404: 'The plan does not exist',
  })
  @Patch(':id/close')
  @Roles(Role.HR_ADMIN)
  close(@Param('id', ParseIntPipe) id: number) {
    return this.plansService.close(id);
  }

  @ApiOperation({ summary: 'Delete a draft plan', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Plan id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: 'The id is not a whole number, or the plan is not a draft',
    404: 'The plan does not exist',
  })
  @Delete(':id')
  @Roles(Role.HR_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.plansService.remove(id);
  }
}
