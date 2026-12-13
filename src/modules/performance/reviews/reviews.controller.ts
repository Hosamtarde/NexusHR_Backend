import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Patch,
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
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../../common/decorators/api-docs.decorator';
import {
  MyReviewResponseDto,
  PendingReviewResponseDto,
  ReviewDetailResponseDto,
  ReviewResponseDto,
} from './dto/review-response.dto';
import { ReviewsService } from './reviews.service';
import { SubmitReviewDto } from './dto/submit-review.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Role } from '../../../common/enums/enums';

@ApiTags('performance-reviews')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('performance/reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @ApiOperation({
    summary: 'List pending reviews',
    description: `${ACCESS.MANAGER_HR}\n\nReviews of active plans that are not submitted yet. HR sees all of them, a manager those of the department they manage. Not paginated.`,
  })
  @ApiSuccessResponse({
    type: PendingReviewResponseDto,
    as: 'array',
    description: 'The pending reviews',
  })
  @ApiErrorResponses({ 403: ROLE_FORBIDDEN })
  @Get('pending')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  findPending(@CurrentUser() user: { user_id: number; role: Role }) {
    return this.reviewsService.findPendingFor(user);
  }

  @ApiOperation({
    summary: 'List my submitted reviews',
    description: `${ACCESS.AUTHENTICATED}\n\nThe submitted reviews about the signed-in user, newest first. Not paginated.`,
  })
  @ApiSuccessResponse({
    type: MyReviewResponseDto,
    as: 'array',
    description: 'The reviews with their scores',
  })
  @Get('me')
  findMine(@CurrentUser() user: { user_id: number }) {
    return this.reviewsService.findMine(user.user_id);
  }

  @ApiOperation({
    summary: 'List the submitted reviews of an employee',
    description: `${ACCESS.MANAGER_HR}\n\nA manager can only read employees of the department they manage. Newest first, not paginated.`,
  })
  @ApiParam({
    name: 'userId',
    type: 'integer',
    description: 'User id of the employee',
  })
  @ApiSuccessResponse({
    type: ReviewResponseDto,
    as: 'array',
    description: 'The reviews, without their scores',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'Your role is not allowed, or the employee is not in the department you manage',
  })
  @Get('employee/:userId')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  findForEmployee(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: { user_id: number; role: Role },
  ) {
    return this.reviewsService.findForEmployee(userId, user);
  }

  @ApiOperation({
    summary: 'Get a review',
    description: `${ACCESS.AUTHENTICATED}\n\nOpen to HR, the manager of the department of the employee, and the employee once the review is submitted.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Review id' })
  @ApiSuccessResponse({
    type: ReviewDetailResponseDto,
    description: 'The review with its scores',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: 'The review is not yours to read, or it has not been submitted yet',
    404: 'The review does not exist',
  })
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { user_id: number; role: Role },
  ) {
    return this.reviewsService.findOne(id, user);
  }

  @ApiOperation({
    summary: 'Submit a review',
    description: `${ACCESS.MANAGER_HR}\n\nEvery criterion of the plan needs exactly one score. A department manager reviews their own department and is reviewed by HR. A submitted review has to be reopened before it can be changed.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Review id' })
  @ApiSuccessResponse({
    type: ReviewDetailResponseDto,
    description: 'The submitted review',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, the review was already submitted, the scores do not match the criteria, the plan is not active, or today is outside its submission dates',
    403: 'Your role is not allowed, or you may not review this employee',
    404: 'The review does not exist',
  })
  @Put(':id/submit')
  @Roles(Role.MANAGER, Role.HR_ADMIN)
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitReviewDto,
    @CurrentUser() user: { user_id: number; role: Role },
  ) {
    return this.reviewsService.submit(id, dto, user);
  }

  @ApiOperation({
    summary: 'Reopen a submitted review',
    description: `${ACCESS.HR}\n\nTakes no body. The result is cleared, the scores and the comment are kept until the review is submitted again.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Review id' })
  @ApiSuccessResponse({
    type: ReviewDetailResponseDto,
    description: 'The review, pending again',
  })
  @ApiErrorResponses({
    400: 'The id is not a whole number, the review is not submitted, the plan is not active, or today is outside its submission dates',
    403: ROLE_FORBIDDEN,
    404: 'The review does not exist',
  })
  @Patch(':id/reopen')
  @Roles(Role.HR_ADMIN)
  reopen(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { user_id: number },
  ) {
    return this.reviewsService.reopen(id, user.user_id);
  }
}
