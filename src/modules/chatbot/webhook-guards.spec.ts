import {
  KeyedLock,
  RecentIds,
  secretMatches,
  SlidingWindowLimiter,
} from './webhook-guards';

describe('secretMatches', () => {
  it('accepts the right secret', () => {
    expect(secretMatches('s3cret-value', 's3cret-value')).toBe(true);
  });

  it('refuses a wrong secret of the same or another length', () => {
    expect(secretMatches('s3cret-value', 's3cret-valuE')).toBe(false);
    expect(secretMatches('s3cret-value', 's3cret')).toBe(false);
    expect(secretMatches('s3cret-value', 's3cret-value-and-more')).toBe(false);
  });

  it('refuses when either side is empty or not a string', () => {
    expect(secretMatches('', '')).toBe(false);
    expect(secretMatches('', 'anything')).toBe(false);
    expect(secretMatches('s3cret', '')).toBe(false);
    expect(secretMatches('s3cret', undefined)).toBe(false);
    expect(secretMatches('s3cret', 123)).toBe(false);
  });
});

describe('RecentIds', () => {
  it('reports an id once within the TTL, and again after it', () => {
    let now = 0;
    const ids = new RecentIds(1000, 100, () => now);

    expect(ids.firstTime('a')).toBe(true);
    expect(ids.firstTime('a')).toBe(false);
    expect(ids.firstTime('b')).toBe(true);
    now = 999;
    expect(ids.firstTime('a')).toBe(false);
    now = 1000;
    expect(ids.firstTime('a')).toBe(true);
  });

  it('drops the oldest id when full', () => {
    const ids = new RecentIds(60000, 2, () => 0);
    ids.firstTime('a');
    ids.firstTime('b');
    ids.firstTime('c');

    expect(ids.firstTime('b')).toBe(false);
    expect(ids.firstTime('a')).toBe(true);
  });
});

describe('SlidingWindowLimiter', () => {
  it('allows the limit per key in any window', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter(3, 1000, () => now);

    expect([1, 2, 3].map(() => limiter.allow('u1'))).toEqual([
      true,
      true,
      true,
    ]);
    expect(limiter.allow('u1')).toBe(false);
    // Another user has their own window.
    expect(limiter.allow('u2')).toBe(true);

    now = 999;
    expect(limiter.allow('u1')).toBe(false);
    now = 1000;
    expect(limiter.allow('u1')).toBe(true);
  });

  it('slides: old hits leave the window one by one', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter(2, 1000, () => now);
    limiter.allow('u');
    now = 500;
    limiter.allow('u');
    now = 1000;
    expect(limiter.allow('u')).toBe(true);
    expect(limiter.allow('u')).toBe(false);
    now = 1500;
    expect(limiter.allow('u')).toBe(true);
  });
});

describe('KeyedLock', () => {
  it('lets one holder per key in until it is released', () => {
    const lock = new KeyedLock();

    expect(lock.tryAcquire('u1')).toBe(true);
    expect(lock.tryAcquire('u1')).toBe(false);
    expect(lock.tryAcquire('u2')).toBe(true);
    lock.release('u1');
    expect(lock.tryAcquire('u1')).toBe(true);
  });
});
