import { timingSafeEqual } from 'crypto';

/**
 * Compares the shared secret in constant time. False when either side is
 * empty, so an empty setting never matches an empty token.
 */
export function secretMatches(expected: string, given: unknown): boolean {
  if (!expected || typeof given !== 'string' || !given) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  // timingSafeEqual needs equal lengths; comparing a with itself keeps the
  // time the same when they differ.
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

type Clock = () => number;

/** Ids seen in the last few minutes. Rocket.Chat may send a message again. */
export class RecentIds {
  private readonly seen = new Map<string, number>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxSize = 10000,
    private readonly now: Clock = Date.now,
  ) {}

  /** True the first time an id is seen within the TTL. */
  firstTime(id: string): boolean {
    const now = this.now();
    for (const [key, at] of this.seen) {
      if (now - at < this.ttlMs) break; // insertion order: the rest is newer
      this.seen.delete(key);
    }
    if (this.seen.has(id)) return false;
    if (this.seen.size >= this.maxSize) {
      for (const oldest of this.seen.keys()) {
        this.seen.delete(oldest);
        break;
      }
    }
    this.seen.set(id, now);
    return true;
  }
}

/** At most `limit` hits per key in any window of `windowMs`. */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: Clock = Date.now,
  ) {}

  /** Records a hit and says whether it is within the limit. */
  allow(key: string): boolean {
    const now = this.now();
    this.forgetIdle(now);
    const recent = (this.hits.get(key) ?? []).filter(
      (at) => now - at < this.windowMs,
    );
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  private forgetIdle(now: number): void {
    for (const [key, times] of this.hits) {
      const last = times[times.length - 1];
      if (last === undefined || now - last >= this.windowMs) {
        this.hits.delete(key);
      }
    }
  }
}

/** One running job per key. */
export class KeyedLock {
  private readonly held = new Set<string>();

  tryAcquire(key: string): boolean {
    if (this.held.has(key)) return false;
    this.held.add(key);
    return true;
  }

  release(key: string): void {
    this.held.delete(key);
  }
}
