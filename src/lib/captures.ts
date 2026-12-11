import { ClausewitzianRules } from './clausewitzian-rules';

export function buildFenSequence(moves: string[], initialFEN?: string): string[] {
  const rules = new ClausewitzianRules();
  if (initialFEN) {
    rules.load(initialFEN);
  }
  const seq = [rules.fen()];
  for (const san of moves) {
    // Move history records passes as '--' (PGN null move); the rules engine calls it 'pass'.
    const result = rules.move(san === '--' ? 'pass' : san);
    if (!result)
      console.warn(`buildFenSequence: illegal move "${san}" dropped at ply ${seq.length - 1}`);
    seq.push(rules.fen());
  }
  return seq;
}

const PIECE_UNICODE: Record<string, string> = {
  P: '♙',
  N: '♘',
  B: '♗',
  R: '♖',
  Q: '♕',
  K: '♔',
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
};

function countPieces(fen: string): Record<string, number> {
  const board = fen.split(' ')[0];
  const counts: Record<string, number> = {};
  for (const ch of board) {
    if (/[pnbrqkPNBRQK]/.test(ch)) {
      counts[ch] = (counts[ch] ?? 0) + 1;
    }
  }
  return counts;
}

export interface CaptureResult {
  white: string[];
  black: string[];
}

export function computeCaptures(fenSequence: string[]): CaptureResult {
  if (!fenSequence.length) return { white: [], black: [] };
  const initial = countPieces(fenSequence[0]);
  const current = countPieces(fenSequence[fenSequence.length - 1]);

  const white: string[] = [];
  const black: string[] = [];

  for (const [piece, initCount] of Object.entries(initial)) {
    const lost = initCount - (current[piece] ?? 0);
    for (let i = 0; i < lost; i++) {
      if (piece === piece.toUpperCase()) {
        black.push(PIECE_UNICODE[piece]);
      } else {
        white.push(PIECE_UNICODE[piece]);
      }
    }
  }

  return { white, black };
}
