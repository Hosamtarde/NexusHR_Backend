/** Shared settings of the load test. Every value can be overridden. */

export const HR_COUNT = 5;
export const MANAGER_COUNT = 15;
export const EMPLOYEE_COUNT = 180;
export const SEEDED_USERS = HR_COUNT + MANAGER_COUNT + EMPLOYEE_COUNT;

/** Password of every seeded account (bcrypt cost 10, as in production). */
export const LOAD_PASSWORD = 'LoadTest1!';

/** First user id of the check-in/check-out pool. */
export const POOL_FIRST_ID = 100_001;

export const poolSize = () => Number(process.env.LOAD_POOL ?? 25_000);

export interface LoadOptions {
  /** Concurrent connections, one run per level. */
  levels: number[];
  /** Measured seconds per run. */
  duration: number;
  /** Seconds of discarded traffic before each measured run. */
  warmup: number;
  /** Scenario names to run (default: all). */
  scenarios: string[] | null;
  port: number;
  /** Keep the previous summary rows of scenarios this run does not measure. */
  merge: boolean;
  /** Request timeout in seconds; a timed-out request counts as an error. */
  timeout: number;
}

/**
 * Reads --levels=10,50 --duration=20 --warmup=5 --scenarios=login,me
 * from the command line, or LOAD_LEVELS / LOAD_DURATION / ... from the env.
 */
export function readOptions(argv: string[]): LoadOptions {
  const arg = (name: string) => {
    const flag = argv.find((a) => a.startsWith(`--${name}=`));
    return flag
      ? flag.split('=')[1]
      : process.env[`LOAD_${name.toUpperCase()}`];
  };
  const list = (value: string | undefined) =>
    value
      ? value
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : null;
  return {
    levels: (list(arg('levels')) ?? ['10', '50', '100', '200']).map(Number),
    duration: Number(arg('duration') ?? 20),
    warmup: Number(arg('warmup') ?? 5),
    scenarios: list(arg('scenarios')),
    port: Number(arg('port') ?? 3999),
    timeout: Number(arg('timeout') ?? 10),
    merge: argv.includes('--merge'),
  };
}
