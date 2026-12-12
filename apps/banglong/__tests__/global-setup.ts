import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/**
 * The API tests call a running server.
 *
 * When TEST_BASE_URL is set, or something already answers on the default
 * address (for example `npm run dev` in another terminal), the tests use that
 * server. Otherwise this starts the built app with `next start` for the
 * duration of the run and stops it afterwards. That needs `next build` to
 * have run first (turbo's `test` task depends on `build`) and a database the
 * app can reach (POSTGRES_PRISMA_URL).
 */
const baseURL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const START_TIMEOUT_MS = 60_000;

async function isUp(): Promise<boolean> {
  try {
    await fetch(baseURL, { signal: AbortSignal.timeout(5_000) });
    return true;
  } catch {
    return false;
  }
}

export default async function setup() {
  if (process.env.TEST_BASE_URL || (await isUp())) {
    return;
  }

  const appDir = fileURLToPath(new URL('..', import.meta.url));
  const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
  const port = new URL(baseURL).port || '3000';

  const server = spawn(process.execPath, [nextBin, 'start', '--port', port], {
    cwd: appDir,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  const collect = (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-4000);
  };
  server.stdout.on('data', collect);
  server.stderr.on('data', collect);

  let exited = false;
  server.once('exit', () => {
    exited = true;
  });

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await isUp())) {
    if (exited || Date.now() > deadline) {
      server.kill();
      throw new Error(
        `Could not start the app for the API tests (${
          exited ? '`next start` exited' : 'timed out waiting for it'
        }). Run \`next build\` first and check the database settings.\n${output}`
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return async () => {
    if (exited) {
      return;
    }
    const closed = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await closed;
  };
}
