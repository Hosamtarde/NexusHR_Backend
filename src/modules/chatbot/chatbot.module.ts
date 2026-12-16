import { Module } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { GeminiClient } from './gemini.client';
import { InternalApiClient } from './internal-api.client';

@Module({
  controllers: [ChatbotController],
  providers: [ChatbotService, GeminiClient, InternalApiClient],
})
export class ChatbotModule {}
