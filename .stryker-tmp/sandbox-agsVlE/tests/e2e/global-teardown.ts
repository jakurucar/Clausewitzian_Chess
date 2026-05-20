// @ts-nocheck
import * as fs from 'fs';
import { PID_FILE, EXTERNAL_SERVER_SENTINEL } from './global-setup';

export default async function globalTeardown(): Promise<void> {
  if (!fs.existsSync(PID_FILE)) {
    // Nothing to clean up — setup may have failed before writing the PID.
    return;
  }

  const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
  fs.unlinkSync(PID_FILE);

  // Attached to an externally-managed server — don't kill it.
  if (raw === EXTERNAL_SERVER_SENTINEL) return;

  const pid = parseInt(raw, 10);
  if (isNaN(pid)) return;

  try {
    process.kill(pid, 'SIGTERM');
    // Give the process a moment to exit cleanly; if it doesn't, force-kill it.
    await new Promise<void>((resolve) => {
      let attempts = 0;
      const check = setInterval(() => {
        try {
          // signal 0 checks existence without sending a signal
          process.kill(pid, 0);
          attempts++;
          if (attempts > 20) {
            // Still alive after ~2 seconds — escalate.
            try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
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
