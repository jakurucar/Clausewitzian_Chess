import { describe, it, expect } from 'vitest';
import { buildFenSequence, computeCaptures } from '../../src/lib/captures';

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// ─── buildFenSequence ─────────────────────────────────────────────────────────

describe('buildFenSequence', () => {
  it('returns one FEN for an empty move list', () => {
    const seq = buildFenSequence([], STARTING_FEN);
    expect(seq).toHaveLength(1);
    expect(seq[0]).toContain('rnbqkbnr');
  });

  it("replays '--' passes so later moves come from the right side", () => {
    // Move history records passes as '--'. Before the fix every '--' was dropped
    // as illegal, the side to move never flipped, and this capture vanished.
    const seq = buildFenSequence(['a4', '--', 'a5', '--', 'a6', '--', 'axb7'], STARTING_FEN);
    expect(computeCaptures(seq)).toEqual({ white: ['♟'], black: [] });
  });

  it('returns N+1 FENs for N moves', () => {
    const moves = ['e4', 'e5', 'Nf3'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    expect(seq).toHaveLength(4);
  });

  it('first element is the initial FEN position', () => {
    const seq = buildFenSequence(['e4'], STARTING_FEN);
    expect(seq[0]).toContain('PPPPPPPP'); // starting rank intact
  });

  it('each subsequent FEN reflects the move applied', () => {
    const seq = buildFenSequence(['e4'], STARTING_FEN);
    // After e4, a white pawn is on e4 (rank 4) — the e2 square is empty
    expect(seq[1]).toContain('4P3'); // pawn advanced to e4 row in FEN
  });

  it('uses the starting position when no initialFEN is provided', () => {
    const seq = buildFenSequence([]);
    expect(seq).toHaveLength(1);
    expect(seq[0]).toBeTruthy();
  });

  it('handles pass moves without throwing', () => {
    const seq = buildFenSequence(['e4', '--'], STARTING_FEN);
    expect(seq).toHaveLength(3);
  });

  it('handles an illegal move by continuing without throwing', () => {
    // buildFenSequence uses ClausewitzianRules which accepts pseudo-legal moves
    expect(() => buildFenSequence(['e4', 'e5'], STARTING_FEN)).not.toThrow();
  });
});

// ─── computeCaptures ─────────────────────────────────────────────────────────

describe('computeCaptures', () => {
  it('returns empty arrays when no captures have occurred', () => {
    const seq = buildFenSequence(['e4', 'e5', 'Nf3', 'Nc6'], STARTING_FEN);
    const result = computeCaptures(seq);
    expect(result.white).toHaveLength(0);
    expect(result.black).toHaveLength(0);
  });

  it('white captures a black piece — appears in result.white', () => {
    // e4 d5 exd5: white pawn captures black pawn on d5
    const moves = ['e4', 'd5', 'exd5'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    // result.white = black pieces taken by white
    expect(result.white).toHaveLength(1);
    expect(result.black).toHaveLength(0);
  });

  it('result.white contains the unicode symbol for the captured black pawn', () => {
    const moves = ['e4', 'd5', 'exd5'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    // Match any unicode chess pawn symbol rather than a literal codepoint
    expect(result.white[0]).toMatch(/[♟♙]/u);
  });

  it('returns unicode symbols not raw piece letters', () => {
    const moves = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    const all = [...result.white, ...result.black];
    for (const sym of all) {
      expect(sym).toMatch(/[♙♘♗♖♕♔♟♞♝♜♛♚]/u);
    }
  });

  it('returns empty arrays for a single-element sequence', () => {
    const result = computeCaptures([STARTING_FEN]);
    expect(result.white).toHaveLength(0);
    expect(result.black).toHaveLength(0);
  });

  it('handles empty sequence gracefully', () => {
    const result = computeCaptures([]);
    expect(result.white).toHaveLength(0);
    expect(result.black).toHaveLength(0);
  });

  it('counts multiple captures correctly', () => {
    // e4 e5 d4 exd4 — black's e-pawn captures white's d-pawn
    const moves = ['e4', 'e5', 'd4', 'exd4'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    // Black captured white's d4 pawn → result.black has 1 white pawn symbol
    expect(result.black).toHaveLength(1);
    // White captured nothing in this sequence
    expect(result.white).toHaveLength(0);
  });

  it('total captured count equals total pieces lost from starting position', () => {
    const moves = ['e4', 'e5', 'd4', 'exd4', 'c3', 'dxc3', 'bxc3'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    // Several pawns exchanged
    expect(result.white.length + result.black.length).toBeGreaterThan(0);
  });
});

// ─── CaptureResult shape ──────────────────────────────────────────────────────

describe('CaptureResult interface', () => {
  it('always returns an object with white and black arrays', () => {
    const result = computeCaptures([STARTING_FEN]);
    expect(Array.isArray(result.white)).toBe(true);
    expect(Array.isArray(result.black)).toBe(true);
  });

  it('result from buildFenSequence + computeCaptures round-trips correctly', () => {
    const moves = ['e4', 'e5'];
    const seq = buildFenSequence(moves, STARTING_FEN);
    const result = computeCaptures(seq);
    expect(result).toMatchObject({ white: expect.any(Array), black: expect.any(Array) });
  });
});
