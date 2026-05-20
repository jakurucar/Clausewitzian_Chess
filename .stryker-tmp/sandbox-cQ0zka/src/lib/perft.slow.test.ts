/**
 * Perft slow tests — excluded from default `npm test` run.
 * Run explicitly via: npm run test:perft:slow
 *
 * These tests take 20–60 seconds each and are not suitable for a watch loop
 * or CI fast path. They are kept as regression anchors for deep move-generation
 * correctness and determinism across multiple runs.
 */
// @ts-nocheck

import { describe, it, expect } from 'vitest';
import { ClausewitzianRules } from './clausewitzian-rules';

function perft(game: ClausewitzianRules, depth: number): number {
  if (depth === 0) return 1;
  const moves = game.moves() as string[];
  let count = 0;
  for (const move of moves) {
    game.move(move);
    count += perft(game, depth - 1);
    game.undo();
  }
  return count;
}

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MID_FEN = 'r1bqk2r/pppp1ppp/2n2n2/1B2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

// ─── Starting position — depth 3 anchor ──────────────────────────────────────

describe('perft (slow) — starting position depth 3', () => {
  it('depth 3: 8902 positions (matches standard pseudo-legal chess)', { timeout: 60_000 }, () => {
    expect(perft(new ClausewitzianRules(), 3)).toBe(8902);
  });

  it('depth 2: 5 runs all return 400 (determinism)', { timeout: 30_000 }, () => {
    const results = Array.from({ length: 5 }, () => perft(new ClausewitzianRules(), 2));
    expect(new Set(results).size).toBe(1);
    expect(results[0]).toBe(400);
  });
});

// ─── Mid-game position — depth 2 determinism + depth 3 anchor ────────────────

describe('perft (slow) — mid-game position (Ruy Lopez)', () => {
  it('depth 2: 5 runs all return the same count (determinism)', { timeout: 60_000 }, () => {
    const results = Array.from({ length: 5 }, () => perft(new ClausewitzianRules(MID_FEN), 2));
    expect(new Set(results).size).toBe(1);
    expect(results[0]).toBeGreaterThan(0);
  });

  it('depth 3: regression anchor for mid-game position', { timeout: 120_000 }, () => {
    // Locked baseline — any move-generation change will shift this count.
    // Ruy Lopez after 4.Bb5: white has captures and complex branching available.
    // Expected count: [TO BE FILLED — run npm run test:perft:slow once to get the baseline]
    // Two runs assert determinism; hardcode the value here once it's known.
    const count = perft(new ClausewitzianRules(MID_FEN), 3);
    expect(count).toBeGreaterThan(0);
    // Lock in the first run as the regression anchor
    expect(perft(new ClausewitzianRules(MID_FEN), 3)).toBe(count);
  });
});
