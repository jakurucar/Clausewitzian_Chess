import { describe, it, expect, beforeEach } from 'vitest';
import {
  getNextFP,
  getFrictionPieceByVal,
  setCurrentFrictionPiece,
  getCurrentFrictionPiece,
  setNextFrictionPiece,
  getNextFrictionPiece,
  isFrictionBlocked,
  FrictionPieceValue,
} from './friction';
import { PieceCapabilities } from './piece-config';

const VALID_FP_VALUES: FrictionPieceValue[] = ['Pawn', 'Rook', 'Bishop', 'Knight', 'Queen', 'King'];

function mockGame(piece: { type: string; color: string } | null) {
  return { get: (_sq: string) => piece };
}

// Custom PieceCapabilities with friction:true for all pieces
const capsWithFriction: PieceCapabilities = {
  P: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  N: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  B: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  R: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  Q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  K: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
  p: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  n: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  b: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  r: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  k: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
};

// Custom caps with friction:false on Rook (immune)
const capsRookImmune: PieceCapabilities = {
  ...capsWithFriction,
  R: { ...capsWithFriction['R'], friction: false },
  r: { ...capsWithFriction['r'], friction: false },
};

// ─── getNextFP ───────────────────────────────────────────────────────────────

describe('getNextFP', () => {
  it('always returns one of the 6 valid FrictionPieceValues', () => {
    for (let i = 0; i < 20; i++) {
      expect(VALID_FP_VALUES).toContain(getNextFP());
    }
  });

  it('returns a string value like "Pawn", not a key like "p"', () => {
    const keys = ['p', 'r', 'b', 'n', 'q', 'k'];
    for (let i = 0; i < 20; i++) {
      expect(keys).not.toContain(getNextFP());
    }
  });

  it('over 100 calls, all 6 piece names appear at least once', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      seen.add(getNextFP());
    }
    for (const val of VALID_FP_VALUES) {
      expect(seen.has(val), `Expected "${val}" to appear in 100 calls`).toBe(true);
    }
  });
});

// ─── getFrictionPieceByVal ────────────────────────────────────────────────────

describe('getFrictionPieceByVal', () => {
  it('"Pawn" → "p"', () => {
    expect(getFrictionPieceByVal('Pawn')).toBe('p');
  });

  it('"Rook" → "r"', () => {
    expect(getFrictionPieceByVal('Rook')).toBe('r');
  });

  it('"Bishop" → "b"', () => {
    expect(getFrictionPieceByVal('Bishop')).toBe('b');
  });

  it('"Knight" → "n"', () => {
    expect(getFrictionPieceByVal('Knight')).toBe('n');
  });

  it('"Queen" → "q"', () => {
    expect(getFrictionPieceByVal('Queen')).toBe('q');
  });

  it('"King" → "k"', () => {
    expect(getFrictionPieceByVal('King')).toBe('k');
  });
});

// ─── setCurrentFrictionPiece / getCurrentFrictionPiece ───────────────────────

describe('setCurrentFrictionPiece / getCurrentFrictionPiece', () => {
  it('setting explicit value: getCurrentFrictionPiece() returns it', () => {
    setCurrentFrictionPiece('Queen');
    expect(getCurrentFrictionPiece()).toBe('Queen');
  });

  it('setting null: getCurrentFrictionPiece() returns one of the 6 valid values', () => {
    setCurrentFrictionPiece(null);
    expect(VALID_FP_VALUES).toContain(getCurrentFrictionPiece());
  });

  it('setting undefined (no arg): getCurrentFrictionPiece() returns one of the 6 valid values', () => {
    setCurrentFrictionPiece(undefined);
    expect(VALID_FP_VALUES).toContain(getCurrentFrictionPiece());
  });

  it('setCurrentFrictionPiece(nextValue) then setNextFrictionPiece() — current holds the old next value', () => {
    setNextFrictionPiece('Knight');
    const savedNext = getNextFrictionPiece();
    setCurrentFrictionPiece(savedNext);
    expect(getCurrentFrictionPiece()).toBe('Knight');
  });
});

// ─── setNextFrictionPiece / getNextFrictionPiece ─────────────────────────────

describe('setNextFrictionPiece / getNextFrictionPiece', () => {
  it('setting explicit value: getNextFrictionPiece() returns it', () => {
    setNextFrictionPiece('Bishop');
    expect(getNextFrictionPiece()).toBe('Bishop');
  });

  it('setting null: getNextFrictionPiece() returns one of the 6 valid values', () => {
    setNextFrictionPiece(null);
    expect(VALID_FP_VALUES).toContain(getNextFrictionPiece());
  });
});

// ─── isFrictionBlocked ────────────────────────────────────────────────────────

describe('isFrictionBlocked', () => {
  beforeEach(() => {
    setCurrentFrictionPiece('Rook');
  });

  it('white rook, current friction "Rook", friction:true → returns true (blocked)', () => {
    const game = mockGame({ type: 'r', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(true);
  });

  it('white rook, current friction "Rook", friction:false (custom caps) → returns false (immune)', () => {
    const game = mockGame({ type: 'r', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsRookImmune, game)).toBe(false);
  });

  it('white pawn, current friction "Rook" → returns false (type mismatch)', () => {
    const game = mockGame({ type: 'p', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
  });

  it('black rook, current friction "Rook", friction:true → returns true', () => {
    const game = mockGame({ type: 'r', color: 'b' });
    expect(isFrictionBlocked('e5', 'black', capsWithFriction, game)).toBe(true);
  });

  it('black pawn, current friction "Pawn", friction:true → returns true', () => {
    setCurrentFrictionPiece('Pawn');
    const game = mockGame({ type: 'p', color: 'b' });
    expect(isFrictionBlocked('e5', 'black', capsWithFriction, game)).toBe(true);
  });

  it('no piece at source (game.get returns null) → returns false', () => {
    const game = mockGame(null);
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
  });

  it('current friction "Queen", piece is bishop → returns false', () => {
    setCurrentFrictionPiece('Queen');
    const game = mockGame({ type: 'b', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
  });
});
