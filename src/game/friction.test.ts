import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getNextFP,
  getFrictionPieceByVal,
  setCurrentFrictionPiece,
  getCurrentFrictionPiece,
  setNextFrictionPiece,
  getNextFrictionPiece,
  isFrictionBlocked,
  resetFriction,
  setFrictionRandom,
  resetFrictionRandom,
  createFrictionState,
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
  it('returns false when pieceCapabilities is missing the piece entry (null guard line 73)', () => {
    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Rook');
    const partialCaps = { ...capsWithFriction } as Partial<typeof capsWithFriction> & Record<string, unknown>;
    delete (partialCaps as Record<string, unknown>)['R'];
    // White rook: sourceType = 'R', caps['R'] is undefined → fpCap falsy → returns false
    const game = mockGame({ type: 'r', color: 'w' });
    expect(fs.isFrictionBlocked('e4', 'white', partialCaps as Parameters<typeof fs.isFrictionBlocked>[2], game)).toBe(false);
  });
});

// ─── resetFriction ────────────────────────────────────────────────────────────

describe('resetFriction', () => {
  afterEach(() => {
    resetFriction();
  });

  it('clears both current and next friction piece back to "Pawn"', () => {
    setCurrentFrictionPiece('Knight');
    setNextFrictionPiece('Queen');
    expect(getCurrentFrictionPiece()).toBe('Knight');
    expect(getNextFrictionPiece()).toBe('Queen');

    resetFriction();
    expect(getCurrentFrictionPiece()).toBe('Pawn');
    expect(getNextFrictionPiece()).toBe('Pawn');
  });

  it('after resetFriction, isFrictionBlocked treats current piece as "Pawn"', () => {
    setCurrentFrictionPiece('Rook');
    resetFriction();
    // Now currentFrictionPiece is 'Pawn' — only pawns are blocked.
    const pawn = mockGame({ type: 'p', color: 'w' });
    const rook = mockGame({ type: 'r', color: 'w' });
    expect(isFrictionBlocked('e2', 'white', capsWithFriction, pawn)).toBe(true);
    expect(isFrictionBlocked('e2', 'white', capsWithFriction, rook)).toBe(false);
  });

  it('is idempotent — calling twice yields the same state as calling once', () => {
    setCurrentFrictionPiece('King');
    setNextFrictionPiece('Bishop');
    resetFriction();
    const c1 = getCurrentFrictionPiece();
    const n1 = getNextFrictionPiece();
    resetFriction();
    expect(getCurrentFrictionPiece()).toBe(c1);
    expect(getNextFrictionPiece()).toBe(n1);
  });

  it('resets correctly mid-game (after multiple set cycles), not just at game start', () => {
    // Simulate a few turns of friction advancement.
    setCurrentFrictionPiece('Queen');
    setNextFrictionPiece('Rook');
    setCurrentFrictionPiece(getNextFrictionPiece()); // advance
    setNextFrictionPiece('Bishop');
    expect(getCurrentFrictionPiece()).toBe('Rook');
    expect(getNextFrictionPiece()).toBe('Bishop');

    resetFriction();
    expect(getCurrentFrictionPiece()).toBe('Pawn');
    expect(getNextFrictionPiece()).toBe('Pawn');
  });
});

// ─── _frictionRandom override (deterministic getNextFP) ───────────────────────

describe('getNextFP with _frictionRandom override (deterministic)', () => {
  afterEach(() => {
    resetFrictionRandom();
  });

  it('_frictionRandom = () => 0 → always returns "Pawn" (first index)', () => {
    setFrictionRandom(() => 0);
    for (let i = 0; i < 10; i++) {
      expect(getNextFP()).toBe('Pawn');
    }
  });

  it('_frictionRandom = () => 0.99 → always returns "King" (last index)', () => {
    setFrictionRandom(() => 0.99);
    for (let i = 0; i < 10; i++) {
      expect(getNextFP()).toBe('King');
    }
  });

  it('_frictionRandom = () => 1.0 boundary → still returns a valid value (no undefined)', () => {
    // Math.floor(1.0 * 6) === 6 (out of range). getNextFP clamps to index 5.
    setFrictionRandom(() => 1.0);
    const result = getNextFP();
    expect(result).toBeDefined();
    expect(VALID_FP_VALUES).toContain(result);
    expect(result).toBe('King');
  });

  it('each of the 6 indices maps to the expected FrictionPieceValue', () => {
    // Object.keys preserves insertion order on string keys in modern JS engines.
    // chessPieces order in friction.ts: p, r, b, n, q, k.
    const expected: [number, FrictionPieceValue][] = [
      [0, 'Pawn'],
      [1, 'Rook'],
      [2, 'Bishop'],
      [3, 'Knight'],
      [4, 'Queen'],
      [5, 'King'],
    ];

    for (const [idx, name] of expected) {
      // Center the random value inside the bucket so Math.floor(rand * 6) === idx.
      const rand = (idx + 0.5) / 6;
      setFrictionRandom(() => rand);
      expect(getNextFP()).toBe(name);
    }
  });

  it('after resetFrictionRandom, getNextFP returns to non-deterministic behavior', () => {
    setFrictionRandom(() => 0);
    expect(getNextFP()).toBe('Pawn');
    resetFrictionRandom();
    // Can't deterministically assert what Math.random returns, but it must be a valid value.
    expect(VALID_FP_VALUES).toContain(getNextFP());
  });

  it('setCurrentFrictionPiece(null) with overridden random uses the overridden value', () => {
    setFrictionRandom(() => 0); // always Pawn
    setCurrentFrictionPiece(null);
    expect(getCurrentFrictionPiece()).toBe('Pawn');

    setFrictionRandom(() => 0.99); // always King
    setCurrentFrictionPiece(null);
    expect(getCurrentFrictionPiece()).toBe('King');
  });

  it('setNextFrictionPiece(null) with overridden random uses the overridden value', () => {
    setFrictionRandom(() => (3 + 0.5) / 6); // Knight bucket
    setNextFrictionPiece(null);
    expect(getNextFrictionPiece()).toBe('Knight');
  });
});

// ─── isFrictionBlocked × piece-type × friction-flag (deterministic) ──────────

describe('isFrictionBlocked across all 6 piece types', () => {
  afterEach(() => {
    resetFriction();
  });

  const types: { type: string; fpName: FrictionPieceValue }[] = [
    { type: 'p', fpName: 'Pawn' },
    { type: 'r', fpName: 'Rook' },
    { type: 'b', fpName: 'Bishop' },
    { type: 'n', fpName: 'Knight' },
    { type: 'q', fpName: 'Queen' },
    { type: 'k', fpName: 'King' },
  ];

  for (const { type, fpName } of types) {
    it(`${fpName}: friction=true → blocked when matching friction piece`, () => {
      setCurrentFrictionPiece(fpName);
      const whiteGame = mockGame({ type, color: 'w' });
      const blackGame = mockGame({ type, color: 'b' });
      expect(isFrictionBlocked('e4', 'white', capsWithFriction, whiteGame)).toBe(true);
      expect(isFrictionBlocked('e5', 'black', capsWithFriction, blackGame)).toBe(true);
    });

    it(`${fpName}: friction=false → never blocked, even when matching friction piece`, () => {
      setCurrentFrictionPiece(fpName);
      // Build caps where this type is jam-immune (friction:false).
      const upper = type.toUpperCase();
      const immuneCaps: PieceCapabilities = {
        ...capsWithFriction,
        [upper]: { ...capsWithFriction[upper], friction: false },
        [type]: { ...capsWithFriction[type], friction: false },
      };
      const whiteGame = mockGame({ type, color: 'w' });
      const blackGame = mockGame({ type, color: 'b' });
      expect(isFrictionBlocked('e4', 'white', immuneCaps, whiteGame)).toBe(false);
      expect(isFrictionBlocked('e5', 'black', immuneCaps, blackGame)).toBe(false);
    });
  }

  it('friction piece mismatch — never blocked, regardless of caps', () => {
    setCurrentFrictionPiece('Queen');
    // Rook is friction=true in caps, but current friction piece is Queen.
    const rookGame = mockGame({ type: 'r', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, rookGame)).toBe(false);
  });
});

// ─── Friction caps asymmetry (white vs black) ─────────────────────────────────
//
// The current isFrictionBlocked implementation looks up caps via
// `sourceType.toUpperCase()`. This means a BLACK piece always reads from the
// UPPERCASE (white) capability entry, ignoring its own lowercase entry. The
// tests below pin this behaviour so any future fix or regression is loud.

describe('isFrictionBlocked caps asymmetry (white/black)', () => {
  afterEach(() => {
    resetFriction();
  });

  it('asymmetric caps — uppercase R friction:true, lowercase r friction:false → BOTH colors blocked (caps lookup uses uppercase only)', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction['R'], friction: true },
      r: { ...capsWithFriction['r'], friction: false },
    };
    const whiteRook = mockGame({ type: 'r', color: 'w' });
    const blackRook = mockGame({ type: 'r', color: 'b' });

    // White reads R (friction:true) → blocked.
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteRook)).toBe(true);
    // Black ALSO reads R (friction:true) because lookup is sourceType.toUpperCase().
    // This documents the asymmetry bug noted in ADV-D1 / test-gap-list lines 69-70.
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(true);
  });

  it('asymmetric caps — uppercase R friction:false, lowercase r friction:true → NEITHER color blocked', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction['R'], friction: false },
      r: { ...capsWithFriction['r'], friction: true },
    };
    const whiteRook = mockGame({ type: 'r', color: 'w' });
    const blackRook = mockGame({ type: 'r', color: 'b' });

    // Both colors read R (friction:false) — neither blocked. The lowercase
    // override is silently ignored. This is the silent-bug surface.
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteRook)).toBe(false);
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(false);
  });

  it('symmetric caps — friction is uniform for both colors (sanity)', () => {
    setCurrentFrictionPiece('Pawn');
    const whitePawn = mockGame({ type: 'p', color: 'w' });
    const blackPawn = mockGame({ type: 'p', color: 'b' });
    expect(isFrictionBlocked('e2', 'white', capsWithFriction, whitePawn)).toBe(true);
    expect(isFrictionBlocked('e7', 'black', capsWithFriction, blackPawn)).toBe(true);
  });
});

// ─── Friction × rectify interaction (gate behaviour) ──────────────────────────
//
// Friction itself doesn't call rectify. Play.jsx is the integration point: it
// checks isFrictionBlocked first, then triggers rectifyIllegalMoves if blocked.
// These tests pin the GATE behaviour: when the friction check would block a
// move, the consumer must invoke rectify; when it wouldn't, the consumer must
// not. The rectify-side correctness is covered in rectify.test.ts.

describe('Friction × rectify gate', () => {
  afterEach(() => {
    resetFriction();
  });

  function buildGate(blocked: boolean) {
    let rectifyCalled = false;
    let validMoveCalled = false;
    function gate(
      source: string,
      color: 'white' | 'black',
      caps: PieceCapabilities,
      game: { get: (sq: string) => { type: string; color: string } | null },
    ): void {
      if (isFrictionBlocked(source, color, caps, game)) {
        rectifyCalled = true; // stand-in for rectifyIllegalMoves
      } else {
        validMoveCalled = true; // stand-in for executeMove on legal path
      }
    }
    void blocked;
    return {
      gate,
      didRectify: () => rectifyCalled,
      didMove: () => validMoveCalled,
    };
  }

  it('friction-blocked piece → rectify is invoked, normal move path is not', () => {
    setCurrentFrictionPiece('Rook');
    const game = mockGame({ type: 'r', color: 'w' });
    const { gate, didRectify, didMove } = buildGate(true);
    gate('e4', 'white', capsWithFriction, game);
    expect(didRectify()).toBe(true);
    expect(didMove()).toBe(false);
  });

  it('friction-not-blocked piece (type mismatch) → rectify is NOT invoked, normal move path runs', () => {
    setCurrentFrictionPiece('Queen');
    const game = mockGame({ type: 'r', color: 'w' });
    const { gate, didRectify, didMove } = buildGate(false);
    gate('e4', 'white', capsWithFriction, game);
    expect(didRectify()).toBe(false);
    expect(didMove()).toBe(true);
  });

  it('friction-immune piece (friction=false) → rectify is NOT invoked even if type matches', () => {
    setCurrentFrictionPiece('Rook');
    const game = mockGame({ type: 'r', color: 'w' });
    const { gate, didRectify, didMove } = buildGate(false);
    gate('e4', 'white', capsRookImmune, game);
    expect(didRectify()).toBe(false);
    expect(didMove()).toBe(true);
  });
});

// ─── ADV-D2: Instance-scoped friction state isolation (fix verified) ──────────
//
// ADV-D2 fix: FrictionState class + createFrictionState() factory added to
// friction.ts. Two instances created via createFrictionState() do NOT share
// state. The module-level default instance (used by Play.jsx etc.) is separate
// from any test-created instances.

describe('ADV-D2: createFrictionState() provides isolated instances', () => {
  it('two instances start with independent default state', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();
    expect(gameA.getCurrentFrictionPiece()).toBe('Pawn');
    expect(gameB.getCurrentFrictionPiece()).toBe('Pawn');
  });

  it('mutating one instance does not affect the other', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();

    gameA.setCurrentFrictionPiece('Queen');
    expect(gameA.getCurrentFrictionPiece()).toBe('Queen');
    // gameB is unaffected — no shared global
    expect(gameB.getCurrentFrictionPiece()).toBe('Pawn');
  });

  it('resetFriction() on one instance does not reset the other', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();

    gameA.setCurrentFrictionPiece('Knight');
    gameB.setCurrentFrictionPiece('Bishop');
    gameA.resetFriction();

    expect(gameA.getCurrentFrictionPiece()).toBe('Pawn');
    expect(gameB.getCurrentFrictionPiece()).toBe('Bishop');
  });

  it('module-level default is independent from created instances', () => {
    const instance = createFrictionState();
    setCurrentFrictionPiece('Rook');  // mutates the module default

    // Isolated instance is unaffected
    expect(instance.getCurrentFrictionPiece()).toBe('Pawn');
    resetFriction();
  });
});

// ─── resetFriction ────────────────────────────────────────────────────────────

describe('resetFriction()', () => {
  afterEach(() => { resetFriction(); resetFrictionRandom(); });

  it('resets currentFrictionPiece to "Pawn" after being set to "Knight"', () => {
    setCurrentFrictionPiece('Knight');
    expect(getCurrentFrictionPiece()).toBe('Knight');
    resetFriction();
    expect(getCurrentFrictionPiece()).toBe('Pawn');
  });

  it('resets nextFrictionPiece to "Pawn" after being set to "Queen"', () => {
    setNextFrictionPiece('Queen');
    expect(getNextFrictionPiece()).toBe('Queen');
    resetFriction();
    expect(getNextFrictionPiece()).toBe('Pawn');
  });

  it('resets both current and next in one call', () => {
    setCurrentFrictionPiece('Rook');
    setNextFrictionPiece('Bishop');
    resetFriction();
    expect(getCurrentFrictionPiece()).toBe('Pawn');
    expect(getNextFrictionPiece()).toBe('Pawn');
  });
});

// ─── _frictionRandom seeded deterministic tests ──────────────────────────────

describe('_frictionRandom — seeded deterministic tests (all 6 indices)', () => {
  afterEach(() => { resetFriction(); resetFrictionRandom(); });

  const PIECES: FrictionPieceValue[] = ['Pawn', 'Rook', 'Bishop', 'Knight', 'Queen', 'King'];

  PIECES.forEach((piece, idx) => {
    it(`index ${idx} → "${piece}"`, () => {
      setFrictionRandom(() => (idx + 0.5) / 6);
      expect(getNextFP()).toBe(piece);
    });
  });

  it('boundary: random=0 → index 0 → "Pawn"', () => {
    setFrictionRandom(() => 0);
    expect(getNextFP()).toBe('Pawn');
  });

  it('boundary: random=0.9999 → index 5 → "King"', () => {
    setFrictionRandom(() => 0.9999);
    expect(getNextFP()).toBe('King');
  });
});

// ─── isFrictionBlocked black piece asymmetry ─────────────────────────────────
// Black piece type is lowercase ('r') but caps lookup uses .toUpperCase() → reads 'R'.
// This means black pieces always use the white piece's friction setting.

describe('isFrictionBlocked — black piece caps asymmetry (design document)', () => {
  afterEach(() => { resetFriction(); });

  it('black rook uses uppercase R caps — R.friction=true blocks black rook even if r.friction=false', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction.R, friction: true },
      r: { ...capsWithFriction.r, friction: false },
    };
    const blackRook = mockGame({ type: 'r', color: 'b' });
    // Lookup uses 'r'.toUpperCase() = 'R' → reads R.friction=true → blocked
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(true);
  });

  it('inverse: R.friction=false, r.friction=true → black rook NOT blocked (reads R, not r)', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction.R, friction: false },
      r: { ...capsWithFriction.r, friction: true },
    };
    const blackRook = mockGame({ type: 'r', color: 'b' });
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(false);
  });
});

// ─── Module-level state isolation ─────────────────────────────────────────────

describe('friction module-level state isolation', () => {
  beforeEach(() => { resetFriction(); });
  afterEach(() => { resetFriction(); });

  it('each test starts with Pawn as current friction piece (isolation from other tests)', () => {
    expect(getCurrentFrictionPiece()).toBe('Pawn');
    setCurrentFrictionPiece('Bishop');
    expect(getCurrentFrictionPiece()).toBe('Bishop');
  });

  it('state change in previous test does not leak (beforeEach reset works)', () => {
    // If isolation fails, this would see 'Bishop' from the previous test
    expect(getCurrentFrictionPiece()).toBe('Pawn');
  });
});
