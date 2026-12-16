import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { getToday } from '../../common/utils/date.util';
import { buildSystemPrompt } from './chatbot.prompt';
import { ChatbotTool, toolsForRole } from './chatbot.tools';
import {
  GeminiClient,
  GeminiContent,
  GeminiFunctionCall,
  GeminiPart,
  ModelUnavailableError,
} from './gemini.client';
import { InternalApiClient } from './internal-api.client';

/** Model calls per message, so a confused model cannot loop forever. */
const MAX_ROUNDS = 4;
const NO_ANSWER = 'Sorry, I could not answer that. Please try again.';

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);

  constructor(
    private readonly gemini: GeminiClient,
    private readonly api: InternalApiClient,
  ) {}

  /**
   * Answers with the first model that is available. A model that fails starts
   * the question over with the next one: the tools only read, so running them
   * twice is harmless.
   */
  async reply(
    message: string,
    user: AuthenticatedUser,
    authorization: string,
  ): Promise<{ reply: string }> {
    for (const model of this.gemini.models) {
      try {
        return await this.ask(model, message, user, authorization);
      } catch (error) {
        if (!(error instanceof ModelUnavailableError)) throw error;
        this.logger.warn(`${model} is unavailable: ${error.message}`);
      }
    }
    throw new ServiceUnavailableException(
      'The assistant is busy, try again in a minute',
    );
  }

  /**
   * Asks the model, runs the tools it requests as the signed-in user, and
   * sends the results back until it answers in text.
   */
  private async ask(
    model: string,
    message: string,
    user: AuthenticatedUser,
    authorization: string,
  ): Promise<{ reply: string }> {
    const tools = toolsForRole(user.role);
    const contents: GeminiContent[] = [
      { role: 'user', parts: [{ text: message }] },
    ];

    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const parts = await this.gemini.generate({
        model,
        systemPrompt: buildSystemPrompt(getToday()),
        contents,
        tools: tools.map(({ name, description }) => ({ name, description })),
      });

      const calls = parts.flatMap((part) => part.functionCall ?? []);
      if (!calls.length) {
        return { reply: this.textOf(parts) || NO_ANSWER };
      }

      const results = await Promise.all(
        calls.map((call) => this.runTool(call, tools, user, authorization)),
      );
      // The model's parts go back untouched: they carry its signatures.
      contents.push({ role: 'model', parts }, { role: 'user', parts: results });
    }

    this.logger.warn(`No answer after ${MAX_ROUNDS} rounds`);
    return { reply: NO_ANSWER };
  }

  private async runTool(
    call: GeminiFunctionCall,
    tools: ChatbotTool[],
    user: AuthenticatedUser,
    authorization: string,
  ): Promise<GeminiPart> {
    const answer = (response: Record<string, unknown>): GeminiPart => ({
      functionResponse: {
        ...(call.id ? { id: call.id } : {}),
        name: call.name,
        response,
      },
    });

    const tool = tools.find((item) => item.name === call.name);
    if (!tool) {
      this.logger.warn(`User #${user.user_id}: refused tool ${call.name}`);
      return answer({ error: 'This tool is not available' });
    }

    this.logger.log(`User #${user.user_id}: tool ${tool.name}`);
    const result = await this.api.get(tool.path(user.user_id), authorization);
    return answer(
      result.ok
        ? { result: tool.pick(result.data) }
        : { error: 'The data could not be read' },
    );
  }

  private textOf(parts: GeminiPart[]): string {
    return parts
      .filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('')
      .trim();
  }
}
