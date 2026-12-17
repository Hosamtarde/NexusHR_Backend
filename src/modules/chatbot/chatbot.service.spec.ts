import { Role } from '../../common/enums/enums';
import { ChatbotService } from './chatbot.service';
import { ConversationMemory } from './conversation-memory';
import {
  GeminiPart,
  GeminiRequest,
  ModelUnavailableError,
} from './gemini.client';

const USER = { user_id: 2, email: 'employee@hrms.com', role: Role.EMPLOYEE };
const AUTH = 'Bearer user-token';
const BALANCE = {
  balance_id: 7,
  user_id: 2,
  leave_type_id: 1,
  type_name: 'Annual Leave',
  year: 2026,
  total_days: 21,
  carried_over: 0,
  used_days: 8,
  available_days: 13,
  is_manual: false,
};

describe('ChatbotService', () => {
  let gemini: {
    models: string[];
    generate: jest.Mock<Promise<GeminiPart[]>, [GeminiRequest]>;
  };
  let api: { get: jest.Mock };
  let service: ChatbotService;

  beforeEach(() => {
    gemini = {
      models: ['first', 'second'],
      generate: jest.fn<Promise<GeminiPart[]>, [GeminiRequest]>(),
    };
    api = { get: jest.fn().mockResolvedValue({ ok: true, data: [BALANCE] }) };
    service = new ChatbotService(
      gemini as never,
      api as never,
      new ConversationMemory(),
    );
  });

  const call = (name: string): GeminiPart => ({
    functionCall: { id: 'c1', name, args: { user_id: 5 } },
    thoughtSignature: 'sig',
  });
  const sentBack = () => gemini.generate.mock.calls[1][0].contents;

  it('answers without reading any data when no tool is needed', async () => {
    gemini.generate.mockResolvedValue([
      { text: 'thinking', thought: true },
      { text: 'Hello' },
    ]);

    await expect(service.reply('hi', USER, AUTH)).resolves.toEqual({
      reply: 'Hello',
    });
    expect(api.get).not.toHaveBeenCalled();
  });

  it('reads the data with the token of the user, whatever the model asks', async () => {
    gemini.generate
      .mockResolvedValueOnce([call('get_my_leave_balance')])
      .mockResolvedValueOnce([{ text: '13 days' }]);

    const result = await service.reply('my balance?', USER, AUTH);

    expect(result.reply).toBe('13 days');
    expect(api.get.mock.calls).toEqual([['/leave-balances/me', AUTH]]);
  });

  it('sends the model only the needed fields, and its own turn unchanged', async () => {
    gemini.generate
      .mockResolvedValueOnce([call('get_my_leave_balance')])
      .mockResolvedValueOnce([{ text: 'ok' }]);

    await service.reply('my balance?', USER, AUTH);

    expect(sentBack()[1]).toEqual({
      role: 'model',
      parts: [call('get_my_leave_balance')],
    });
    expect(sentBack()[2].parts[0].functionResponse).toEqual({
      id: 'c1',
      name: 'get_my_leave_balance',
      response: {
        result: [
          {
            leave_type: 'Annual Leave',
            year: 2026,
            total_days: 21,
            carried_over_days: 0,
            used_days: 8,
            available_days: 13,
          },
        ],
      },
    });
  });

  it('refuses a tool that is not in the list of the role', async () => {
    gemini.generate
      .mockResolvedValueOnce([call('get_employee_salary')])
      .mockResolvedValueOnce([{ text: 'I cannot share that' }]);

    await service.reply('salary of Ahmad?', USER, AUTH);

    expect(api.get).not.toHaveBeenCalled();
    expect(sentBack()[2].parts[0].functionResponse?.response).toEqual({
      error: 'This tool is not available',
    });
  });

  it('offers no tools to a role without any', async () => {
    gemini.generate.mockResolvedValue([{ text: 'ok' }]);

    await service.reply('hi', { ...USER, role: Role.APPLICANT }, AUTH);

    expect(gemini.generate.mock.calls[0][0].tools).toEqual([]);
  });

  it('tells the model when the data could not be read', async () => {
    api.get.mockResolvedValue({ ok: false });
    gemini.generate
      .mockResolvedValueOnce([call('get_my_leave_balance')])
      .mockResolvedValueOnce([{ text: 'Try later' }]);

    await service.reply('my balance?', USER, AUTH);

    expect(sentBack()[2].parts[0].functionResponse?.response).toEqual({
      error: 'The data could not be read',
    });
  });

  it('starts over with the next model when one is unavailable', async () => {
    gemini.generate
      .mockResolvedValueOnce([call('get_my_leave_balance')])
      .mockRejectedValueOnce(new ModelUnavailableError('503'))
      .mockResolvedValueOnce([{ text: 'From the second' }]);

    const result = await service.reply('my balance?', USER, AUTH);

    const last = gemini.generate.mock.calls[2][0];
    expect(result.reply).toBe('From the second');
    expect(last.model).toBe('second');
    expect(last.contents[0].parts).toEqual([{ text: 'my balance?' }]);
  });

  it('remembers the question before, for the same user only', async () => {
    gemini.generate.mockImplementation(() =>
      Promise.resolve([{ text: 'answer' }]),
    );
    const turns = (index: number) =>
      gemini.generate.mock.calls[index][0].contents.map(
        (turn) => turn.parts[0].text,
      );

    await service.reply('my balance?', USER, AUTH);
    await service.reply('and the sick leave?', USER, AUTH);
    await service.reply('hi', { ...USER, user_id: 5 }, AUTH);

    expect(turns(1)).toEqual(['my balance?', 'answer', 'and the sick leave?']);
    expect(turns(2)).toEqual(['hi']);
  });

  it('answers 503 when no model is available', async () => {
    gemini.generate.mockRejectedValue(new ModelUnavailableError('503'));

    await expect(service.reply('hi', USER, AUTH)).rejects.toMatchObject({
      status: 503,
    });
    expect(gemini.generate).toHaveBeenCalledTimes(2);
  });

  it('stops when the model keeps asking for tools', async () => {
    gemini.generate.mockResolvedValue([call('get_my_leave_balance')]);

    const result = await service.reply('loop', USER, AUTH);

    expect(result.reply).toMatch(/^Sorry/);
    expect(gemini.generate).toHaveBeenCalledTimes(4);
  });
});
