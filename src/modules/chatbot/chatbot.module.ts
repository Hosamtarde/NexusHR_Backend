import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { RocketChatModule } from '../rocketchat/rocketchat.module';
import { ChatbotDirectRoomListener } from './chatbot-direct-room.listener';
import { ChatbotRocketChatClient } from './chatbot-rocketchat.client';
import { ChatbotWebhookController } from './chatbot-webhook.controller';
import { ChatbotWebhookService } from './chatbot-webhook.service';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { ConversationMemory } from './conversation-memory';
import { GeminiClient } from './gemini.client';
import { InternalApiClient } from './internal-api.client';

@Module({
  imports: [
    RocketChatModule,
    // Same secret as AuthModule: the webhook signs access tokens that
    // JwtStrategy accepts. Their lifetime is set where they are signed.
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [ChatbotController, ChatbotWebhookController],
  providers: [
    ChatbotService,
    GeminiClient,
    InternalApiClient,
    ConversationMemory,
    ChatbotRocketChatClient,
    ChatbotWebhookService,
    ChatbotDirectRoomListener,
  ],
})
export class ChatbotModule {}
