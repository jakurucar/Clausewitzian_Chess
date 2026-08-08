import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getNextFP,
  getFrictionPieceByVal,
  setCurrentFrictionPiece,
  getCurrentFrictionPiece,
  setNextFrictionPiece,
  getNextFrictionPiece,
  advanceFriction,
  isFrictionBlocked,
  resetFriction,
  setFrictionRandom,
  resetFrictionRandom,
  createFrictionState,
  resolveFriction,
  FrictionPieceValue,
} from './friction';
import { PieceCapabilities } from './piece-config';

const VALID_FP_VALUES: FrictionPieceValue[] = ['Pawn', 'Rook', 'Bishop', 'Knight', 'Queen', 'King'];

function mockGame(piece: { type: string; color: string } | null) {
  return { get: (_sq: string) => piece };
}

// Custom PieceCapabilities with friction:true for all pieces
const capsWithFriction: PieceCapabilities = {
  P: {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 1,
  },
  N: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  B: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  R: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 5,
  },
  Q: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 9,
  },
  K: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 2,
  },
  p: {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 1,
  },
  n: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  b: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  r: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 5,
  },
  q: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 9,
  },
  k: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 2,
  },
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

  it('setting null: getCurrentFrictionPiece() returns null (sticky-disabled)', () => {
    setCurrentFrictionPiece(null);
    expect(getCurrentFrictionPiece()).toBeNull();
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

  it('omitting arg (undefined): getNextFrictionPiece() returns one of the 6 valid values', () => {
    setNextFrictionPiece();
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
  // ── null-guard (currentPiece === null → sticky-disabled mode) ──────────────

  it('null currentPiece: piece that WOULD be blocked returns false — null disables friction entirely', () => {
    // Rook is the current friction target, so a rook WOULD be blocked — but null overrides.
    setCurrentFrictionPiece(null);
    const game = mockGame({ type: 'r', color: 'w' });
    expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
  });

  it('null currentPiece: returns false for every piece type, not just the normal friction target', () => {
    setCurrentFrictionPiece(null);
    for (const type of ['p', 'n', 'b', 'r', 'q', 'k'] as const) {
      const game = mockGame({ type, color: 'w' });
      expect(isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
    }
  });

  it('re-enabling after null restores blocking — null is not permanent', () => {
    const fs = createFrictionState();
    fs.setCurrentFrictionPiece(null);
    const game = mockGame({ type: 'r', color: 'w' });
    // Disabled: rook not blocked
    expect(fs.isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(false);
    // Re-enable: rook IS blocked again
    fs.setCurrentFrictionPiece('Rook');
    expect(fs.isFrictionBlocked('e4', 'white', capsWithFriction, game)).toBe(true);
  });

  it('returns false when pieceCapabilities is missing the piece entry (null guard line 73)', () => {
    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Rook');
    const partialCaps = { ...capsWithFriction } as Partial<typeof capsWithFriction> &
      Record<string, unknown>;
    delete (partialCaps as Record<string, unknown>)['R'];
    // White rook: sourceType = 'R', caps['R'] is undefined → fpCap falsy → returns false
    const game = mockGame({ type: 'r', color: 'w' });
    expect(
      fs.isFrictionBlocked(
        'e4',
        'white',
        partialCaps as Parameters<typeof fs.isFrictionBlocked>[2],
        game
      )
    ).toBe(false);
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

  it('setCurrentFrictionPiece(null) enters sticky-disabled mode — random override has no effect', () => {
    // null means sticky-disabled: no random draw, currentPiece is stored as null.
    // To draw a random piece, pass undefined (or no arg).
    setFrictionRandom(() => 0); // would produce Pawn if drawn — but null skips the draw
    setCurrentFrictionPiece(null);
    expect(getCurrentFrictionPiece()).toBeNull();

    setFrictionRandom(() => 0.99); // would produce King — still skipped
    setCurrentFrictionPiece(null);
    expect(getCurrentFrictionPiece()).toBeNull();
  });

  it('setNextFrictionPiece() (no arg) with overridden random uses the overridden value', () => {
    setFrictionRandom(() => (3 + 0.5) / 6); // Knight bucket
    setNextFrictionPiece();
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

// ─── Friction caps — white/black key correctness ─────────────────────────────
//
// isFrictionBlocked uses sourceType (correctly cased: uppercase for white,
// lowercase for black) to look up pieceCapabilities. White uses uppercase keys
// (e.g. 'R'), black uses lowercase keys (e.g. 'r'). Each color reads its own entry.

describe('isFrictionBlocked caps asymmetry (white/black)', () => {
  afterEach(() => {
    resetFriction();
  });

  it('asymmetric caps — R.friction:true, r.friction:false → white blocked, black NOT blocked', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction['R'], friction: true },
      r: { ...capsWithFriction['r'], friction: false },
    };
    const whiteRook = mockGame({ type: 'r', color: 'w' });
    const blackRook = mockGame({ type: 'r', color: 'b' });

    // White reads 'R' (friction:true) → blocked.
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteRook)).toBe(true);
    // Black reads 'r' (friction:false) → NOT blocked.
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(false);
  });

  it('asymmetric caps — R.friction:false, r.friction:true → white NOT blocked, black blocked', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction['R'], friction: false },
      r: { ...capsWithFriction['r'], friction: true },
    };
    const whiteRook = mockGame({ type: 'r', color: 'w' });
    const blackRook = mockGame({ type: 'r', color: 'b' });

    // White reads 'R' (friction:false) → not blocked.
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteRook)).toBe(false);
    // Black reads 'r' (friction:true) → blocked.
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(true);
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
      game: { get: (sq: string) => { type: string; color: string } | null }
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
    setCurrentFrictionPiece('Rook'); // mutates the module default

    // Isolated instance is unaffected
    expect(instance.getCurrentFrictionPiece()).toBe('Pawn');
    resetFriction();
  });
});

// ─── FrictionState.advanceFriction — null guard (sticky-disabled) ─────────────
//
// advanceFriction() rotates nextPiece → currentPiece and randomizes next.
// When currentPiece is null (sticky-disabled mode), it must no-op — null stays.

describe('FrictionState.advanceFriction — null guard', () => {
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('advanceFriction no-ops when currentPiece is null — null is sticky disabled', () => {
    const state = createFrictionState();
    state.setCurrentFrictionPiece(null);
    state.advanceFriction(); // should not change currentPiece
    expect(state.getCurrentFrictionPiece()).toBeNull();
  });

  it('advanceFriction advances normally when currentPiece is a real piece', () => {
    const state = createFrictionState();
    state.setCurrentFrictionPiece('Rook');
    state.setNextFrictionPiece('Queen');
    state.advanceFriction();
    expect(state.getCurrentFrictionPiece()).toBe('Queen');
  });

  it('advanceFriction randomizes nextPiece after advancing', () => {
    setFrictionRandom(() => 0); // getNextFP() always returns Pawn
    const state = createFrictionState();
    state.setCurrentFrictionPiece('Rook');
    state.setNextFrictionPiece('Bishop');
    state.advanceFriction();
    // currentPiece is now Bishop (was next); nextPiece is now Pawn (from seeded random)
    expect(state.getCurrentFrictionPiece()).toBe('Bishop');
    expect(state.getNextFrictionPiece()).toBe('Pawn');
  });

  it('null stays sticky across multiple advanceFriction calls', () => {
    const state = createFrictionState();
    state.setCurrentFrictionPiece(null);
    state.advanceFriction();
    state.advanceFriction();
    state.advanceFriction();
    expect(state.getCurrentFrictionPiece()).toBeNull();
  });

  it('null can be cleared by setting a real piece — advanceFriction resumes', () => {
    const state = createFrictionState();
    state.setCurrentFrictionPiece(null);
    state.advanceFriction(); // no-op
    expect(state.getCurrentFrictionPiece()).toBeNull();

    state.setNextFrictionPiece('Knight');
    state.setCurrentFrictionPiece('Pawn'); // re-enable with explicit piece
    state.advanceFriction(); // should now advance
    expect(state.getCurrentFrictionPiece()).toBe('Knight');
  });

  it('module-level advanceFriction no-ops when current is null', () => {
    setCurrentFrictionPiece(null);
    advanceFriction();
    expect(getCurrentFrictionPiece()).toBeNull();
  });
});

// ─── resetFriction ────────────────────────────────────────────────────────────

describe('resetFriction()', () => {
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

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
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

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

// ─── isFrictionBlocked black piece key correctness ───────────────────────────
// Black pieces use lowercase key (e.g. 'r') — the lookup reads the correct
// lowercase capability entry, not the uppercase (white) entry.

describe('isFrictionBlocked — black piece uses correct lowercase caps key', () => {
  afterEach(() => {
    resetFriction();
  });

  it('black rook uses lowercase r caps — r.friction=false → NOT blocked (R.friction=true ignored)', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction.R, friction: true },
      r: { ...capsWithFriction.r, friction: false },
    };
    const blackRook = mockGame({ type: 'r', color: 'b' });
    // Lookup uses sourceType='r' (lowercase for black) → reads r.friction=false → not blocked
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(false);
  });

  it('r.friction=true → black rook IS blocked (reads r, not R)', () => {
    setCurrentFrictionPiece('Rook');
    const asymCaps: PieceCapabilities = {
      ...capsWithFriction,
      R: { ...capsWithFriction.R, friction: false },
      r: { ...capsWithFriction.r, friction: true },
    };
    const blackRook = mockGame({ type: 'r', color: 'b' });
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackRook)).toBe(true);
  });
});

// ─── FrictionState module-level default isolation from instances (P20) ────────
//
// The module exports two separate namespaces:
//   1. FrictionState instances — each instance is fully self-contained.
//   2. Module-level default exports (setCurrentFrictionPiece, getCurrentFrictionPiece,
//      resetFriction, etc.) — these forward to a private `_default` FrictionState.
//
// resetFriction() resets the module-level singleton, NOT FrictionState instances.
// Instance.resetFriction() resets that instance only, NOT the module default.

describe('FrictionState module-level default isolation from instances', () => {
  afterEach(() => {
    resetFriction();
  });

  it('setCurrentFrictionPiece on instance1 does NOT affect the module-level default', () => {
    const instance1 = createFrictionState();
    const instance2 = createFrictionState();

    // Baseline: all start as 'Pawn'
    expect(instance1.getCurrentFrictionPiece()).toBe('Pawn');
    expect(instance2.getCurrentFrictionPiece()).toBe('Pawn');
    expect(getCurrentFrictionPiece()).toBe('Pawn');

    // Mutate instance1 only
    instance1.setCurrentFrictionPiece('Rook');
    expect(instance1.getCurrentFrictionPiece()).toBe('Rook');

    // Module-level default is unchanged — they are separate objects
    expect(getCurrentFrictionPiece()).toBe('Pawn');
    // instance2 is also unchanged
    expect(instance2.getCurrentFrictionPiece()).toBe('Pawn');
  });

  it('module-level resetFriction() resets the module default singleton, NOT FrictionState instances', () => {
    // resetFriction() resets the module-level singleton, NOT FrictionState instances
    const instance1 = createFrictionState();

    // Set instance1 to 'Rook', set module default to 'Queen'
    instance1.setCurrentFrictionPiece('Rook');
    setCurrentFrictionPiece('Queen');
    expect(instance1.getCurrentFrictionPiece()).toBe('Rook');
    expect(getCurrentFrictionPiece()).toBe('Queen');

    // resetFriction() resets the module default to 'Pawn'
    resetFriction();
    expect(getCurrentFrictionPiece()).toBe('Pawn');

    // instance1 is NOT affected — it's a separate FrictionState
    expect(instance1.getCurrentFrictionPiece()).toBe('Rook');
  });

  it('instance.resetFriction() resets that instance only, NOT the module default', () => {
    const instance1 = createFrictionState();

    // Set both
    instance1.setCurrentFrictionPiece('Knight');
    setCurrentFrictionPiece('Bishop');
    expect(instance1.getCurrentFrictionPiece()).toBe('Knight');
    expect(getCurrentFrictionPiece()).toBe('Bishop');

    // Reset instance only
    instance1.resetFriction();
    expect(instance1.getCurrentFrictionPiece()).toBe('Pawn');

    // Module default still 'Bishop' — instance reset does not propagate upward
    expect(getCurrentFrictionPiece()).toBe('Bishop');
  });

  it('two instances and the module default all operate independently', () => {
    const instance1 = createFrictionState();
    const instance2 = createFrictionState();

    instance1.setCurrentFrictionPiece('Rook');
    instance2.setCurrentFrictionPiece('Queen');
    setCurrentFrictionPiece('King');

    expect(instance1.getCurrentFrictionPiece()).toBe('Rook');
    expect(instance2.getCurrentFrictionPiece()).toBe('Queen');
    expect(getCurrentFrictionPiece()).toBe('King');

    // Resetting instance2 does not disturb instance1 or module default
    instance2.resetFriction();
    expect(instance1.getCurrentFrictionPiece()).toBe('Rook');
    expect(instance2.getCurrentFrictionPiece()).toBe('Pawn');
    expect(getCurrentFrictionPiece()).toBe('King');
  });
});

// ─── Module-level state isolation ─────────────────────────────────────────────

describe('friction module-level state isolation', () => {
  beforeEach(() => {
    resetFriction();
  });
  afterEach(() => {
    resetFriction();
  });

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

// ─── Mutation-killing tests (session 12) ─────────────────────────────────────
// Targets: Math.floor(_frictionRandom() * 6) multiplier and raw >= 6 clamp.

// Math.floor(rand * 6) multiplier mutation guard:
// If 6 were mutated to 5, getNextFP() with rand=(5/6+epsilon) would produce floor((5/6)*5)=floor(4.17)=4 → 'Queen'.
// But with correct 6: floor((5/6)*6)=floor(5)=5 → 'King'.
// So verifying the 6th bucket (King) is reachable via rand just below 1.0 distinguishes * 6 from * 5.
describe('getNextFP — multiplier 6 mutation guard (session 12)', () => {
  afterEach(() => {
    resetFrictionRandom();
  });

  it('rand = 5/6 (exact bucket 5 lower boundary) → "King" (floor(5/6 * 6)=floor(5)=5)', () => {
    // rand = 5/6 exactly: floor(5/6 * 6) = floor(5.0) = 5 → King
    // If multiplier were 5: floor(5/6 * 5) = floor(4.17) = 4 → Queen (wrong)
    setFrictionRandom(() => 5 / 6);
    expect(getNextFP()).toBe('King');
  });

  it('rand = 4/6 + epsilon (bucket 4 boundary) → "Queen" (floor = 4)', () => {
    // rand = 4/6 exactly: floor(4/6 * 6) = floor(4.0) = 4 → Queen
    setFrictionRandom(() => 4 / 6);
    expect(getNextFP()).toBe('Queen');
  });

  it('rand = 3/6 (bucket 3 boundary) → "Knight" (floor(0.5 * 6)=3)', () => {
    setFrictionRandom(() => 3 / 6);
    expect(getNextFP()).toBe('Knight');
  });

  it('rand just below 5/6 still maps to "Queen" (bucket 4, not 5)', () => {
    // rand = 5/6 - epsilon → floor((5/6 - eps)*6) ≈ floor(5 - eps) = 4 → Queen
    setFrictionRandom(() => 5 / 6 - 0.0001);
    expect(getNextFP()).toBe('Queen');
  });

  it('rand just above 4/6 maps to "Queen" (bucket 4 interior)', () => {
    setFrictionRandom(() => 4 / 6 + 0.0001);
    expect(getNextFP()).toBe('Queen');
  });

  it('each exact lower-bucket-boundary rand maps to its expected piece (all 6 boundaries)', () => {
    // This exhaustively tests the * 6 multiplier by verifying each exact bucket boundary.
    // Any mutation to the multiplier (e.g. * 5 or * 7) would shift some buckets.
    const boundaries: [number, FrictionPieceValue][] = [
      [0 / 6, 'Pawn'],
      [1 / 6, 'Rook'],
      [2 / 6, 'Bishop'],
      [3 / 6, 'Knight'],
      [4 / 6, 'Queen'],
      [5 / 6, 'King'],
    ];
    for (const [rand, expected] of boundaries) {
      setFrictionRandom(() => rand);
      expect(getNextFP(), `rand=${rand} should be ${expected}`).toBe(expected);
    }
  });
});

// raw >= 6 clamp mutation guard:
// The clamp `const index = raw >= 6 ? 5 : raw` handles Math.floor(1.0 * 6) === 6.
// If mutated to `raw > 6` (or `raw > 5`), rand=1.0 would produce raw=6, index=6, undefined → crash.
// If mutated to `raw >= 5`, the last valid bucket (King) would always be clamped.
// The existing test `() => 1.0` verifies the clamp fires and returns 'King'. These tests pin it tighter.
describe('getNextFP — raw >= 6 clamp mutation guard (session 12)', () => {
  afterEach(() => {
    resetFrictionRandom();
  });

  it('rand = 1.0 produces raw=6, clamp fires → returns "King" (index=5)', () => {
    // Math.floor(1.0 * 6) = 6; index = 6 >= 6 ? 5 : 6 = 5 → King.
    // Mutation to raw > 6: 6 > 6 is false → index=6 → fpArray[6]=undefined → undefined result.
    setFrictionRandom(() => 1.0);
    const result = getNextFP();
    expect(result).toBe('King');
    expect(result).not.toBeUndefined();
  });

  it('rand = 0.9999... still hits bucket 5 before clamp fires (no premature clamp)', () => {
    // raw = Math.floor(0.9999 * 6) = Math.floor(5.9994) = 5; index = 5 >= 6 ? 5 : 5 = 5 → King.
    // Mutation to raw >= 5: 5 >= 5 → clamp fires → index=5 → King (same result, cannot distinguish here).
    // The distinguishing test: rand = 5/6 (raw=5, exactly at boundary of clamp with >= 5 mutation).
    setFrictionRandom(() => 0.9999);
    expect(getNextFP()).toBe('King');
  });

  it('rand = 5/6 (raw=5): clamp does NOT fire for raw >= 6, index stays 5 → "King"', () => {
    // raw = Math.floor(5/6 * 6) = 5; clamp condition: 5 >= 6 is FALSE → index=5 → King.
    // If mutated to raw >= 5: 5 >= 5 is TRUE → clamp fires → index=5 (same). Still King. Indistinguishable.
    // Best distinguisher: raw=5 gives King without clamping. This is documented behavior.
    setFrictionRandom(() => 5 / 6);
    expect(getNextFP()).toBe('King');
  });

  it('rand = 4/6 + 0.001 (raw=4, well inside bucket 4): clamp does NOT fire → "Queen"', () => {
    // raw = floor((4/6 + 0.001)*6) = floor(4.006) = 4; clamp: 4 >= 6 is false → index=4 → Queen.
    // If clamp mutation were raw >= 4: index=5 → King (wrong!). This catches that mutation.
    setFrictionRandom(() => 4 / 6 + 0.001);
    expect(getNextFP()).toBe('Queen');
  });

  it('rand = 3/6 + 0.001 (raw=3) does not trigger clamp → "Knight"', () => {
    setFrictionRandom(() => 3 / 6 + 0.001);
    expect(getNextFP()).toBe('Knight');
  });

  it('rand = 0 (raw=0) does not trigger clamp → "Pawn"', () => {
    setFrictionRandom(() => 0);
    expect(getNextFP()).toBe('Pawn');
  });
});

// ─── resolveFriction ──────────────────────────────────────────────────────────

function mockGameWithMoves(
  piece: { type: string; color: string } | null,
  movesFromSquare: Array<{ from: string; to: string }>
) {
  return {
    get: (_sq: string) => piece,
    moves: (_opts: { verbose: true; square: string }) => movesFromSquare,
  };
}

describe('resolveFriction — no friction applies', () => {
  beforeEach(() => {
    resetFriction();
    resetFrictionRandom();
  });
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('returns normal when no piece at source', () => {
    setCurrentFrictionPiece('Knight');
    const game = mockGameWithMoves(null, []);
    const r = resolveFriction('e4', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('normal');
  });

  it('returns normal when moved piece type does not match friction piece', () => {
    setCurrentFrictionPiece('Knight');
    // White rook at e4 — friction piece is Knight, rook is not Knight
    const game = mockGameWithMoves({ type: 'r', color: 'w' }, [{ from: 'e4', to: 'e5' }]);
    const r = resolveFriction('e4', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('normal');
  });

  it('returns normal when friction capability is false for the piece type', () => {
    setCurrentFrictionPiece('Rook');
    const game = mockGameWithMoves({ type: 'r', color: 'w' }, [{ from: 'a1', to: 'a5' }]);
    const r = resolveFriction('a1', 'white', capsRookImmune, game);
    expect(r.outcome).toBe('normal');
  });

  it('returns normal when friction piece is null (sticky-disabled mode)', () => {
    setCurrentFrictionPiece(null);
    const game = mockGameWithMoves({ type: 'n', color: 'w' }, [{ from: 'g1', to: 'f3' }]);
    const r = resolveFriction('g1', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('normal');
  });

  it('frictionPiece in result reflects current friction piece even when no friction applies', () => {
    setCurrentFrictionPiece('Queen');
    const game = mockGameWithMoves({ type: 'p', color: 'w' }, []);
    const r = resolveFriction('e2', 'white', capsWithFriction, game);
    expect(r.frictionPiece).toBe('Queen');
  });
});

describe('resolveFriction — normal outcome (roll < 1/3)', () => {
  beforeEach(() => {
    resetFriction();
    resetFrictionRandom();
  });
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('roll=0 → normal', () => {
    setCurrentFrictionPiece('Knight');
    setFrictionRandom(() => 0);
    const game = mockGameWithMoves({ type: 'n', color: 'w' }, [
      { from: 'g1', to: 'f3' },
      { from: 'g1', to: 'h3' },
    ]);
    const r = resolveFriction('g1', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('normal');
    expect(r.actualMove).toBeUndefined();
  });

  it('roll=1/3 - epsilon → normal', () => {
    setCurrentFrictionPiece('Knight');
    setFrictionRandom(() => 1 / 3 - 0.0001);
    const game = mockGameWithMoves({ type: 'n', color: 'w' }, [
      { from: 'g1', to: 'f3' },
      { from: 'g1', to: 'h3' },
    ]);
    const r = resolveFriction('g1', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('normal');
  });
});

describe('resolveFriction — deviated outcome (1/3 ≤ roll < 2/3)', () => {
  beforeEach(() => {
    resetFriction();
    resetFrictionRandom();
  });
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('roll=1/3 → deviated, actualMove is set', () => {
    setCurrentFrictionPiece('Knight');
    // First call is the outcome roll (1/3), second call picks the index (0)
    let callCount = 0;
    setFrictionRandom(() => (callCount++ === 0 ? 1 / 3 : 0));
    const game = mockGameWithMoves({ type: 'n', color: 'w' }, [
      { from: 'g1', to: 'f3' },
      { from: 'g1', to: 'h3' },
    ]);
    const r = resolveFriction('g1', 'white', capsWithFriction, game, 'f3');
    expect(r.outcome).toBe('deviated');
    expect(r.actualMove).toBeDefined();
    // intendedTo='f3' filtered out; candidates=['h3']; pick index 0 → h3
    expect(r.actualMove?.to).toBe('h3');
  });

  it('roll=2/3 - epsilon → deviated', () => {
    setCurrentFrictionPiece('Knight');
    let callCount = 0;
    setFrictionRandom(() => (callCount++ === 0 ? 2 / 3 - 0.0001 : 0));
    const game = mockGameWithMoves({ type: 'n', color: 'w' }, [
      { from: 'g1', to: 'f3' },
      { from: 'g1', to: 'h3' },
    ]);
    const r = resolveFriction('g1', 'white', capsWithFriction, game, 'f3');
    expect(r.outcome).toBe('deviated');
  });

  it('deviated: actualMove.from equals the source square', () => {
    setCurrentFrictionPiece('Bishop');
    let callCount = 0;
    setFrictionRandom(() => (callCount++ === 0 ? 0.5 : 0));
    const game = mockGameWithMoves({ type: 'b', color: 'w' }, [
      { from: 'c1', to: 'd2' },
      { from: 'c1', to: 'e3' },
    ]);
    const r = resolveFriction('c1', 'white', capsWithFriction, game, 'd2');
    expect(r.outcome).toBe('deviated');
    expect(r.actualMove?.from).toBe('c1');
  });

  it('deviated: when intendedTo not provided, all candidates are eligible', () => {
    setCurrentFrictionPiece('Rook');
    let callCount = 0;
    setFrictionRandom(() => (callCount++ === 0 ? 0.5 : 0));
    const candidates = [
      { from: 'a1', to: 'a3' },
      { from: 'a1', to: 'a5' },
    ];
    const game = mockGameWithMoves({ type: 'r', color: 'w' }, candidates);
    const r = resolveFriction('a1', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('deviated');
    expect(['a3', 'a5']).toContain(r.actualMove?.to);
  });
});

describe('resolveFriction — blocked outcome (roll ≥ 2/3)', () => {
  beforeEach(() => {
    resetFriction();
    resetFrictionRandom();
  });
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('roll=2/3 → blocked', () => {
    setCurrentFrictionPiece('Pawn');
    setFrictionRandom(() => 2 / 3);
    const game = mockGameWithMoves({ type: 'p', color: 'w' }, [{ from: 'e2', to: 'e4' }]);
    const r = resolveFriction('e2', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('blocked');
    expect(r.actualMove).toBeUndefined();
  });

  it('roll approaching 1 → blocked', () => {
    setCurrentFrictionPiece('Pawn');
    setFrictionRandom(() => 0.9999);
    const game = mockGameWithMoves({ type: 'p', color: 'w' }, [{ from: 'e2', to: 'e4' }]);
    const r = resolveFriction('e2', 'white', capsWithFriction, game);
    expect(r.outcome).toBe('blocked');
  });
});

describe('resolveFriction — fallback to blocked when candidates empty after filter', () => {
  beforeEach(() => {
    resetFriction();
    resetFrictionRandom();
  });
  afterEach(() => {
    resetFriction();
    resetFrictionRandom();
  });

  it('deviated roll but no legal moves → blocked', () => {
    setCurrentFrictionPiece('Pawn');
    setFrictionRandom(() => 0.5);
    const game = mockGameWithMoves({ type: 'p', color: 'w' }, []);
    const r = resolveFriction('e7', 'white', capsWithFriction, game, 'e8');
    expect(r.outcome).toBe('blocked');
  });

  it('deviated roll but only legal move is the intended destination → blocked', () => {
    setCurrentFrictionPiece('Pawn');
    setFrictionRandom(() => 0.5);
    // Only move is e2→e4 (the intended one); filter removes it → empty → blocked
    const game = mockGameWithMoves({ type: 'p', color: 'w' }, [{ from: 'e2', to: 'e4' }]);
    const r = resolveFriction('e2', 'white', capsWithFriction, game, 'e4');
    expect(r.outcome).toBe('blocked');
  });
});
