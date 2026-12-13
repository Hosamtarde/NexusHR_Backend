import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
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
} from '../../common/decorators/api-docs.decorator';
import { LoanScheduleResponseDto } from './dto/loan-repayment-response.dto';
import { LoanRepaymentsService } from './loan-repayments.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';

@ApiTags('loan-repayments')
@ApiBearerAuth()
@ApiErrorResponses({
  401: UNAUTHORIZED,
  403: ROLE_FORBIDDEN,
  429: RATE_LIMITED,
})
@Controller('loan-repayments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
export class LoanRepaymentsController {
  constructor(private readonly loanRepaymentsService: LoanRepaymentsService) {}

  @ApiOperation({
    summary: 'Get the repayment schedule of a loan',
    description: ACCESS.HR,
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'Request id of the loan',
  })
  @ApiSuccessResponse({
    type: LoanScheduleResponseDto,
    description: 'The totals and every instalment',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    404: 'The request has no repayment schedule',
  })
  @Get('loan/:id')
  findByLoan(@Param('id', ParseIntPipe) id: number) {
    return this.loanRepaymentsService.findByLoan(id);
  }
}
