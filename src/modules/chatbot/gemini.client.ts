import {
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODELS =
  'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash';
const TIMEOUT_MS = 15000;
const RETRY_DELAY_MS = 1000;

/** This model cannot answer now; another one may. */
export class ModelUnavailableError extends Error {}

export interface GeminiFunctionCall {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}

export interface GeminiPart {
  text?: string;
  /** True on a part that holds the model's reasoning, not its answer. */
  thought?: boolean;
  /** Must be sent back unchanged, inside the same part. */
  thoughtSignature?: string;
  functionCall?: GeminiFunctionCall;
  functionResponse?: {
    id?: string;
    name: string;
    response: Record<string, unknown>;
  };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GeminiRequest {
  model: string;
  systemPrompt: string;
  contents: GeminiContent[];
  tools: { name: string; description: string; parameters?: object }[];
}

interface GeminiResponse {
  candidates?: { content?: Partial<GeminiContent>; finishReason?: string }[];
}

/** The only place that talks to the language model. */
@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);
  private readonly apiKey: string;
  /** In order of preference. */
  readonly models: string[];

  constructor(
    config: ConfigService,
    @Optional() private readonly retryDelay = RETRY_DELAY_MS,
  ) {
    this.apiKey = config.get<string>('GEMINI_API_KEY') ?? '';
    this.models = (config.get<string>('GEMINI_MODELS') || DEFAULT_MODELS)
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
  }

  /** The parts of the model's next turn. Empty when it gave no answer. */
  async generate(request: GeminiRequest): Promise<GeminiPart[]> {
    if (!this.apiKey) {
      this.logger.error('GEMINI_API_KEY is missing');
      throw new ServiceUnavailableException('The assistant is not set up');
    }

    let { response, body } = await this.send(request);
    if (response.status === 503) {
      // Overload comes in short spikes, so a second try often goes through.
      await new Promise((resolve) => setTimeout(resolve, this.retryDelay));
      ({ response, body } = await this.send(request));
    }

    if (!response.ok) {
      throw new ModelUnavailableError(
        `${response.status} ${body.slice(0, 500)}`,
      );
    }

    const candidate = (JSON.parse(body) as GeminiResponse).candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    if (!parts.length) {
      this.logger.warn(
        `Gemini gave no answer: ${candidate?.finishReason ?? 'no candidate'}`,
      );
    }
    return parts;
  }

  private async send(
    request: GeminiRequest,
  ): Promise<{ response: Response; body: string }> {
    try {
      const response = await fetch(
        `${BASE_URL}/${request.model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: request.systemPrompt }] },
            contents: request.contents,
            tools: [{ functionDeclarations: request.tools }],
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      return { response, body: await response.text() };
    } catch (error) {
      throw new ModelUnavailableError((error as Error).message);
    }
  }
}
