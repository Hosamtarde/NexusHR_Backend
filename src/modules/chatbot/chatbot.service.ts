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
import { ConversationMemory } from './conversation-memory';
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
    private readonly memory: ConversationMemory,
  ) {}

  /**
   * Answers with the first model that is available. A model that fails starts
   * the question over with the next one: the tools only read, so running them
   * twice is harmless. When `usedTools` is given, the names of the tools that
   * ran are added to it, for logging.
   */
  async reply(
    message: string,
    user: AuthenticatedUser,
    authorization: string,
    usedTools?: string[],
  ): Promise<{ reply: string }> {
    const key = `${user.user_id}:${user.role}`;
    const history = this.memory.recall(key);
    for (const model of this.gemini.models) {
      try {
        const reply = await this.ask(
          model,
          history,
          message,
          user,
          authorization,
          usedTools,
        );
        if (reply) this.memory.remember(key, message, reply);
        return { reply: reply || NO_ANSWER };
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
   * sends the results back until it answers in text. Empty when it does not.
   */
  private async ask(
    model: string,
    history: GeminiContent[],
    message: string,
    user: AuthenticatedUser,
    authorization: string,
    usedTools?: string[],
  ): Promise<string> {
    const tools = toolsForRole(user.role);
    const contents: GeminiContent[] = [
      ...history,
      { role: 'user', parts: [{ text: message }] },
    ];

    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const parts = await this.gemini.generate({
        model,
        systemPrompt: buildSystemPrompt(getToday(), user.role),
        contents,
        tools: tools.map(({ name, description, parameters }) => ({
          name,
          description,
          parameters,
        })),
      });

      const calls = parts.flatMap((part) => part.functionCall ?? []);
      if (!calls.length) return this.textOf(parts);

      const results = await Promise.all(
        calls.map((call) =>
          this.runTool(call, tools, user, authorization, usedTools),
        ),
      );
      // The model's parts go back untouched: they carry its signatures.
      contents.push({ role: 'model', parts }, { role: 'user', parts: results });
    }

    this.logger.warn(`No answer after ${MAX_ROUNDS} rounds`);
    return '';
  }

  private async runTool(
    call: GeminiFunctionCall,
    tools: ChatbotTool[],
    user: AuthenticatedUser,
    authorization: string,
    usedTools?: string[],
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

    this.logger.log(
      `User #${user.user_id}: tool ${tool.name} ${JSON.stringify(call.args ?? {})}`,
    );
    usedTools?.push(tool.name);
    const context = { userId: user.user_id, today: getToday() };
    const args = call.args ?? {};
    const result = await this.api.get(tool.path(context, args), authorization);
    return answer(
      result.ok
        ? { result: tool.pick(result.data, context, args) }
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
