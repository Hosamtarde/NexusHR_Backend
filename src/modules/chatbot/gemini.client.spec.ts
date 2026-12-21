import { GeminiClient, ModelUnavailableError } from './gemini.client';

const REQUEST = { model: 'm', systemPrompt: 's', contents: [], tools: [] };
const ok = () =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: 'Hi' }] } }],
    }),
  );
const fail = (status: number) => new Response('{}', { status });

describe('GeminiClient', () => {
  const env: Record<string, string> = { GEMINI_API_KEY: 'key' };
  const client = new GeminiClient({ get: (k: string) => env[k] } as never, 0);
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('tries an overloaded model once more', async () => {
    fetchMock.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok());
    await expect(client.generate(REQUEST)).resolves.toEqual([{ text: 'Hi' }]);
  });

  it('gives up after the second failure', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(503)));
    await expect(client.generate(REQUEST)).rejects.toThrow(
      ModelUnavailableError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a request that is over the limit', async () => {
    fetchMock.mockResolvedValue(fail(429));
    await expect(client.generate(REQUEST)).rejects.toThrow(
      ModelUnavailableError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
