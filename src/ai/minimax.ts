import type { ClausewitzianRules } from '../lib/clausewitzian-rules';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 310,
  b: 320,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluate(rules: ClausewitzianRules, color: 'w' | 'b'): number {
  const board = rules.board();
  let score = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === null) continue;
      const val = PIECE_VALUES[cell.type] ?? 0;
      score += cell.color === color ? val : -val;
    }
  }
  return score;
}

function legalMoves(rules: ClausewitzianRules) {
  return rules.moves({ verbose: true }).filter((m: any) => m.from !== undefined && m.lan !== '--');
}

function negamax(
  rules: ClausewitzianRules,
  depth: number,
  alpha: number,
  beta: number,
  color: 'w' | 'b'
): number {
  const kings = rules.getKings();
  if (kings[color] === null) return -Infinity;
  const opp = color === 'w' ? 'b' : 'w';
  if (kings[opp] === null) return Infinity;
  if (rules.game_over()) return 0;
  if (depth === 0) return evaluate(rules, color);

  const moves = legalMoves(rules);
  if (moves.length === 0) return 0;

  const maxMoves = rules.get_max_move_number();
  let best = -Infinity;
  for (const m of moves) {
    const clone = new (rules.constructor as new (fen: string) => ClausewitzianRules)(rules.fen());
    clone.set_max_move_number(maxMoves);
    clone.move({ from: m.from, to: m.to });
    const score = -negamax(clone, depth - 1, -beta, -alpha, opp);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function getBestMove(
  rules: ClausewitzianRules,
  color: 'white' | 'black',
  depth: number
): { from: string; to: string } | 'pass' {
  const internalColor: 'w' | 'b' = color === 'white' ? 'w' : 'b';
  const moves = legalMoves(rules);
  if (moves.length === 0) return 'pass';

  const opp = internalColor === 'w' ? 'b' : 'w';
  let bestMove = moves[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  const maxMoves = rules.get_max_move_number();
  for (const m of moves) {
    const clone = new (rules.constructor as new (fen: string) => ClausewitzianRules)(rules.fen());
    clone.set_max_move_number(maxMoves);
    clone.move({ from: m.from, to: m.to });
    const score = -negamax(clone, depth - 1, -beta, -alpha, opp);
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
    if (bestScore > alpha) alpha = bestScore;
    if (alpha >= beta) break;
  }

  return { from: bestMove.from, to: bestMove.to };
}
