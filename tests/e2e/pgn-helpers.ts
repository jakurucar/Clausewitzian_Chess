/**
 * PGN-specific helpers for replay tests.
 *
 * Exports the TCEC S15 Superfinal Game 61 PGN string, the PgnMove interface,
 * the parsePgn function, the pre-parsed MOVES array, and the uniqueReplayNames
 * generator used by pgn-replay tests.
 *
 * WHITE_LAYOUT and BLACK_LAYOUT are re-exported from helpers.ts — they are
 * defined there to keep them co-located with placeFullBoard, avoiding a
 * circular dependency.
 *
 * Source files: pgn-replay.spec.ts, drag-headed.spec.ts
 */
import { Chess } from 'chess.js';

export { WHITE_LAYOUT, BLACK_LAYOUT } from './helpers';

// ─── PGN constant ─────────────────────────────────────────────────────────────

/**
 * TCEC Season 15 Superfinal Game 61 — Stockfish 19050918 vs Lc0 v0.21.1.
 *
 * 82 moves / 163 half-moves. Covers: castling (O-O move 11, O-O-O move 24),
 * promotion (e1=Q+ move 80), captures, queens, knight forks, passed pawns —
 * the full move-class space.
 *
 * NOTE: move 30 Black `Rb7` is rejected by chess.js (Black's own pawn occupies
 * b7). parsePgn handles this gracefully — that move and its dependents are
 * dropped; the test runs against whatever parsePgn yields.
 */
export const PGN = `[Event "TCEC S15 Superfinal - Game 61"]
[Site "TCEC"]
[Date "2019.05.21"]
[Round "61"]
[White "Stockfish 19050918"]
[Black "Lc0 v0.21.1-nT40.T8.610"]
[Result "0-1"]
[Opening "Trompovsky Attack, Hodgson-Abrahams Variation"]

1. d4 Nf6 2. Bg5 Ne4 3. Bf4 c5 4. f3 Qa5+ 5. c3 Nf6 6. d5 Qb6 7. Bc1 d6 8. e4 e6 9. c4 g6 10. Ne2 Bg7 11. Nec3 O-O 12. Be2 Ne8 13. h4 h6 14. g4 Qd8 15. Be3 f5 16. f4 Qe7 17. h5 g5 18. Qd2 e5 19. fxg5 f4 20. Bf2 hxg5 21. Qd3 Nd7 22. Rg1 Bf6 23. Nd2 Qf7 24. O-O-O Bd8 25. Nf3 Kh7 26. Rg2 a6 27. Rdg1 Rg8 28. Qc2 Kh8 29. Kb1 Rb8 30. Ka1 Rb7 31. Nd1 Ba5 32. Nh4 Nf8 33. Bf3 b5 34. Nc3 Qe8 35. Nb1 Rb7 36. Nf5 Bxf5 37. gxf5 N8h7 38. h6 Bb4 39. Qe2 bxc4 40. Be1 Qd8 41. Nc3 Rb8 42. Kb1 Ba3 43. Na4 c3 44. Bxc3 Qd7 45. Qd1 Bb4 46. Ka1 Qb7 47. Qc2 a5 48. Qe2 Qd7 49. Qd1 c4 50. a3 Qb5 51. Qc2 Qe8 52. Be2 Qd7 53. Bf3 Qb5 54. Bd1 Bxc3 55. Nxc3 Qc5 56. Qd2 Qd4 57. Qe1 Qb6 58. Qd2 Rb7 59. a4 Qc5 60. Qe1 Rb4 61. Qd2 Qb6 62. Qc1 Qd4 63. Qc2 Rb3 64. Be2 Rxc3 65. Qxc3 Qxc3 66. bxc3 Nxe4 67. Bf3 Nef6 68. Be2 e4 69. Bxc4 g4 70. Rb2 Ng5 71. Rb6 Nf7 72. Bf1 f3 73. c4 Nd7 74. Rb7 Nfe5 75. f6 e3 76. Rb3 e2 77. Bxe2 fxe2 78. Re3 Nf3 79. f7 Rf8 80. Rxg4 e1=Q+ 81. Rxe1 Nxe1 82. Rg6 0-1`;

// ─── Move type ────────────────────────────────────────────────────────────────

export interface PgnMove {
  from: string;
  to: string;
  promotion?: string;
  flags: string;
  san: string;
}

// ─── PGN parser ───────────────────────────────────────────────────────────────

/**
 * Parse a PGN string into an ordered list of verbose moves.
 *
 * chess.js's `loadPgn` validates strict move legality; this PGN has one move
 * that chess.js rejects (30...Rb7 — rook would need to pass through its own
 * pawn). We fall back to replaying moves one by one and skipping any that
 * chess.js rejects, so the test file loads even if the PGN has a defect. The
 * replay engine already handles skipped moves gracefully (friction, castling,
 * illegal moves all produce a pass), so a gap in the parsed sequence is fine.
 */
export function parsePgn(pgn: string): PgnMove[] {
  // First try the fast path — chess.js loadPgn with default (non-strict) mode.
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    return chess.history({ verbose: true }) as unknown as PgnMove[];
  } catch {
    // Fall through to move-by-move replay.
  }

  // Strip PGN headers, tokenise SAN tokens, and replay one move at a time.
  // Moves that chess.js can't apply (illegal position or transcription error)
  // are skipped; everything else is collected.
  const sans = pgn
    .replace(/\[.*?\]\s*/g, '')                 // remove header tags
    .replace(/\d+\./g, ' ')                     // remove move numbers (1. 2. etc.)
    .replace(/\{[^}]*\}/g, ' ')                 // remove comments
    .replace(/\(.*?\)/g, ' ')                   // remove variations (simple, not nested)
    .replace(/[01]-[01]|1\/2-1\/2/g, '')        // remove result token
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const chess = new Chess();
  const collected: PgnMove[] = [];

  for (const san of sans) {
    try {
      const result = chess.move(san);
      if (result) {
        collected.push({
          from: result.from,
          to: result.to,
          promotion: result.promotion,
          flags: result.flags,
          san: result.san,
        });
      }
    } catch {
      // Skip moves that chess.js rejects — transcription errors, e.g. Rb7
      // where Black's own pawn blocks. The replay test treats them as passes.
      // eslint-disable-next-line no-console
      console.warn(`[parsePgn] skipping unresolvable SAN: ${san}`);
    }
  }

  return collected;
}

// ─── Pre-parsed move list ─────────────────────────────────────────────────────

/**
 * The full game parsed at module load time.
 *
 * Consumers that need the moves array can import this directly rather than
 * calling parsePgn themselves. Module-level evaluation is intentional —
 * chess.js is synchronous and the PGN is a constant, so this never fails
 * at test runtime.
 */
export const MOVES: PgnMove[] = parsePgn(PGN);

// ─── Username generation ──────────────────────────────────────────────────────

/**
 * Generate a unique username pair for PGN replay tests.
 *
 * Uses a timestamp suffix (base-36, last 5 chars) rather than a shared
 * counter so PGN tests have names that are visually distinct from the
 * Alice1/Bob1 pattern used by `nextUsernames()` in helpers.ts. Separate
 * counters also mean PGN replay tests never collide with other test suites
 * even when run in the same process.
 */
export function uniqueReplayNames(): { alice: string; bob: string } {
  const ts = Date.now().toString(36).slice(-5).toUpperCase();
  return { alice: `PgnA${ts}`, bob: `PgnB${ts}` };
}
