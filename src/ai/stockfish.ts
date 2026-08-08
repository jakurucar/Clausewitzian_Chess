import { spawn, ChildProcess } from 'child_process';
import { Readable, Writable } from 'stream';
import * as path from 'path';
import * as fs from 'fs';

type MoveResult = { from: string; to: string; promotion?: string } | 'pass' | null;

interface StockfishProc {
  stdin: Writable;
  stdout: Readable;
  kill(): boolean;
  on(event: string, cb: (...args: unknown[]) => void): ChildProcess;
}

let proc: StockfishProc | null = null;
let warnedMissing = false;
let buffer = '';

function resolveBinaryPath(): string {
  let p = process.env.FAIRY_STOCKFISH_PATH || path.join(__dirname, '../../tools/fairy-stockfish');
  // Append .exe on Windows if no extension present
  if (process.platform === 'win32' && path.extname(p) === '') {
    p += '.exe';
  }
  return p;
}

function killProc(): void {
  if (proc) {
    try {
      proc.kill();
    } catch {
      /* already dead */
    }
    proc = null;
  }
  buffer = '';
}

function waitForLine(keyword: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const current = proc;
    if (!current) {
      reject(new Error('no process'));
      return;
    }

    const timer = setTimeout(() => {
      current.stdout.off('data', onData);
      killProc();
      reject(new Error(`timeout waiting for "${keyword}"`));
    }, timeoutMs);

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.includes(keyword)) {
          clearTimeout(timer);
          current.stdout.off('data', onData);
          resolve(line.trim());
          return;
        }
      }
    };

    current.stdout.on('data', onData);
  });
}

async function spawnAndHandshake(): Promise<boolean> {
  const binPath = resolveBinaryPath();
  if (!fs.existsSync(binPath)) {
    if (!warnedMissing) {
      console.warn(`[stockfish] binary not found at ${binPath} — Hard tier disabled`);
      warnedMissing = true;
    }
    return false;
  }

  const child = spawn(binPath, [], { stdio: ['pipe', 'pipe', 'ignore'] });
  proc = child as unknown as StockfishProc;
  buffer = '';

  child.on('error', () => {
    killProc();
  });
  child.on('exit', () => {
    proc = null;
    buffer = '';
  });

  try {
    child.stdin!.write('uci\n');
    await waitForLine('uciok', 5000);
    child.stdin!.write('isready\n');
    await waitForLine('readyok', 5000);
    return true;
  } catch {
    killProc();
    return false;
  }
}

function parseUci(uci: string): MoveResult {
  if (uci === '0000' || uci === '(none)') return 'pass';
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci[4] : undefined;
  return promotion ? { from, to, promotion } : { from, to };
}

export async function getStockfishMove(fen: string, timeMs: number): Promise<MoveResult> {
  if (!proc) {
    const ok = await spawnAndHandshake();
    if (!ok) return null;
  }

  try {
    proc!.stdin.write(`position fen ${fen}\n`);
    proc!.stdin.write(`go movetime ${timeMs}\n`);

    const line = await waitForLine('bestmove', 3000);
    // line: "bestmove e2e4 ponder ..."
    const parts = line.split(' ');
    const idx = parts.indexOf('bestmove');
    if (idx === -1 || !parts[idx + 1]) return null;
    return parseUci(parts[idx + 1]);
  } catch {
    killProc();
    return null;
  }
}

export function closeStockfish(): void {
  killProc();
}

export function isStockfishAvailable(): boolean {
  return fs.existsSync(resolveBinaryPath());
}
