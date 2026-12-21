import { ApiProperty } from '@nestjs/swagger';

export class WebhookAckDto {
  @ApiProperty({
    enum: ['accepted', 'ignored'],
    description:
      'accepted: the answer is posted to the room later. ignored: a message from a bot, an empty message or one already received',
  })
  status!: 'accepted' | 'ignored';
}
