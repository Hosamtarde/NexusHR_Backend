/**
 * Logs in once as every demo user of scripts/seed-demo.js, so the normal login
 * flow creates or links their Rocket.Chat accounts (and opens their room with
 * the chatbot). Needs the backend running locally with Rocket.Chat set up.
 *
 *   node scripts/link-demo-chat-accounts.js [http://127.0.0.1:3000]
 *
 * Prints one line per user. Never prints passwords or tokens. Refuses any
 * address that is not this machine.
 */
const { BASE_SEED_PASSWORDS, PEOPLE } = require('./demo-people');

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const TIMEOUT_MS = 30000;
// POST /auth/login allows 5 attempts a minute per address; there are more
// demo users than that, so a 429 waits for the window and tries again once.
const DEFAULT_WAIT_S = 60;

function backendUrl() {
  const raw = process.argv[2] || 'http://127.0.0.1:3000';
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`not a valid URL: ${raw}`);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('the URL must start with http:// or https://');
  }
  if (!LOCAL_HOSTS.includes(url.hostname)) {
    throw new Error('this script only runs against a local backend');
  }
  return url.origin;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function login(base, email, password, retried = false) {
  try {
    const response = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json().catch(() => null);
    if (response.status === 429 && !retried) {
      const wait = Number(response.headers.get('retry-after')) || DEFAULT_WAIT_S;
      console.log(`  (login limit reached, waiting ${wait} s)`);
      await sleep((wait + 1) * 1000);
      return login(base, email, password, true);
    }
    if (!response.ok) return `failed (HTTP ${response.status})`;
    // Only says whether a chat session came back; the token is not printed.
    return body?.data?.chat ? 'ok' : 'ok, but no chat account (is Rocket.Chat set up?)';
  } catch (error) {
    return `failed (${error.name === 'TimeoutError' ? 'timeout' : 'backend not reachable'})`;
  }
}

async function main() {
  const base = backendUrl();
  let failures = 0;
  for (const person of PEOPLE) {
    const password = person.password ?? BASE_SEED_PASSWORDS[person.email];
    const result = password
      ? await login(base, person.email, password)
      : 'failed (no known password)';
    if (result.startsWith('failed')) failures += 1;
    console.log(`  ${person.email.padEnd(22)} ${result}`);
  }
  if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Linking demo chat accounts failed: ${error.message}`);
  process.exit(1);
});
