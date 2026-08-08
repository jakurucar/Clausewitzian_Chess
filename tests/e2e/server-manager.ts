/**
 * Server lifecycle helpers shared across global-setup, global-teardown, and
 * any test file that needs to restart the server mid-suite (e.g. spectator.spec.ts).
 *
 * Design: all state is persisted in PID_FILE so functions can be called from
 * any Node process (globalSetup, globalTeardown, or a Playwright worker).
 */
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import * as os from 'os';

export const PID_FILE = path.join(os.tmpdir(), 'clausewitzian-chess-server.pid');

// Sentinel written when we attach to an already-running server rather than
// spawning our own. globalTeardown checks for this and skips the kill.
export const EXTERNAL_SERVER_SENTINEL = 'EXTERNAL';

const SERVER_READY_STDOUT = 'DC Chess Started, Listening on port';
const READY_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

// Environment variables required for E2E: pin non-determinism, disable rate
// limits and auth guards that break sequential test flows.
export const SERVER_ENV: NodeJS.ProcessEnv = {
  TEST_COLOR: 'inviter',
  VITE_TEST_VC: '0',
  NODE_ENV: 'test',
  TEST_RATE_LIMIT_DISABLE: 'true',
  TEST_TOKEN_DISABLE: 'true',
  TEST_USERNAME_DISABLE: 'true',
};

export function pollReady(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    function attempt() {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (Date.now() >= deadline) {
            reject(new Error(`Server did not become ready at ${url} within ${timeoutMs}ms`));
          } else {
            setTimeout(attempt, POLL_INTERVAL_MS);
          }
        });
    }
    attempt();
  });
}

export function spawnServer(projectRoot: string): ChildProcess {
  const server = spawn('node', ['app.js'], {
    cwd: projectRoot,
    env: { ...process.env, ...SERVER_ENV },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  fs.writeFileSync(PID_FILE, String(server.pid));
  return server;
}

export async function waitForServerReady(server: ChildProcess): Promise<void> {
  const stderrLines: string[] = [];
  server.stderr?.on('data', (chunk: Buffer) => {
    stderrLines.push(chunk.toString());
  });

  const stdoutReady = new Promise<void>((resolve, reject) => {
    let buffer = '';
    server.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      if (buffer.includes(SERVER_READY_STDOUT)) resolve();
    });
    server.on('exit', (code, signal) => {
      reject(
        new Error(
          `Server process exited (code=${code}, signal=${signal}) before becoming ready.\n` +
            `stderr:\n${stderrLines.join('')}`
        )
      );
    });
  });

  const timeout = new Promise<void>((_, reject) =>
    setTimeout(
      () => reject(new Error(`Server did not print ready message within ${READY_TIMEOUT_MS}ms`)),
      READY_TIMEOUT_MS
    )
  );

  await Promise.race([stdoutReady, timeout]);
  // Belt-and-suspenders: confirm the HTTP layer is up.
  await pollReady('http://localhost:3000', 5_000);
}

export async function stopServer(pid: number): Promise<void> {
  try {
    process.kill(pid, 'SIGTERM');
    await new Promise<void>((resolve) => {
      let attempts = 0;
      const check = setInterval(() => {
        try {
          process.kill(pid, 0); // signal 0 = existence check
          attempts++;
          if (attempts > 20) {
            try {
              process.kill(pid, 'SIGKILL');
            } catch {
              /* already gone */
            }
            clearInterval(check);
            resolve();
          }
        } catch {
          // ESRCH — process is gone
          clearInterval(check);
          resolve();
        }
      }, 100);
    });
  } catch {
    // Process already gone — not an error.
  }
}

/**
 * Kill the currently-running server (via PID_FILE) and spawn a fresh one.
 * Safe to call from any process that can write to the temp dir.
 * No-ops when the server is externally managed (EXTERNAL sentinel).
 */
export async function restartServer(projectRoot: string): Promise<void> {
  if (!fs.existsSync(PID_FILE)) return;

  const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
  if (raw === EXTERNAL_SERVER_SENTINEL) return;

  const pid = parseInt(raw, 10);
  if (!isNaN(pid)) await stopServer(pid);

  const server = spawnServer(projectRoot);
  await waitForServerReady(server);
}
