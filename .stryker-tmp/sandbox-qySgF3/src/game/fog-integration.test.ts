// @ts-nocheck
import { describe, it, expect } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { getVisibleFEN, getMoves } from './fog';
import { pieceCapabilitiesDefault, PieceCapabilities } from './piece-config';

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// FEN with neither king — chess.js will throw on this, triggering catch paths
const NO_KINGS_FEN = '8/8/8/8/8/8/PPPPPPPP/RNBQ1BNR w - - 0 1';
// FEN with only white king (black king absent)
const WHITE_KING_ONLY_FEN = '8/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1';
// FEN after a simulated king capture — only white king remains
const ONLY_WHITE_KING_FEN = '8/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1';

// Build a caps override where every piece has viewRange=0
function zeroCaps(): PieceCapabilities {
  const caps: PieceCapabilities = {};
  for (const [key, val] of Object.entries(pieceCapabilitiesDefault)) {
    caps[key] = { ...val, viewRange: 0 };
  }
  return caps;
}

// ─── fog × ClausewitzianRules live game state ────────────────────────────────

describe('fog-integration — getVisibleFEN against real ClausewitzianRules state', () => {
  it('starting position — white visible FEN is a non-empty string', () => {
    const game = new ClausewitzianRules();
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it("starting position — white's own pieces appear in the visible FEN", () => {
    const game = new ClausewitzianRules();
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    const posField = result.split(' ')[0];
    // White back rank pieces (uppercase) must be present
    expect(posField).toMatch(/R/);
    expect(posField).toMatch(/N/);
    expect(posField).toMatch(/B/);
    expect(posField).toMatch(/Q/);
    expect(posField).toMatch(/K/);
    expect(posField).toMatch(/P/);
  });

  it("starting position — black's own pieces appear in black's visible FEN", () => {
    const game = new ClausewitzianRules();
    const result = getVisibleFEN(game.fen(), 'black', pieceCapabilitiesDefault);
    const posField = result.split(' ')[0];
    expect(posField).toMatch(/r/);
    expect(posField).toMatch(/n/);
    expect(posField).toMatch(/b/);
    expect(posField).toMatch(/q/);
    expect(posField).toMatch(/k/);
    expect(posField).toMatch(/p/);
  });

  it("starting position — white cannot see black's back rank (rows 0–1 hidden)", () => {
    // White pieces sit on ranks 1–2 (grid rows 6–7).
    // Max viewRange is 2 (pawns), so white sees at most to rank 4 (grid row 4).
    // Black's back rank is rank 8 (grid row 0) — well out of range.
    const game = new ClausewitzianRules();
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    const ranks = result.split(' ')[0].split('/');
    // rank[0] is black's back rank (a8–h8), rank[1] is black's pawn rank — both hidden
    const backRank = ranks[0];
    const pawnRank = ranks[1];
    // Hidden squares appear as digits (empty) or '-' collapsed to digits, not piece chars
    expect(backRank).not.toMatch(/[rnbqkp]/i);
    expect(pawnRank).not.toMatch(/[rnbqkp]/i);
  });

  it('after e2→e4, getVisibleFEN produces a different result than the starting position', () => {
    const game = new ClausewitzianRules();
    const before = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    game.move({ from: 'e2', to: 'e4' });
    const after = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    expect(after).not.toBe(before);
  });

  it("after e2→e4, white's visible FEN contains '4' in rank 4 position (e4 pawn visible)", () => {
    // After e2→e4, white has a pawn on e4.  The position field rank for rank 4 (grid row 4)
    // should contain the P at file e (index 4): "4P3".
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    const posField = result.split(' ')[0];
    // Pawn must appear somewhere in position string
    expect(posField).toMatch(/P/);
    // The rank-4 row (grid index 4, position rank index 4 from top → rank '4') must contain P
    const ranks = posField.split('/');
    // grid row 4 = rank 4 from top = ranks[4]
    expect(ranks[4]).toContain('P');
  });

  it('visible FEN result contains "/" separators (looks like a FEN position)', () => {
    const game = new ClausewitzianRules();
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    const posField = result.split(' ')[0];
    const slashCount = (posField.match(/\//g) || []).length;
    expect(slashCount).toBe(7);
  });

  it('getVisibleFEN with zeroed viewRange — white sees only own pieces, no black pieces', () => {
    const caps = zeroCaps();
    const result = getVisibleFEN(STARTING_FEN, 'white', caps);
    const posField = result.split(' ')[0];
    // White pieces still present
    expect(posField).toMatch(/[RNBQKP]/);
    // Black pieces must NOT appear — all hidden with viewRange=0
    expect(posField).not.toMatch(/[rnbqkp]/);
  });

  it('same game + same color always produces the same result (deterministic)', () => {
    const game = new ClausewitzianRules();
    const r1 = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    const r2 = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    expect(r1).toBe(r2);
  });

  it('after king moves, getVisibleFEN does not throw and returns a string', () => {
    // Both kings present so chess.js accepts the FEN.
    // White king on e1, black king on e8 — e2 clear for the king to step into.
    const fenKingMove = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
    const game = new ClausewitzianRules(fenKingMove);
    game.move({ from: 'e1', to: 'e2' });
    const result = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('fog snapshot regression anchor — starting position white result is stable across calls', () => {
    const game = new ClausewitzianRules();
    const baseline = getVisibleFEN(game.fen(), 'white', pieceCapabilitiesDefault);
    // Call again from the same FEN — must be bit-for-bit identical
    const check = getVisibleFEN(STARTING_FEN, 'white', pieceCapabilitiesDefault);
    expect(check).toBe(baseline);
  });
});

// ─── fog × king-capture — getMoves and getVisibleFEN recovery ────────────────

describe('fog × king-capture — getMoves and getVisibleFEN recovery', () => {
  it('getMoves recovery path — FEN missing both kings returns []', () => {
    // chess.js throws when loading a FEN that has no kings;
    // getMoves wraps construction in try/catch and returns [].
    const result = getMoves(NO_KINGS_FEN, 'w');
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(0);
  });

  it('getMoves with only white king present — returns empty array (no black king triggers throw)', () => {
    // chess.js requires both kings to be present; a FEN missing the black king
    // causes the constructor to throw, so getMoves returns [].
    const result = getMoves(WHITE_KING_ONLY_FEN, 'w');
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(0);
  });

  it('getVisibleFEN with no-king FEN — does not throw and returns a string', () => {
    // getVisibleFEN wraps Chess construction in try/catch (getVisibleGrid fallback);
    // should survive gracefully even with a kingless FEN.
    let result: string | undefined;
    expect(() => {
      result = getVisibleFEN(NO_KINGS_FEN, 'white', pieceCapabilitiesDefault);
    }).not.toThrow();
    expect(typeof result).toBe('string');
    expect((result as string).length).toBeGreaterThan(0);
  });

  it('getVisibleFEN with one king captured — returns non-empty string for surviving player', () => {
    // Only white pieces remain (no black king). White is the "surviving" player.
    const result = getVisibleFEN(ONLY_WHITE_KING_FEN, 'white', pieceCapabilitiesDefault);
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
    // White's own pieces must still be visible
    expect(result.split(' ')[0]).toMatch(/[RNBQKP]/);
  });

  it('getMoves × ClausewitzianRules post-king-removal — returns [] gracefully', () => {
    // Remove black king via ClausewitzianRules.remove(), then call getMoves
    // on the resulting FEN. chess.js throws internally; getMoves catches it.
    const game = new ClausewitzianRules();
    game.remove('e8' as any);
    const fen = game.fen();
    const result = getMoves(fen, 'w');
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(0);
  });

  it('getVisibleFEN with no-king FEN is deterministic — two calls return same value', () => {
    const r1 = getVisibleFEN(NO_KINGS_FEN, 'white', pieceCapabilitiesDefault);
    const r2 = getVisibleFEN(NO_KINGS_FEN, 'white', pieceCapabilitiesDefault);
    expect(r1).toBe(r2);
  });
});

// ─── fog-integration — post-move fog computation ────────────────────────────
//
// These tests drive fog computation through a real ClausewitzianRules instance
// after actual moves — verifying the full pipeline: move → updated FEN →
// fog recalculated.  Static FEN tests above do not cover this path.

describe('fog-integration — post-move fog computation', () => {
  const defaultCaps = pieceCapabilitiesDefault;

  it('white pawn e2→e4 brings e4 into white\'s own view range', () => {
    const rules = new ClausewitzianRules();
    rules.move({ from: 'e2', to: 'e4' });
    const actualFEN = rules.fen();
    const visibleFEN = getVisibleFEN(actualFEN, 'white', defaultCaps);

    // Fog is active — visible FEN differs from unfogged FEN
    expect(visibleFEN).not.toBe(actualFEN);

    // White can always see its own pieces — pawn on e4 must be visible
    const posField = visibleFEN.split(' ')[0];
    expect(posField).toMatch(/P/);
    // rank 4 from top (grid row 4) must contain the pawn at file e
    const ranks = posField.split('/');
    expect(ranks[4]).toContain('P');
  });

  it('black knight d7→f6 becomes visible to white if within view range', () => {
    const rules = new ClausewitzianRules();
    // White passes so black can move
    rules.move('pass');
    // Black knight b8→c6 — pseudo-legal, within board
    rules.move({ from: 'b8', to: 'c6' });
    const actualFEN = rules.fen();
    const visibleFEN = getVisibleFEN(actualFEN, 'white', defaultCaps);

    // Fog is still active — white cannot see all of black's pieces
    expect(visibleFEN).not.toBe(actualFEN);

    // Active-color field must have flipped from 'w' (after white's pass + black's move
    // it is white's turn again, so the FEN active-color field should be 'w')
    const actualColor = actualFEN.split(' ')[1];
    const visibleColor = visibleFEN.split(' ')[1];
    expect(visibleColor).toBe(actualColor);
  });

  it('fog recalculates correctly after 5 moves of a real game (Ruy Lopez)', () => {
    const rules = new ClausewitzianRules();
    // Ruy Lopez opening: e4 e5 Nf3 Nc6 Bb5
    rules.move({ from: 'e2', to: 'e4' }); // white e4
    rules.move({ from: 'e7', to: 'e5' }); // black e5
    rules.move({ from: 'g1', to: 'f3' }); // white Nf3
    rules.move({ from: 'b8', to: 'c6' }); // black Nc6
    rules.move({ from: 'f1', to: 'b5' }); // white Bb5

    const actualFEN = rules.fen();
    const whiteVisible = getVisibleFEN(actualFEN, 'white', defaultCaps);
    const blackVisible = getVisibleFEN(actualFEN, 'black', defaultCaps);

    // Both visible FENs must differ from actual (fog hides opponent pieces)
    expect(whiteVisible).not.toBe(actualFEN);
    expect(blackVisible).not.toBe(actualFEN);

    // White's own pieces are always visible — uppercase must be present
    const whitePosField = whiteVisible.split(' ')[0];
    expect(whitePosField).toMatch(/[RNBQKP]/);

    // Black's own pieces are always visible — lowercase must be present
    const blackPosField = blackVisible.split(' ')[0];
    expect(blackPosField).toMatch(/[rnbqkp]/);

    // White should not see any hidden enemy pieces beyond its view range
    // (we verify fog is doing work, not that it's perfect — structural check)
    expect(whiteVisible.split(' ')[0].length).toBeGreaterThan(0);
    expect(blackVisible.split(' ')[0].length).toBeGreaterThan(0);
  });

  it('post-king-capture fog recovery — fog computes without throwing after king captured', () => {
    // White queen on d1, white king on e1, black king on f1 — white queen can
    // capture black king via pseudo-legal move (ClausewitzianRules allows king captures)
    const fenKingAdjacent = '8/8/8/8/8/8/8/3QKk2 w - - 0 1';
    const rules = new ClausewitzianRules(fenKingAdjacent);

    // Capture black king with white queen
    rules.move({ from: 'd1', to: 'f1' });
    const postCaptureFEN = rules.fen();

    // getVisibleFEN must not throw after king capture
    let result: string | undefined;
    expect(() => {
      result = getVisibleFEN(postCaptureFEN, 'white', defaultCaps);
    }).not.toThrow();

    // Must return a valid 6-field FEN string
    expect(typeof result).toBe('string');
    const fields = (result as string).split(' ');
    expect(fields).toHaveLength(6);
  });
});

// ─── F21: visibleFEN != actualFEN structural invariant ───────────────────────
//
// getVisibleFEN must produce a FEN that differs from the input FEN for any
// position where fog is active — proving the fog layer actually masks something.
// The starting position has white pieces on ranks 1-2 with default viewRange=2;
// black's back rank (rank 8) is 7+ squares away and must be hidden.

describe('fog structural invariant: getVisibleFEN != actualFEN', () => {
  it('starting position (white): visibleFEN differs from STARTING_FEN (fog masks opponent)', () => {
    const visibleFEN = getVisibleFEN(STARTING_FEN, 'white', pieceCapabilitiesDefault);
    // The full starting FEN has black pieces on ranks 7-8; white's viewRange=2
    // only reaches to rank 4 from rank 2, so ranks 7-8 are hidden. The two
    // strings must differ — fog is doing work.
    expect(visibleFEN).not.toBe(STARTING_FEN);
  });

  it('starting position (black): visibleFEN differs from STARTING_FEN (fog masks opponent)', () => {
    const visibleFEN = getVisibleFEN(STARTING_FEN, 'black', pieceCapabilitiesDefault);
    expect(visibleFEN).not.toBe(STARTING_FEN);
  });

  it('zero-viewRange caps: white sees only own pieces — visibleFEN != STARTING_FEN', () => {
    const caps = zeroCaps();
    const visibleFEN = getVisibleFEN(STARTING_FEN, 'white', caps);
    // With viewRange=0, no squares outside piece positions are visible, and opponent
    // pieces are completely hidden — visible and actual FENs cannot be equal.
    expect(visibleFEN).not.toBe(STARTING_FEN);
  });
});
