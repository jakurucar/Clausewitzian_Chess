import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';
import * as os from 'os';

export const PID_FILE = path.join(os.tmpdir(), 'clausewitzian-chess-server.pid');

const SERVER_READY_STDOUT = 'DC Chess Started, Listening on port';
const READY_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

function pollReady(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    function attempt() {
      http.get(url, (res) => {
        res.resume(); // drain response body
        resolve();
      }).on('error', () => {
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

export default async function globalSetup(): Promise<void> {
  const projectRoot = path.resolve(__dirname, '..', '..');

  const server: ChildProcess = spawn('node', ['app.js'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      // Pin non-deterministic sources for all E2E tests
      TEST_COLOR: 'inviter',      // inviter always gets white
      VITE_TEST_VC: '0',          // friction variant index 0
      NODE_ENV: 'test',
    },
    // Pipe stdout/stderr so we can detect the "listening" message.
    // The server logs MongoDB errors to stderr; those are non-fatal —
    // the socket + static layer starts regardless.
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // Capture stderr to surface in case of startup failure, but don't fail on it.
  const stderrLines: string[] = [];
  server.stderr?.on('data', (chunk: Buffer) => {
    stderrLines.push(chunk.toString());
  });

  // Write PID so globalTeardown can kill the process.
  fs.writeFileSync(PID_FILE, String(server.pid));

  // Promise that resolves once the server prints the ready message, or
  // rejects if the process exits early.
  const stdoutReady = new Promise<void>((resolve, reject) => {
    let buffer = '';
    server.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      if (buffer.includes(SERVER_READY_STDOUT)) {
        resolve();
      }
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

  // Race: stdout signal vs. timeout, then confirm with an HTTP poll.
  const timeout = new Promise<void>((_, reject) =>
    setTimeout(
      () => reject(new Error(`Server did not print ready message within ${READY_TIMEOUT_MS}ms`)),
      READY_TIMEOUT_MS
    )
  );

  await Promise.race([stdoutReady, timeout]);

  // Belt-and-suspenders: confirm the HTTP layer is up before returning.
  await pollReady('http://localhost:3000', 5_000);
}
