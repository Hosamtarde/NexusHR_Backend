import { ConversationMemory } from './conversation-memory';

describe('ConversationMemory', () => {
  let memory: ConversationMemory;
  const questions = (key: string) =>
    memory
      .recall(key)
      .filter((turn) => turn.role === 'user')
      .map((turn) => turn.parts[0].text);

  beforeEach(() => {
    jest.useFakeTimers();
    memory = new ConversationMemory();
  });
  afterEach(() => jest.useRealTimers());

  it('keeps each user apart', () => {
    memory.remember('2:employee', 'q1', 'a1');
    expect(memory.recall('2:employee')).toEqual([
      { role: 'user', parts: [{ text: 'q1' }] },
      { role: 'model', parts: [{ text: 'a1' }] },
    ]);
    expect(memory.recall('5:employee')).toEqual([]);
  });

  it('keeps the last five exchanges', () => {
    for (let i = 1; i <= 7; i += 1) memory.remember('2', `q${i}`, 'a');
    expect(questions('2')).toEqual(['q3', 'q4', 'q5', 'q6', 'q7']);
  });

  it('forgets after half an hour without a message', () => {
    memory.remember('2', 'q1', 'a1');
    jest.advanceTimersByTime(29 * 60 * 1000);
    expect(questions('2')).toEqual(['q1']);
    jest.advanceTimersByTime(2 * 60 * 1000);
    expect(questions('2')).toEqual([]);
  });
});
