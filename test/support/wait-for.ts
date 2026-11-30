export interface WaitForOptions {
  timeoutMs?: number;
  intervalMs?: number;
}

/**
 * Re-runs `assertion` until it stops throwing, for results written by
 * asynchronous event listeners. On timeout it throws the last error, so the
 * failure message is the real assertion message.
 */
export async function waitFor<T>(
  assertion: () => T | Promise<T>,
  { timeoutMs = 5000, intervalMs = 50 }: WaitForOptions = {},
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      return await assertion();
    } catch (error) {
      if (Date.now() >= deadline) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
