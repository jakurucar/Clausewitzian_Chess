import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import {
  PID_FILE,
  EXTERNAL_SERVER_SENTINEL,
  pollReady,
  spawnServer,
  waitForServerReady,
} from './server-manager';

export { PID_FILE, EXTERNAL_SERVER_SENTINEL };

export default async function globalSetup(): Promise<void> {
  const projectRoot = path.resolve(__dirname, '..', '..');

  // If a server is already listening on 3000, attach rather than spawning a
  // second one (EADDRINUSE). This is the normal "npm run dev" path.
  const alreadyUp = await pollReady('http://localhost:3000', 1_000)
    .then(() => true)
    .catch(() => false);
  if (alreadyUp) {
    fs.writeFileSync(PID_FILE, EXTERNAL_SERVER_SENTINEL);
    console.log('[global-setup] Attached to existing server on :3000');
    // Clear stale in-memory state from previous runs (silently skipped if the
    // server wasn't started with NODE_ENV=test).
    await new Promise<void>((resolve) => {
      http
        .get('http://localhost:3000/__test/reset', (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => resolve());
    });
    return;
  }

  const server = spawnServer(projectRoot);
  await waitForServerReady(server);
}
