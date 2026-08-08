import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { isMyZone, canPlacePiece, computeBudget } = require('../../src/utils/setupUtils.js');

// Simple deterministic getPieceValue for tests
// P=1, N=3, B=3, R=5, Q=9, K=2
const VALUES: Record<string, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 2 };
function val(code: string): number {
  return VALUES[code[1]] ?? 0;
}

// ─── isMyZone ────────────────────────────────────────────────────────────────

describe('isMyZone', () => {
  describe('white zone (ranks 1–2)', () => {
    it('a1 is in white zone', () => expect(isMyZone('a1', 'white')).toBe(true));
    it('h2 is in white zone', () => expect(isMyZone('h2', 'white')).toBe(true));
    it('e1 is in white zone', () => expect(isMyZone('e1', 'white')).toBe(true));
    it('e2 is in white zone', () => expect(isMyZone('e2', 'white')).toBe(true));
  });

  describe('black zone (ranks 7–8)', () => {
    it('a8 is in black zone', () => expect(isMyZone('a8', 'black')).toBe(true));
    it('h7 is in black zone', () => expect(isMyZone('h7', 'black')).toBe(true));
    it('e8 is in black zone', () => expect(isMyZone('e8', 'black')).toBe(true));
    it('e7 is in black zone', () => expect(isMyZone('e7', 'black')).toBe(true));
  });

  describe('out of zone', () => {
    it('e3 is not in white zone', () => expect(isMyZone('e3', 'white')).toBe(false));
    it('e6 is not in white zone', () => expect(isMyZone('e6', 'white')).toBe(false));
    it('e8 is not in white zone', () => expect(isMyZone('e8', 'white')).toBe(false));
    it('e3 is not in black zone', () => expect(isMyZone('e3', 'black')).toBe(false));
    it('e1 is not in black zone', () => expect(isMyZone('e1', 'black')).toBe(false));
    it('e5 is not in black zone', () => expect(isMyZone('e5', 'black')).toBe(false));
  });
});

// ─── canPlacePiece ────────────────────────────────────────────────────────────

describe('canPlacePiece', () => {
  const maxBudget = 39; // Standard budget

  it('rejects placement outside zone', () => {
    const result = canPlacePiece('wQ', 'e5', {}, 'white', 0, maxBudget, 0, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('zone');
  });

  it('rejects placement when budget would be exceeded', () => {
    // Queen costs 9; budget already at 35, max 39 → 35 + 9 = 44 > 39
    const result = canPlacePiece('wQ', 'a1', {}, 'white', 35, maxBudget, 0, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('budget');
  });

  it('rejects placing a second king of the same color', () => {
    const pos = { e1: 'wK' };
    // Try to add a second white king on d1 (different square)
    const result = canPlacePiece('wK', 'd1', pos, 'white', val('wK'), maxBudget, 1, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('king');
  });

  it('rejects when piece count would exceed 16', () => {
    // 16 pieces already on board, trying to add a 17th
    const pos: Record<string, string> = {};
    for (let i = 0; i < 16; i++) {
      pos[`${'abcdefgh'[i % 8]}${1 + Math.floor(i / 8)}`] = 'wP';
    }
    const result = canPlacePiece('wP', 'h2', {}, 'white', 10, maxBudget, 16, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('limit');
  });

  it('allows happy-path placement of a pawn on an empty square', () => {
    const result = canPlacePiece('wP', 'a2', {}, 'white', 0, maxBudget, 0, val);
    expect(result.ok).toBe(true);
    expect(result.reason).toBeUndefined();
  });

  it('allows replacing a piece in-place (same square) without double-counting budget', () => {
    // Rook (5pt) on a1, replacing with Queen (9pt); budget is 5, max 39 → net cost 9 ≤ 39
    const pos = { a1: 'wR' };
    const result = canPlacePiece('wQ', 'a1', pos, 'white', 5, maxBudget, 1, val);
    expect(result.ok).toBe(true);
  });

  it('replace-in-place does not push piece count over limit', () => {
    // 16 pieces on board, replacing the piece on a1 — count stays 16
    const pos = { a1: 'wR' };
    const result = canPlacePiece('wQ', 'a1', pos, 'white', 5, maxBudget, 16, val);
    // Budget: 5 - 5 + 9 = 9 ≤ 39, count stays 16 — should pass
    expect(result.ok).toBe(true);
  });

  it('allows placing a king when no king exists yet', () => {
    const result = canPlacePiece('wK', 'e1', {}, 'white', 0, maxBudget, 0, val);
    expect(result.ok).toBe(true);
  });

  it('allows moving the king to the square it already occupies (replace-in-place)', () => {
    const pos = { e1: 'wK' };
    const result = canPlacePiece('wK', 'e1', pos, 'white', val('wK'), maxBudget, 1, val);
    expect(result.ok).toBe(true);
  });

  it('replacement that busts budget is still rejected', () => {
    // Knight (3pt) on a1, replacing with Queen (9pt); budget already at 36, max 39 → 36 - 3 + 9 = 42 > 39
    const pos = { a1: 'wN' };
    const result = canPlacePiece('wQ', 'a1', pos, 'white', 36, maxBudget, 4, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('budget');
  });

  it('checks zone for black player', () => {
    const result = canPlacePiece('bQ', 'e8', {}, 'black', 0, maxBudget, 0, val);
    expect(result.ok).toBe(true);
  });

  it('rejects black placement outside black zone', () => {
    const result = canPlacePiece('bQ', 'e1', {}, 'black', 0, maxBudget, 0, val);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('zone');
  });
});

// ─── computeBudget ────────────────────────────────────────────────────────────

describe('computeBudget', () => {
  it('returns zero budget and count for empty position', () => {
    const result = computeBudget({}, val);
    expect(result.budget).toBe(0);
    expect(result.pieceCount).toBe(0);
  });

  it('returns correct budget and count for a single piece', () => {
    const result = computeBudget({ e1: 'wK' }, val);
    expect(result.budget).toBe(2);
    expect(result.pieceCount).toBe(1);
  });

  it('sums budget correctly for multiple pieces', () => {
    // K=2, Q=9, R=5, P=1 → total 17
    const pos = { e1: 'wK', d1: 'wQ', a1: 'wR', a2: 'wP' };
    const result = computeBudget(pos, val);
    expect(result.budget).toBe(17);
    expect(result.pieceCount).toBe(4);
  });

  it('counts pieces correctly independent of budget', () => {
    // 6 pawns = 6 points, 6 pieces
    const pos = {
      a2: 'wP',
      b2: 'wP',
      c2: 'wP',
      d2: 'wP',
      e2: 'wP',
      f2: 'wP',
    };
    const result = computeBudget(pos, val);
    expect(result.budget).toBe(6);
    expect(result.pieceCount).toBe(6);
  });

  it('works with a custom getPieceValue that returns different values', () => {
    // Override: all pieces cost 10
    const result = computeBudget({ a1: 'wR', b1: 'wN' }, () => 10);
    expect(result.budget).toBe(20);
    expect(result.pieceCount).toBe(2);
  });
});
