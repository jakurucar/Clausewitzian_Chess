/**
 * Fairy-Stockfish perft oracle.
 *
 * Spawns the Fairy-Stockfish engine and runs `go perft N` for a given FEN,
 * returning the node count. Used to cross-check ClausewitzianRules move
 * generation against an independent engine.
 *
 * Setup: place fairy-stockfish.exe at tools/fairy-stockfish.exe
 * Download from: https://github.com/fairy-stockfish/Fairy-Stockfish/releases
 * Recommended: fairy-stockfish-largeboard_x86-64-bmi2.exe (fastest on modern CPUs)
 *
 * Usage:
 *   import { perftOracle, perftOracleStandard } from './perft-oracle';
 *   const nodes = await perftOracle(fen, 3);
 *   const standard = await perftOracleStandard(fen, 3); // standard chess
 */

import { spawn } from 'child_process';
import * as readline from 'readline';
import * as path from 'path';
import * as fs from 'fs';

const ENGINE_PATH = path.resolve(__dirname, '../../tools/fairy-stockfish.exe');
const VARIANTS_INI = path.resolve(__dirname, '../variants/clausewitzian.ini');

function isEngineAvailable(): boolean {
  return fs.existsSync(ENGINE_PATH);
}

function runPerft(variant: string, fen: string, depth: number, loadIni: boolean): Promise<number> {
  return new Promise((resolve, reject) => {
    if (!isEngineAvailable()) {
      reject(
        new Error(
          `Fairy-Stockfish not found at ${ENGINE_PATH}.\n` +
            `Download from https://github.com/fairy-stockfish/Fairy-Stockfish/releases\n` +
            `and place as tools/fairy-stockfish.exe`
        )
      );
      return;
    }

    const args = loadIni ? ['load', VARIANTS_INI] : [];
    const engine = spawn(ENGINE_PATH, args);
    const rl = readline.createInterface({ input: engine.stdout });
    let nodes = -1;
    const errors: string[] = [];

    rl.on('line', (line) => {
      const m = line.match(/^Nodes searched:\s+(\d+)/i);
      if (m) nodes = parseInt(m[1], 10);
    });

    engine.stderr?.on('data', (d: Buffer) => errors.push(d.toString()));

    engine.on('close', (code) => {
      if (nodes >= 0) {
        resolve(nodes);
      } else {
        reject(
          new Error(
            `Engine exited with code ${code}, no perft result found.\n` +
              `stderr: ${errors.join('')}`
          )
        );
      }
    });

    engine.on('error', (err) => reject(err));

    // UCI handshake + perft command
    engine.stdin.write(`setoption name UCI_Variant value ${variant}\n`);
    engine.stdin.write(`position fen ${fen}\n`);
    engine.stdin.write(`go perft ${depth}\n`);
    engine.stdin.write(`quit\n`);
  });
}

/**
 * Run perft using the Clausewitzian variant definition.
 * Note: checking=false + pass=true means counts differ from standard chess.
 */
export function perftOracle(fen: string, depth: number): Promise<number> {
  return runPerft('clausewitzian', fen, depth, true);
}

/**
 * Run perft using standard chess rules.
 * Use this to cross-check ClausewitzianRules.perftNoPass() values against
 * known standard chess perft values (20, 400, 8902 at depths 1-3).
 */
export function perftOracleStandard(fen: string, depth: number): Promise<number> {
  return runPerft('chess', fen, depth, false);
}

export { isEngineAvailable };
