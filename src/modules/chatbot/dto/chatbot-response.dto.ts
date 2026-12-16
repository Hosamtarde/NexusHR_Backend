import { ApiProperty } from '@nestjs/swagger';

export class ChatbotReplyDto {
  @ApiProperty({ description: 'The answer, in the language of the question' })
  reply!: string;
}
