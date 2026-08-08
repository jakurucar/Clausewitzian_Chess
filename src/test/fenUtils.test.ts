import { describe, it, expect } from 'vitest';
import { mergeFENs, positionToFEN, getPieceValue, PIECE_VALUES } from '../utils/fenUtils';

// ─── PIECE_VALUES ─────────────────────────────────────────────────────────────

describe('PIECE_VALUES', () => {
  it('has correct values for all piece types', () => {
    expect(PIECE_VALUES.P).toBe(1);
    expect(PIECE_VALUES.N).toBe(3);
    expect(PIECE_VALUES.B).toBe(3);
    expect(PIECE_VALUES.R).toBe(5);
    expect(PIECE_VALUES.Q).toBe(9);
    expect(PIECE_VALUES.K).toBe(2);
  });
});

describe('getPieceValue', () => {
  it('returns correct cost for known piece codes', () => {
    expect(getPieceValue('wP')).toBe(1);
    expect(getPieceValue('bQ')).toBe(9);
    expect(getPieceValue('wR')).toBe(5);
  });

  it('returns 0 for unknown or empty input', () => {
    expect(getPieceValue('')).toBe(0);
    expect(getPieceValue(null as unknown as string)).toBe(0);
    expect(getPieceValue('wX')).toBe(0);
  });
});

// ─── positionToFEN ────────────────────────────────────────────────────────────

describe('positionToFEN', () => {
  it('encodes a single white king at e1', () => {
    const fen = positionToFEN({ e1: 'wK' }, 'white');
    expect(fen.startsWith('8/8/8/8/8/8/8/4K3')).toBe(true);
    expect(fen).toContain(' w ');
  });

  it('uses side-to-move b for black player', () => {
    const fen = positionToFEN({ e8: 'bK' }, 'black');
    expect(fen).toContain(' b ');
  });

  it('throws on invalid piece code format', () => {
    expect(() => positionToFEN({ e1: 'xK' })).toThrow();
  });

  it('throws on invalid piece type', () => {
    expect(() => positionToFEN({ e1: 'wX' })).toThrow();
  });

  it('encodes empty position as all-empty ranks', () => {
    const fen = positionToFEN({}, 'white');
    expect(fen.startsWith('8/8/8/8/8/8/8/8')).toBe(true);
  });
});

// ─── mergeFENs ────────────────────────────────────────────────────────────────

describe('mergeFENs', () => {
  // White king at e1 in ranks 1–2, black king at e8 in ranks 7–8
  const whiteFEN = '8/8/8/8/8/8/8/4K3 w - - 0 1';
  const blackFEN = '4k3/8/8/8/8/8/8/8 b - - 0 1';

  it('happy path — white perspective: white pieces in ranks 1–2, black in 7–8', () => {
    const merged = mergeFENs(whiteFEN, blackFEN, 'white');
    const [pos] = merged.split(' ');
    const ranks = pos.split('/');
    // Rank 8 (idx 0) should have black king
    expect(ranks[0]).toBe('4k3');
    // Rank 1 (idx 7) should have white king
    expect(ranks[7]).toBe('4K3');
    // Middle ranks should be empty
    for (let i = 2; i <= 5; i++) expect(ranks[i]).toBe('8');
  });

  it('black perspective: black pieces in ranks 7–8, white in 1–2', () => {
    const merged = mergeFENs(blackFEN, whiteFEN, 'black');
    const [pos] = merged.split(' ');
    const ranks = pos.split('/');
    // black is "myFEN" — black king in ranks 7–8 (idx 0, 1)
    expect(ranks[0]).toBe('4k3');
    // white is "theirFEN" — white king in ranks 1–2 (idx 6, 7)
    expect(ranks[7]).toBe('4K3');
  });

  it('always produces side-to-move w regardless of input FENs', () => {
    const merged = mergeFENs(whiteFEN, blackFEN, 'white');
    expect(merged).toContain(' w - - 0 1');
  });

  it('throws on invalid playerColor', () => {
    expect(() => mergeFENs(whiteFEN, blackFEN, 'red' as unknown as 'white' | 'black')).toThrow(
      /playerColor/
    );
  });

  it('throws on undefined playerColor', () => {
    expect(() => mergeFENs(whiteFEN, blackFEN, undefined as unknown as 'white' | 'black')).toThrow(
      /playerColor/
    );
  });

  it('throws when myFEN has wrong rank count', () => {
    const badFEN = '8/8/8/8/8/8/8 w - - 0 1'; // only 7 ranks
    expect(() => mergeFENs(badFEN, blackFEN, 'white')).toThrow(/ranks.*8/);
  });

  it('throws when a rank expands to != 8 squares', () => {
    const badFEN = '8/8/8/8/8/8/8/5K3 w - - 0 1'; // last rank has 9 squares
    expect(() => mergeFENs(badFEN, blackFEN, 'white')).toThrow();
  });

  it('handles all-empty ranks (both sides pass empty FEN)', () => {
    const empty = '8/8/8/8/8/8/8/8 w - - 0 1';
    const merged = mergeFENs(empty, empty, 'white');
    expect(merged).toBe('8/8/8/8/8/8/8/8 w - - 0 1');
  });

  it('throws when theirFEN rank contains invalid characters', () => {
    const bad = '8/8/8/8/8/8/8/rnbqXbnr w - - 0 1'; // 'X' is not a valid FEN piece
    const good = '8/8/8/8/8/8/8/4K3 w - - 0 1';
    expect(() => mergeFENs(good, bad, 'white')).toThrow(/invalid characters/);
  });

  it('throws when myFEN rank contains invalid characters', () => {
    const bad = '8/8/8/8/8/8/8/rnbq!bnr w - - 0 1';
    const good = '4k3/8/8/8/8/8/8/8 b - - 0 1';
    expect(() => mergeFENs(bad, good, 'white')).toThrow(/invalid characters/);
  });
});
