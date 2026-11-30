import { FindOperator } from 'typeorm';
import { TokenCleanupService } from './token-cleanup.service';

describe('TokenCleanupService', () => {
  afterEach(() => jest.useRealTimers());

  it('deletes only tokens that expired more than 30 days ago', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T03:00:00') });
    let cutoff: Date | undefined;
    const repo = {
      delete: (where: { expires_at: FindOperator<Date> }) => {
        expect(where.expires_at.type).toBe('lessThan');
        cutoff = where.expires_at.value;
        return Promise.resolve({ affected: 3 });
      },
    };

    await new TokenCleanupService(repo as never).removeExpiredTokens();

    expect(cutoff?.getFullYear()).toBe(2026);
    expect(cutoff?.getMonth()).toBe(9); // October
    expect(cutoff?.getDate()).toBe(31);
  });

  it('does not fail when nothing was removed', async () => {
    const repo = { delete: () => Promise.resolve({ affected: 0 }) };
    await expect(
      new TokenCleanupService(repo as never).removeExpiredTokens(),
    ).resolves.toBeUndefined();
  });
});
