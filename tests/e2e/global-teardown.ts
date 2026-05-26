import * as fs from 'fs';
import { PID_FILE, EXTERNAL_SERVER_SENTINEL, stopServer } from './server-manager';

export default async function globalTeardown(): Promise<void> {
  if (!fs.existsSync(PID_FILE)) return;

  const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
  fs.unlinkSync(PID_FILE);

  if (raw === EXTERNAL_SERVER_SENTINEL) return;

  const pid = parseInt(raw, 10);
  if (isNaN(pid)) return;

  await stopServer(pid);
}
