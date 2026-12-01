/* eslint-disable */
// Production entry point (npm run start:prod).
//
// UV_THREADPOOL_SIZE sizes libuv's thread pool, where bcrypt (login) runs.
// libuv reads it once, when the pool starts, so it must already be in the
// environment when the process starts: setting it from main.ts is too late.
//
// - Set in the environment (shell, systemd, PM2, Docker): main.js runs here.
// - Set only in .env: main.js runs in a child process that starts with it.
'use strict';

const { spawn } = require('child_process');
const { existsSync, readFileSync } = require('fs');
const { join } = require('path');

const main = join(__dirname, '..', 'dist', 'main.js');

function fromDotEnv() {
  const file = join(process.cwd(), '.env');
  if (!existsSync(file)) return undefined;
  const match = readFileSync(file, 'utf8').match(
    /^\s*UV_THREADPOOL_SIZE\s*=\s*["']?(\d+)["']?\s*$/m,
  );
  return match ? match[1] : undefined;
}

const size = process.env.UV_THREADPOOL_SIZE ? undefined : fromDotEnv();

if (!size) {
  require(main);
} else {
  const child = spawn(process.execPath, [main], {
    stdio: 'inherit',
    env: { ...process.env, UV_THREADPOOL_SIZE: size },
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => child.kill(signal));
  }
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 0);
  });
}
