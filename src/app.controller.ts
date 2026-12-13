import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  RATE_LIMITED,
  envelopeSchema,
} from './common/decorators/api-docs.decorator';
import { AppService } from './app.service';

@ApiTags('app')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @ApiOperation({
    summary: 'Service root',
    description: `${ACCESS.PUBLIC}\n\nReturns a fixed text.`,
  })
  @ApiResponse({
    status: 200,
    description: 'The fixed text',
    schema: envelopeSchema({ type: 'string' }),
  })
  @ApiErrorResponses({ 429: RATE_LIMITED })
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
