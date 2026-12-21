import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
} from '../../common/decorators/api-docs.decorator';
import { ChatbotWebhookService } from './chatbot-webhook.service';
import { WebhookAckDto } from './dto/webhook-response.dto';

/**
 * Called by the Rocket.Chat outgoing webhook only. There is no user token:
 * the shared secret in the body proves the call comes from Rocket.Chat, and
 * the sender is found by their linked chat account.
 */
@ApiTags('chatbot')
@Controller('chatbot')
export class ChatbotWebhookController {
  constructor(private readonly webhook: ChatbotWebhookService) {}

  // The global limit counts requests per IP address, and every call here
  // comes from the Rocket.Chat server: all employees would share one bucket.
  // ChatbotWebhookService limits each chat user to 10 messages a minute.
  @SkipThrottle()
  @ApiOperation({
    summary: 'Message for the assistant (called by Rocket.Chat only)',
    description: `${ACCESS.PUBLIC}\n\nNo token, but protected by the shared secret CHATBOT_WEBHOOK_TOKEN. The target of the Rocket.Chat outgoing webhook for direct messages to the chatbot account. It answers at once; the reply is posted to the same room by the chatbot account. Not for the frontend.`,
  })
  @ApiBody({
    description:
      'The body Rocket.Chat sends. Other fields are ignored. `text` may be empty.',
    schema: {
      type: 'object',
      required: ['token', 'user_id', 'channel_id', 'text'],
      properties: {
        token: { type: 'string', description: 'The shared secret' },
        user_id: {
          type: 'string',
          description: 'Rocket.Chat id of the sender',
        },
        user_name: { type: 'string' },
        channel_id: { type: 'string', description: 'The room to answer in' },
        message_id: { type: 'string', description: 'Used to drop repeats' },
        text: { type: 'string' },
        bot: { description: 'false, or set when a bot sent the message' },
      },
    },
  })
  @ApiSuccessResponse({
    type: WebhookAckDto,
    description: 'Received; the answer follows in the chat',
  })
  @ApiErrorResponses({
    400: 'token, user_id, channel_id or text is missing',
    401: 'The secret is wrong',
    503: 'The webhook is disabled (CHATBOT_WEBHOOK_TOKEN is empty)',
  })
  @Post('webhook')
  @HttpCode(200)
  receive(@Body() body: Record<string, unknown>) {
    return this.webhook.receive(body);
  }
}
