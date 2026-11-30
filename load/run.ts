/**
 * Load test runner. Starts the production build (node dist/main.js) against
 * hrms_test with rate limiting off, then runs every scenario at every
 * concurrency level for a fixed duration after a warm-up.
 *
 *   npm run test:load:seed          # once: ~200 users and related data
 *   npm run test:load               # build, then run everything
 *   npm run test:load -- --levels=10,50 --duration=10 --scenarios=login,mixed
 *
 * Results: load/results/raw/ (full, gitignored) and load/results/summary.*
 */
import { ChildProcess, spawn } from 'child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'fs';
import { cpus, platform, release, totalmem } from 'os';
import { join } from 'path';
import { randomUUID } from 'crypto';
import autocannon, { Request } from 'autocannon';
import { JwtService } from '@nestjs/jwt';
import { createConnection } from 'mysql2/promise';
import { loadTestEnv, mysqlConfig, ROOT_DIR } from '../test/support/test-env';
import { LoadOptions, POOL_FIRST_ID, readOptions } from './config';
import { buildScenarios, Fixtures, LoadUser, Scenario } from './scenarios';

const RESULTS = join(ROOT_DIR, 'load', 'results');
const RAW = join(RESULTS, 'raw');

/** Targets from the project report: 50-150 users, main pages in 2-4 s. */
const TARGET_FAST_MS = 2000;
const TARGET_MAX_MS = 4000;
const TARGET_AVAILABILITY = 0.99; // working assumption, see docs/TESTING.md

export interface LevelResult {
  scenario: string;
  connections: number;
  durationSec: number;
  requests: number;
  rps: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  errorRate: number;
  availability: number;
  status: Record<string, number>;
  socketErrors: number;
  timeouts: number;
  errorSamples: ErrorSample[];
}

interface ErrorSample {
  status: number;
  path: string;
  body: string;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1,
  );
  return sorted[Math.max(0, index)];
}

async function waitForServer(
  port: number,
  server: ChildProcess,
): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(
        `the server exited with code ${server.exitCode}, see load/results/raw/server.log`,
      );
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('the server did not start within 60 s');
}

async function loadFixtures(): Promise<Fixtures> {
  const conn = await createConnection(mysqlConfig());
  const [rows] = await conn.query(
    `SELECT user_id, email, role FROM users WHERE email LIKE '%@load.test' ORDER BY user_id`,
  );
  await conn.end();
  const all = rows as Omit<LoadUser, 'token'>[];
  if (all.length < 200) {
    throw new Error(
      'hrms_test is not seeded for the load test: run npm run test:load:seed',
    );
  }
  // Tokens are signed here, with the server secret and a 2 hour lifetime,
  // so a long run is not cut by the 15 minute expiry. Login has its own
  // scenario, measured separately.
  const jwt = new JwtService({ secret: process.env.JWT_SECRET });
  const withToken = (user: Omit<LoadUser, 'token'>): LoadUser => ({
    ...user,
    token: jwt.sign(
      {
        sub: user.user_id,
        email: user.email,
        role: user.role,
        jti: randomUUID(),
      },
      { expiresIn: '2h' },
    ),
  });
  return {
    users: all.filter((u) => u.user_id < POOL_FIRST_ID).map(withToken),
    pool: all.filter((u) => u.user_id >= POOL_FIRST_ID).map(withToken),
  };
}

async function resetPoolAttendance(): Promise<void> {
  const conn = await createConnection(mysqlConfig());
  await conn.query('DELETE FROM attendance_records WHERE user_id >= ?', [
    POOL_FIRST_ID,
  ]);
  await conn.end();
}

function runOnce(
  options: LoadOptions,
  connections: number,
  seconds: number,
  requests: Request[],
): Promise<{
  latencies: number[];
  statuses: Record<string, number>;
  samples: ErrorSample[];
  result: autocannon.Result;
}> {
  return new Promise((resolve, reject) => {
    const latencies: number[] = [];
    const statuses: Record<string, number> = {};
    const samples: ErrorSample[] = [];
    // keep a few error bodies so a failing run can be explained afterwards
    const withSamples = requests.map((request) => ({
      ...request,
      onResponse: (status: number, body: string) => {
        if (status >= 400 && samples.length < 5) {
          samples.push({
            status,
            path: request.path ?? '',
            body: body.slice(0, 200),
          });
        }
      },
    }));
    const instance = autocannon(
      {
        url: `http://127.0.0.1:${options.port}`,
        connections,
        duration: seconds,
        timeout: options.timeout,
        requests: withSamples,
      },
      (error: unknown, result) =>
        error
          ? reject(
              error instanceof Error ? error : new Error('autocannon failed'),
            )
          : resolve({ latencies, statuses, samples, result }),
    );
    instance.on('response', (_client, statusCode, _bytes, responseTime) => {
      latencies.push(Math.round(responseTime * 10) / 10);
      statuses[statusCode] = (statuses[statusCode] ?? 0) + 1;
    });
  });
}

async function runScenario(
  options: LoadOptions,
  scenario: Scenario,
  fixtures: Fixtures,
  connections: number,
): Promise<LevelResult> {
  await scenario.reset?.();
  if (options.warmup > 0) {
    await runOnce(
      options,
      connections,
      options.warmup,
      scenario.requests(fixtures),
    );
    await scenario.reset?.();
  }
  const { latencies, statuses, samples, result } = await runOnce(
    options,
    connections,
    options.duration,
    scenario.requests(fixtures),
  );
  latencies.sort((a, b) => a - b);
  const responses = latencies.length;
  const failedResponses = Object.entries(statuses)
    .filter(([code]) => Number(code) >= 400)
    .reduce((sum, [, count]) => sum + count, 0);
  const serverErrors = Object.entries(statuses)
    .filter(([code]) => Number(code) >= 500)
    .reduce((sum, [, count]) => sum + count, 0);
  const attempts = responses + result.errors;
  return {
    scenario: scenario.name,
    connections,
    durationSec: options.duration,
    requests: responses,
    rps: Math.round((responses / options.duration) * 10) / 10,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    max: latencies.length ? latencies[latencies.length - 1] : 0,
    errorRate: attempts ? (failedResponses + result.errors) / attempts : 0,
    availability: attempts ? 1 - (serverErrors + result.errors) / attempts : 0,
    status: statuses,
    socketErrors: result.errors - result.timeouts,
    timeouts: result.timeouts,
    errorSamples: samples,
  };
}

function verdict(result: LevelResult, scenario: Scenario): string {
  const speed =
    result.p95 <= TARGET_FAST_MS
      ? 'p95 ≤ 2 s'
      : result.p95 <= TARGET_MAX_MS
        ? 'p95 ≤ 4 s'
        : 'p95 > 4 s';
  const ok = result.availability >= TARGET_AVAILABILITY;
  if (!scenario.mainPage)
    return `${speed}${ok ? '' : ', availability below 99%'} (not a page load)`;
  return result.p95 <= TARGET_MAX_MS && ok
    ? `met (${speed})`
    : `NOT met (${speed}${ok ? '' : ', availability below 99%'})`;
}

function machine(mysqlVersion: string) {
  const cpu = cpus();
  return {
    cpu: `${cpu[0]?.model.trim()} (${cpu.length} logical cores)`,
    memoryGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    os: `${platform()} ${release()}`,
    node: process.version,
    mysql: mysqlVersion,
    note: 'load generator, API server and MySQL (Docker, tmpfs) on the same machine',
  };
}

function writeReports(
  options: LoadOptions,
  scenarios: Scenario[],
  results: LevelResult[],
  specs: ReturnType<typeof machine>,
  startedAt: Date,
): void {
  const stamp = startedAt.toISOString().replace(/[:.]/g, '-');
  mkdirSync(RAW, { recursive: true });
  const payload = {
    startedAt: startedAt.toISOString(),
    options,
    machine: specs,
    results,
  };
  writeFileSync(
    join(RAW, `run-${stamp}.json`),
    JSON.stringify(payload, null, 2),
  );

  const header =
    'scenario,connections,requests,rps,p50_ms,p95_ms,p99_ms,max_ms,error_rate,availability,status_codes,timeouts';
  const csv = [
    header,
    ...results.map((r) =>
      [
        r.scenario,
        r.connections,
        r.requests,
        r.rps,
        r.p50,
        r.p95,
        r.p99,
        r.max,
        r.errorRate.toFixed(4),
        r.availability.toFixed(4),
        Object.entries(r.status)
          .map(([code, count]) => `${code}:${count}`)
          .join(' '),
        r.timeouts,
      ].join(','),
    ),
  ].join('\n');
  writeFileSync(join(RAW, `run-${stamp}.csv`), csv + '\n');
  writeFileSync(join(RESULTS, 'summary.csv'), csv + '\n');
  writeFileSync(
    join(RESULTS, 'summary.json'),
    JSON.stringify(payload, null, 2) + '\n',
  );

  const byName = new Map(scenarios.map((s) => [s.name, s]));
  const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
  const lines = [
    `# Load test results`,
    '',
    `Run: ${startedAt.toISOString()} · ${options.duration} s measured per level after ${options.warmup} s warm-up · timeout ${options.timeout} s`,
    '',
    `Machine: ${specs.cpu}, ${specs.memoryGb} GB RAM, ${specs.os}, Node ${specs.node}, MySQL ${specs.mysql}. ${specs.note}.`,
    '',
    '| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|',
    ...results.map(
      (r) =>
        `| ${r.scenario} | ${r.connections} | ${r.rps} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.max} | ${pct(r.errorRate)} | ${pct(r.availability)} | ${Object.entries(
          r.status,
        )
          .map(([c, n]) => `${c}×${n}`)
          .join(
            ' ',
          )}${r.timeouts ? ` timeouts×${r.timeouts}` : ''} | ${verdict(r, byName.get(r.scenario)!)} |`,
    ),
    '',
    'Scenarios:',
    '',
    ...scenarios.map((s) => `- **${s.name}**: ${s.description}`),
    '',
  ];
  writeFileSync(join(RESULTS, 'summary.md'), lines.join('\n'));
}

async function main(): Promise<void> {
  loadTestEnv();
  const options = readOptions(process.argv.slice(2));
  const entry = join(ROOT_DIR, 'dist', 'main.js');
  if (!existsSync(entry)) {
    throw new Error(
      'dist/main.js not found: run npm run build first (npm run test:load does it)',
    );
  }

  mkdirSync(RAW, { recursive: true });
  const log = createWriteStream(join(RAW, 'server.log'));
  const server = spawn(process.execPath, [entry], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(options.port),
      THROTTLE_DISABLED: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);

  try {
    await waitForServer(options.port, server);
    const fixtures = await loadFixtures();
    const conn = await createConnection(mysqlConfig());
    const [versionRows] = await conn.query('SELECT VERSION() AS v');
    await conn.end();
    const specs = machine((versionRows as { v: string }[])[0].v);

    const allScenarios = buildScenarios(resetPoolAttendance);
    const scenarios = allScenarios.filter(
      (s) => !options.scenarios || options.scenarios.includes(s.name),
    );
    // --merge: keep the rows of the previous summary that this run does not
    // measure again (re-running one scenario keeps the others)
    const previous = join(RESULTS, 'summary.json');
    const kept: LevelResult[] =
      options.merge && existsSync(previous)
        ? (
            JSON.parse(readFileSync(previous, 'utf8')) as {
              results: LevelResult[];
            }
          ).results.filter((r) => !scenarios.some((s) => s.name === r.scenario))
        : [];
    const results: LevelResult[] = [...kept];
    const startedAt = new Date();
    console.log(
      `[load] ${scenarios.length} scenarios x levels ${options.levels.join('/')} · ` +
        `${options.duration} s + ${options.warmup} s warm-up each · ${fixtures.users.length} users, ${fixtures.pool.length} pool accounts`,
    );
    for (const scenario of scenarios) {
      for (const connections of options.levels) {
        const result = await runScenario(
          options,
          scenario,
          fixtures,
          connections,
        );
        results.push(result);
        console.log(
          `[load] ${scenario.name.padEnd(17)} ${String(connections).padStart(3)} users: ` +
            `${String(result.rps).padStart(7)} req/s  p50 ${result.p50} ms  p95 ${result.p95} ms  ` +
            `p99 ${result.p99} ms  max ${result.max} ms  errors ${(result.errorRate * 100).toFixed(2)}%  ` +
            JSON.stringify(result.status),
        );
        const order = allScenarios.map((s) => s.name);
        results.sort(
          (a, b) =>
            order.indexOf(a.scenario) - order.indexOf(b.scenario) ||
            a.connections - b.connections,
        );
        writeReports(
          options,
          allScenarios.filter((s) =>
            results.some((r) => r.scenario === s.name),
          ),
          results,
          specs,
          startedAt,
        );
      }
    }
    console.log(`[load] done: load/results/summary.md`);
  } finally {
    server.kill();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
