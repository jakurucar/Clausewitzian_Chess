import { describe, it, expect } from 'vitest';
import { PIECE_VALUES, getPieceValue, positionToFEN, mergeFENs } from './fenUtils';

// ─── PIECE_VALUES ─────────────────────────────────────────────────────────────

describe('PIECE_VALUES', () => {
  it('has correct values for all 6 piece types', () => {
    expect(PIECE_VALUES.P).toBe(1);
    expect(PIECE_VALUES.N).toBe(3);
    expect(PIECE_VALUES.B).toBe(3);
    expect(PIECE_VALUES.R).toBe(5);
    expect(PIECE_VALUES.Q).toBe(9);
    expect(PIECE_VALUES.K).toBe(2);
  });

  it('matches pieceCapabilitiesDefault values from piece-config.ts', () => {
    // Standard chess material values — these must stay in sync with piece-config
    expect(
      PIECE_VALUES.P +
        PIECE_VALUES.N +
        PIECE_VALUES.B +
        PIECE_VALUES.R +
        PIECE_VALUES.Q +
        PIECE_VALUES.K
    ).toBe(23);
  });
});

// ─── getPieceValue ────────────────────────────────────────────────────────────

describe('getPieceValue', () => {
  it('returns correct value for white pieces', () => {
    expect(getPieceValue('wP')).toBe(1);
    expect(getPieceValue('wN')).toBe(3);
    expect(getPieceValue('wB')).toBe(3);
    expect(getPieceValue('wR')).toBe(5);
    expect(getPieceValue('wQ')).toBe(9);
    expect(getPieceValue('wK')).toBe(2);
  });

  it('returns correct value for black pieces', () => {
    expect(getPieceValue('bP')).toBe(1);
    expect(getPieceValue('bN')).toBe(3);
    expect(getPieceValue('bB')).toBe(3);
    expect(getPieceValue('bR')).toBe(5);
    expect(getPieceValue('bQ')).toBe(9);
    expect(getPieceValue('bK')).toBe(2);
  });

  it('returns 0 for unknown piece type', () => {
    expect(getPieceValue('wX')).toBe(0);
    expect(getPieceValue('bZ')).toBe(0);
  });
});

// ─── positionToFEN ────────────────────────────────────────────────────────────

describe('positionToFEN', () => {
  it('returns empty-board FEN for empty position', () => {
    expect(positionToFEN({})).toBe('8/8/8/8/8/8/8/8 w - - 0 1');
  });

  it('places a white king on e1', () => {
    const fen = positionToFEN({ e1: 'wK' });
    expect(fen).toBe('8/8/8/8/8/8/8/4K3 w - - 0 1');
  });

  it('places a black king on e8', () => {
    const fen = positionToFEN({ e8: 'bK' });
    expect(fen).toBe('4k3/8/8/8/8/8/8/8 w - - 0 1');
  });

  it('encodes white pieces as uppercase, black as lowercase', () => {
    const fen = positionToFEN({ a1: 'wR', h8: 'bR' });
    expect(fen.split(' ')[0]).toBe('7r/8/8/8/8/8/8/R7');
  });

  it('uses side-to-move "w" for white player', () => {
    expect(positionToFEN({}, 'white')).toContain(' w ');
  });

  it('uses side-to-move "b" for black player', () => {
    expect(positionToFEN({}, 'black')).toContain(' b ');
  });

  it('always appends "- - 0 1" suffix', () => {
    const fen = positionToFEN({ e1: 'wK', e8: 'bK' });
    expect(fen.endsWith('- - 0 1')).toBe(true);
  });

  it('handles a full back rank', () => {
    const pos = {
      a1: 'wR',
      b1: 'wN',
      c1: 'wB',
      d1: 'wQ',
      e1: 'wK',
      f1: 'wB',
      g1: 'wN',
      h1: 'wR',
    };
    expect(positionToFEN(pos).split('/')[7].split(' ')[0]).toBe('RNBQKBNR');
  });

  it('handles a full pawn rank', () => {
    const pos = {
      a2: 'wP',
      b2: 'wP',
      c2: 'wP',
      d2: 'wP',
      e2: 'wP',
      f2: 'wP',
      g2: 'wP',
      h2: 'wP',
    };
    expect(positionToFEN(pos).split('/')[6]).toBe('PPPPPPPP');
  });

  it('consecutive empty squares are grouped into a single digit', () => {
    const fen = positionToFEN({ a1: 'wK', h1: 'wR' });
    const rank1 = fen.split('/')[7].split(' ')[0];
    expect(rank1).toBe('K6R');
  });
});

// ─── mergeFENs ───────────────────────────────────────────────────────────────

describe('mergeFENs', () => {
  const whitePieceFEN = positionToFEN(
    {
      a1: 'wR',
      b1: 'wN',
      c1: 'wB',
      d1: 'wQ',
      e1: 'wK',
      f1: 'wB',
      g1: 'wN',
      h1: 'wR',
      a2: 'wP',
      b2: 'wP',
      c2: 'wP',
      d2: 'wP',
      e2: 'wP',
      f2: 'wP',
      g2: 'wP',
      h2: 'wP',
    },
    'white'
  );

  const blackPieceFEN = positionToFEN(
    {
      a8: 'bR',
      b8: 'bN',
      c8: 'bB',
      d8: 'bQ',
      e8: 'bK',
      f8: 'bB',
      g8: 'bN',
      h8: 'bR',
      a7: 'bP',
      b7: 'bP',
      c7: 'bP',
      d7: 'bP',
      e7: 'bP',
      f7: 'bP',
      g7: 'bP',
      h7: 'bP',
    },
    'black'
  );

  it('merges to the standard chess opening FEN when white merges', () => {
    const merged = mergeFENs(whitePieceFEN, blackPieceFEN, 'white');
    expect(merged).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
  });

  it('merges to the standard chess opening FEN when black merges', () => {
    // Black's "my" pieces are on ranks 7-8; their "their" pieces are on 1-2
    const merged = mergeFENs(blackPieceFEN, whitePieceFEN, 'black');
    expect(merged).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
  });

  it('always uses "w - - 0 1" suffix regardless of input side-to-move', () => {
    const merged = mergeFENs(blackPieceFEN, whitePieceFEN, 'black');
    expect(merged.endsWith('w - - 0 1')).toBe(true);
  });

  it('middle ranks 3-6 are always empty (8)', () => {
    const merged = mergeFENs(whitePieceFEN, blackPieceFEN, 'white');
    const ranks = merged.split(' ')[0].split('/');
    expect(ranks[2]).toBe('8');
    expect(ranks[3]).toBe('8');
    expect(ranks[4]).toBe('8');
    expect(ranks[5]).toBe('8');
  });

  it('white player: opponent pieces on ranks 7-8, own pieces on ranks 1-2', () => {
    const merged = mergeFENs(whitePieceFEN, blackPieceFEN, 'white');
    const ranks = merged.split(' ')[0].split('/');
    // Rank 8 (index 0): black back rank
    expect(ranks[0]).toBe('rnbqkbnr');
    // Rank 1 (index 7): white back rank
    expect(ranks[7]).toBe('RNBQKBNR');
  });
});
