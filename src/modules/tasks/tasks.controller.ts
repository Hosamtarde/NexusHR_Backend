import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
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
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  AssignedTaskResponseDto,
  TaskListItemResponseDto,
  TaskResponseDto,
  TaskWithAssignerResponseDto,
} from './dto/task-response.dto';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateCompletionDto } from './dto/update-completion.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';

interface JwtUser {
  user_id: number;
  email: string;
  role: Role;
}

@ApiTags('tasks')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('tasks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @ApiOperation({
    summary: 'Create a task',
    description: `${ACCESS.MANAGER_HR}\n\nA manager can only assign themselves and people below them in the org chart.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: TaskResponseDto,
    description: 'The new task, with status `to-do`',
  })
  @ApiErrorResponses({
    400: 'The body is invalid, or an assignee does not exist or is inactive',
    403: 'Your role is not allowed, or an assignee is outside your team',
  })
  @Post()
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateTaskDto) {
    return this.tasksService.create(user.user_id, dto, user.role);
  }

  @ApiOperation({
    summary: 'List tasks',
    description: `${ACCESS.AUTHENTICATED}\n\nHR sees every task. A manager sees the tasks they created and those assigned to them or to people below them. An employee sees the tasks assigned to them.`,
  })
  @ApiSuccessResponse({
    type: TaskListItemResponseDto,
    as: 'page',
    description: 'A page of tasks, newest first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  findAll(@CurrentUser() user: JwtUser, @Query() paginationDto: PaginationDto) {
    return this.tasksService.findAll(user.user_id, user.role, paginationDto);
  }

  @ApiOperation({
    summary: 'Get a task',
    description: `${ACCESS.AUTHENTICATED}\n\nOpen to HR, the creator, the assignees and the managers above an assignee.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Task id' })
  @ApiSuccessResponse({
    type: TaskWithAssignerResponseDto,
    description: 'The task',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'You do not have access to this task',
    404: 'The task does not exist',
  })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) {
    return this.tasksService.findOne(id, user.user_id, user.role);
  }

  @ApiOperation({
    summary: 'Update a task',
    description: `${ACCESS.MANAGER_HR}\n\nOnly the fields that are sent are changed. \`assigned_user_ids\` is validated, but this endpoint does not change the assignees.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Task id' })
  @ApiSuccessResponse({
    type: TaskWithAssignerResponseDto,
    description: 'The updated task',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, or an assignee does not exist or is inactive',
    403: 'Your role is not allowed, or the task or an assignee is outside your scope',
    404: 'The task does not exist',
  })
  @Put(':id')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.tasksService.update(id, dto, user.user_id, user.role);
  }

  @ApiOperation({
    summary: 'Change the status of a task',
    description: ACCESS.MANAGER_HR,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Task id' })
  @ApiSuccessResponse({
    type: TaskWithAssignerResponseDto,
    description: 'The updated task',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    403: 'Your role is not allowed, or the task is outside your scope',
    404: 'The task does not exist',
  })
  @Put(':id/status')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTaskStatusDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.tasksService.updateStatus(
      id,
      dto.status,
      user.user_id,
      user.role,
    );
  }

  @ApiOperation({
    summary: 'Update my progress on a task',
    description: `${ACCESS.AUTHENTICATED}\n\nOnly for people assigned to the task. It changes their own progress, not the task status.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Task id' })
  @ApiSuccessResponse({
    type: AssignedTaskResponseDto,
    description: 'The assignment with the new progress',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    403: 'You are not assigned to this task, or it does not exist',
  })
  @Put(':id/completion')
  updateCompletion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCompletionDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.tasksService.updateCompletion(
      id,
      user.user_id,
      dto.completion_percentage,
    );
  }

  @ApiOperation({ summary: 'Delete a task', description: ACCESS.MANAGER_HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Task id' })
  @ApiSuccessResponse({ description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'Your role is not allowed, or the task is outside your scope',
    404: 'The task does not exist',
  })
  @Delete(':id')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) {
    return this.tasksService.remove(id, user.user_id, user.role);
  }
}
