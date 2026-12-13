import {
  Body,
  Controller,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Post,
  Delete,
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
  CreatedRequestResponseDto,
  RequestResponseDto,
  ReviewedRequestResponseDto,
} from './dto/request-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { RequestsService } from './requests.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { ReviewRequestDto } from './dto/review-request.dto';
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

@ApiTags('requests')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('requests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @ApiOperation({
    summary: 'Submit a request',
    description: `${ACCESS.AUTHENTICATED}\n\nThe required fields depend on \`request_type\`:\n\n- \`leave\`: \`leave_type_id\`, \`start_date\`, \`end_date\`\n- \`loan\`: \`loan_amount\`, \`repayment_period\`\n- \`custom\`: \`request_title\`\n- \`permission\`: nothing more\n\n\`reason\` is always required. A leave that is not unpaid needs enough balance in the year of \`start_date\`.`,
  })
  @ApiSuccessResponse({
    status: 201,
    type: CreatedRequestResponseDto,
    description: 'The new request, with status `pending`',
  })
  @ApiErrorResponses({
    400: 'The body is invalid, end_date is before start_date, or the leave balance is missing or too low',
    404: 'The leave type does not exist',
  })
  @Post()
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateRequestDto) {
    return this.requestsService.create(user.user_id, dto);
  }

  @ApiOperation({
    summary: 'List requests',
    description: `${ACCESS.AUTHENTICATED}\n\nHR sees every request. A manager sees their own and those of everyone below them in the org chart. An employee sees their own.`,
  })
  @ApiSuccessResponse({
    type: RequestResponseDto,
    as: 'page',
    description: 'A page of requests, newest first',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  findAll(@CurrentUser() user: JwtUser, @Query() paginationDto: PaginationDto) {
    return this.requestsService.findAll(user.user_id, user.role, paginationDto);
  }

  @ApiOperation({
    summary: 'Get a request',
    description: `${ACCESS.AUTHENTICATED}\n\nOpen to the owner, HR, and the managers above the owner in the org chart.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Request id' })
  @ApiSuccessResponse({ type: RequestResponseDto, description: 'The request' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'You do not have access to this request',
    404: 'The request does not exist',
  })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) {
    return this.requestsService.findOne(id, user.user_id, user.role);
  }

  @ApiOperation({
    summary: 'Approve or reject a request',
    description: `${ACCESS.MANAGER_HR}\n\nA manager can only review requests of people below them, never their own. Approving a leave takes the days from the balance, unless it is unpaid. Approving a loan creates its repayment schedule.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Request id' })
  @ApiSuccessResponse({
    type: ReviewedRequestResponseDto,
    description: 'The reviewed request',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, the request was already processed, or the leave balance is missing or too low',
    403: 'Your role is not allowed, this is your own request, or the employee does not report to you',
    404: 'The request does not exist',
  })
  @Put(':id/review')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewRequestDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.requestsService.review(id, dto, user.user_id);
  }

  @ApiOperation({
    summary: 'Delete a pending request',
    description: `${ACCESS.AUTHENTICATED}\n\nOpen to the owner, HR, and the managers above the owner in the org chart.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Request id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: 'The id is not a whole number, or the request is no longer pending',
    403: 'You do not have access to this request',
    404: 'The request does not exist',
  })
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) {
    return this.requestsService.remove(id, user.user_id, user.role);
  }
}
