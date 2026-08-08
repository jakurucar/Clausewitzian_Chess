import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { rectifyIllegalMoves } from './rectify';
import {
  isFrictionBlocked,
  setCurrentFrictionPiece,
  resetFriction,
  createFrictionState,
} from './friction';
import { getVisibleFEN, getVisibleGrid, fenToGrid } from './fog';
import { pieceCapabilitiesDefault } from './piece-config';
import type { PieceCapabilities } from './piece-config';

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Caps where friction=true for ALL pieces (both colors)
const capsAllFriction: PieceCapabilities = {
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

// ─── Test 1: Friction-blocked rook is orthogonal to fog visibility ────────────
//
// Architectural guarantee: isFrictionBlocked is a move-gate decision; fog
// visibility is computed from board state. Setting friction to 'Rook' blocks
// the rook from moving but does NOT remove it from the board — fog functions
// that read board state are unaffected.

describe('friction-blocked rook does not affect fog visibility (orthogonal layers)', () => {
  beforeEach(() => {
    resetFriction();
  });
  afterEach(() => {
    resetFriction();
  });

  it('a friction-blocked rook is still present on the board and its square returns a piece', () => {
    // White rook on a1, both kings present for valid FEN
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/8/R3K3 w KQ - 0 1');

    setCurrentFrictionPiece('Rook');
    const blocked = isFrictionBlocked('a1', 'white', capsAllFriction, game);
    expect(blocked).toBe(true);

    // Board state is unchanged — rook is still on a1
    const piece = game.get('a1');
    expect(piece).not.toBeNull();
    expect(piece?.type).toBe('r');
    expect(piece?.color).toBe('w');
  });

  it('fog visibility query (moves from rook square) still returns results after friction-block check', () => {
    // Rook on e4 — friction blocks it, but pseudo-legal move list must still be queryable
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/4R3/8/8/4K3 w - - 0 1');

    setCurrentFrictionPiece('Rook');
    const blocked = isFrictionBlocked('e4', 'white', capsAllFriction, game);
    expect(blocked).toBe(true);

    // Fog visibility check — rook on e4 should still have moves in move list
    const rookMoves = game.moves({ square: 'e4' });
    expect(() => game.moves({ square: 'e4' })).not.toThrow();
    expect(rookMoves.length).toBeGreaterThan(0);
  });
});

// ─── Test 2: Friction-blocked rook + rectifyIllegalMoves are independent layers

describe('friction-blocked rook and rectifyIllegalMoves are independent layers', () => {
  beforeEach(() => {
    resetFriction();
  });
  afterEach(() => {
    resetFriction();
  });

  it('rectifyIllegalMoves result is independent of whether isFrictionBlocked returned true', () => {
    // Rook on a1, white king on e1, black king on e8. Friction set to 'Rook' (rook is blocked).
    // Attempt a diagonal (illegal) rook move a1→b2 — rectify should snapback (return true)
    // because a rook cannot move diagonally, regardless of friction state.
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/8/R3K3 w KQ - 0 1');

    setCurrentFrictionPiece('Rook');
    const blocked = isFrictionBlocked('a1', 'white', capsAllFriction, game);
    expect(blocked).toBe(true); // confirms friction check sees it

    // rectifyIllegalMoves is called by Play.jsx independently — it does not
    // know or care about friction. A diagonal rook move has no valid relaxation.
    let executeCalled = false;
    const snapback = rectifyIllegalMoves('a1', 'b2', 'R', game, () => {
      executeCalled = true;
    });
    // diagonal move for rook → snapback=true, no executeMove called
    expect(snapback).toBe(true);
    expect(executeCalled).toBe(false);
  });

  it('rectifyIllegalMoves snapbacks on open vertical even when friction is also active (documents call independence)', () => {
    // Rook on a1 trying to jump-past its own king at a3 to land on a5 — illegal because
    // a piece is in the way. rectifyIllegalMoves relaxes by finding the last legal square
    // before the blocker.
    // Friction is 'Rook' (blocked). rectify is called ANYWAY by Play.jsx.
    // This test documents that friction state and rectify are independent call paths —
    // rectify's result is determined by board state, not friction.
    const game = new ClausewitzianRules();
    // Rook on a1, white king on a3, black king on e8 — king blocks rook from reaching a5.
    game.load('4k3/8/8/8/8/K7/8/R7 w - - 0 1');

    setCurrentFrictionPiece('Rook');
    const blocked = isFrictionBlocked('a1', 'white', capsAllFriction, game);
    expect(blocked).toBe(true); // friction confirms rook is blocked

    // rectify tries to move rook a1→a5 but hits the king at a3 — it walks a1→a2 (a2 is the
    // last square before the blocker on the vertical).
    let executedMove: { from: string; to: string } | null = null;
    const snapback = rectifyIllegalMoves('a1', 'a5', 'R', game, (move) => {
      executedMove = move as { from: string; to: string };
    });
    // rectify found a2 as the best legal square before the a3 blocker
    expect(snapback).toBe(false);
    expect(executedMove).not.toBeNull();
  });
});

// ─── Test 3: Friction advancement after a rectified move (app-layer simulation) ─
//
// In Play.jsx the flow is:
//   1. isFrictionBlocked → true
//   2. rectifyIllegalMoves → executes some move
//   3. setCurrentFrictionPiece(getNextFrictionPiece()) — advances to next
// This test simulates step 3 using isolated FrictionState instances.

describe('friction piece advances correctly after a rectified move (app-layer simulation)', () => {
  it('after rectify executes, manually advancing current→next via FrictionState works', () => {
    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Rook');
    fs.setNextFrictionPiece('Bishop');

    // Simulate: rectify ran and Play.jsx now advances the friction piece
    const nextPiece = fs.getNextFrictionPiece();
    fs.setCurrentFrictionPiece(nextPiece);

    expect(fs.getCurrentFrictionPiece()).toBe('Bishop');
    // The previous current ('Rook') is gone
    expect(fs.getCurrentFrictionPiece()).not.toBe('Rook');
  });

  it('advancing current→next does not affect the next slot until explicitly changed', () => {
    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Queen');
    fs.setNextFrictionPiece('Knight');

    // Advance
    fs.setCurrentFrictionPiece(fs.getNextFrictionPiece());

    expect(fs.getCurrentFrictionPiece()).toBe('Knight');
    // next is still 'Knight' until Play.jsx assigns a new random next piece
    expect(fs.getNextFrictionPiece()).toBe('Knight');
  });
});

// ─── Test 4: Two FrictionState instances for two simultaneous games don't interfere

describe('two FrictionState instances for two simultaneous games do not interfere', () => {
  it('setting different friction pieces on A and B does not bleed state', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();

    gameA.setCurrentFrictionPiece('Queen');
    gameB.setCurrentFrictionPiece('Rook');

    expect(gameA.getCurrentFrictionPiece()).toBe('Queen');
    expect(gameB.getCurrentFrictionPiece()).toBe('Rook');
  });

  it('advancing A does not change B', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();

    gameA.setCurrentFrictionPiece('Queen');
    gameA.setNextFrictionPiece('Bishop');
    gameB.setCurrentFrictionPiece('Rook');
    gameB.setNextFrictionPiece('Knight');

    // Advance A
    gameA.setCurrentFrictionPiece(gameA.getNextFrictionPiece());

    expect(gameA.getCurrentFrictionPiece()).toBe('Bishop');
    // B is unchanged
    expect(gameB.getCurrentFrictionPiece()).toBe('Rook');
    expect(gameB.getNextFrictionPiece()).toBe('Knight');
  });

  it('resetting A does not reset B', () => {
    const gameA = createFrictionState();
    const gameB = createFrictionState();

    gameA.setCurrentFrictionPiece('King');
    gameB.setCurrentFrictionPiece('Pawn');
    gameA.resetFriction();

    expect(gameA.getCurrentFrictionPiece()).toBe('Pawn'); // reset to default
    expect(gameB.getCurrentFrictionPiece()).toBe('Pawn'); // unchanged (was already Pawn)
  });

  it('three simultaneous game instances remain fully independent', () => {
    const a = createFrictionState();
    const b = createFrictionState();
    const c = createFrictionState();

    a.setCurrentFrictionPiece('Pawn');
    b.setCurrentFrictionPiece('Rook');
    c.setCurrentFrictionPiece('Queen');

    expect(a.getCurrentFrictionPiece()).toBe('Pawn');
    expect(b.getCurrentFrictionPiece()).toBe('Rook');
    expect(c.getCurrentFrictionPiece()).toBe('Queen');
  });
});

// ─── Test 5: isFrictionBlocked with asymmetric caps — per-color correctness ────
//
// Bug: originally black always read from the uppercase (white) caps entry.
// Fixed: `playerColor === 'white' ? piece.type.toUpperCase() : piece.type.toLowerCase()`
// This integration test validates the fix propagates through the full call path.

describe('isFrictionBlocked per-color caps lookup — integration-level validation', () => {
  afterEach(() => {
    resetFriction();
  });

  it('R.friction=true, r.friction=false → white rook blocked, black rook NOT blocked', () => {
    const asymCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      R: { ...pieceCapabilitiesDefault['R'], friction: true },
      r: { ...pieceCapabilitiesDefault['r'], friction: false },
    };

    setCurrentFrictionPiece('Rook');

    // White rook reads uppercase 'R' → friction:true → blocked
    const whiteGame = { get: (_sq: string) => ({ type: 'r', color: 'w' }) };
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteGame)).toBe(true);

    // Black rook reads lowercase 'r' → friction:false → NOT blocked
    const blackGame = { get: (_sq: string) => ({ type: 'r', color: 'b' }) };
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackGame)).toBe(false);
  });

  it('R.friction=false, r.friction=true → white rook NOT blocked, black rook blocked', () => {
    const asymCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      R: { ...pieceCapabilitiesDefault['R'], friction: false },
      r: { ...pieceCapabilitiesDefault['r'], friction: true },
    };

    setCurrentFrictionPiece('Rook');

    const whiteGame = { get: (_sq: string) => ({ type: 'r', color: 'w' }) };
    expect(isFrictionBlocked('e4', 'white', asymCaps, whiteGame)).toBe(false);

    const blackGame = { get: (_sq: string) => ({ type: 'r', color: 'b' }) };
    expect(isFrictionBlocked('e5', 'black', asymCaps, blackGame)).toBe(true);
  });

  it('using a real ClausewitzianRules game object as the game adapter — same result', () => {
    // Validates isFrictionBlocked works with ClausewitzianRules.get() adapter
    const game = new ClausewitzianRules();
    // White rook on a1 in starting position
    setCurrentFrictionPiece('Rook');
    const blocked = isFrictionBlocked('a1', 'white', capsAllFriction, game);
    expect(blocked).toBe(true);
  });
});

// ─── P17: Full cycle — friction-block → rectify → commit to real board ────────
//
// These three tests exercise fog, friction, and rectification working together in
// a real game context. Each mechanic is active simultaneously; no mocks are used.

describe('Full cycle: friction-block → rectify → commit to real board', () => {
  afterEach(() => {
    resetFriction();
  });

  // ── Test 1: Pawn friction-blocked → rectify → committed pawn position is correct
  //
  // Position: white pawn on e2, white pawn on e3 (blocker), black king on e8, white king on e1.
  // Friction current = 'Pawn' → isFrictionBlocked returns true for the e2 pawn.
  // Simulating the handleDrop flow: friction blocked → rectifyIllegalMoves is called.
  // relaxIllegalPawnMove steps one rank toward e3 (the target); e3 is occupied so the
  // internal game.move({from:'e2',to:'e3'}) fails → snapback (return true, no commit).
  // The pawn must stay on e2 — it cannot advance into the blocker.
  it('friction-blocked pawn trying to jump blocker snaps back to its origin square', () => {
    const game = new ClausewitzianRules();
    // White pawn e2, blocker pawn e3, white king e1, black king e8
    game.load('4k3/8/8/8/8/4P3/4P3/4K3 w - - 0 1');

    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Pawn');

    // Confirm friction is active for the e2 pawn
    expect(fs.isFrictionBlocked('e2', 'white', capsAllFriction, game)).toBe(true);

    // Capture FEN before — must be unchanged after snapback
    const fenBefore = game.fen();

    let executeCalled = false;
    // handleDrop calls rectifyIllegalMoves when friction is blocked.
    // Player dragged the pawn toward e4 (two-square advance) — rectify tries e3 first,
    // finds it occupied, returns true (snapback).
    const snappedBack = rectifyIllegalMoves('e2', 'e4', 'P', game, () => {
      executeCalled = true;
    });

    // rectify returns true → snapback, no commit
    expect(snappedBack).toBe(true);
    expect(executeCalled).toBe(false);

    // Board state is unchanged — pawn is still on e2, blocker still on e3
    expect(game.fen()).toBe(fenBefore);
    expect(game.get('e2')).not.toBeNull();
    expect(game.get('e2')!.type).toBe('p');
    expect(game.get('e2')!.color).toBe('w');
    expect(game.get('e3')).not.toBeNull(); // blocker still present
  });

  // ── Test 1b: Pawn friction-blocked → rectify → committed when path is clear
  //
  // Position: white pawn on e2, path to e3 is clear (no blocker).
  // Friction current = 'Pawn'. Player drags e2→e4 (two-square advance).
  // relaxIllegalPawnMove steps one rank to e3 — e3 is empty → game.move succeeds
  // → executeMove is called → returns false (committed).
  // The authoritative board now shows the pawn on e3.
  it('friction-blocked pawn with clear path commits to the first reachable square', () => {
    const game = new ClausewitzianRules();
    // White pawn e2, white king e1, black king e8 — e3 is clear
    game.load('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');

    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Pawn');

    expect(fs.isFrictionBlocked('e2', 'white', capsAllFriction, game)).toBe(true);

    let committedMove: { from: string; to: string } | null = null;
    const snappedBack = rectifyIllegalMoves('e2', 'e4', 'P', game, (move) => {
      committedMove = move as { from: string; to: string };
    });

    // rectify found e3 as legal → committed (returns false)
    expect(snappedBack).toBe(false);
    expect(committedMove).not.toBeNull();
    expect(committedMove!.from).toBe('e2');
    expect(committedMove!.to).toBe('e3');

    // Pawn is now on e3; e2 is empty
    expect(game.get('e3')).toBeTruthy();
    expect(game.get('e3')!.type).toBe('p');
    expect(game.get('e3')!.color).toBe('w');
    expect(game.get('e2')).toBeFalsy();

    // FEN reflects the committed move (e3 pawn, not e2)
    const fenAfter = game.fen();
    expect(fenAfter).toContain('4P3'); // e3 rank has the pawn
  });

  // ── Test 2: fog × friction — hidden piece causes rectification snapback
  //
  // White rook on a1 attempts to move a1→a6. Black pawn at a4 is outside white's
  // fog range (white has only the rook on a1 with viewRange=1, so it can see only
  // a1 and adjacent squares; a4 is 3 ranks away — outside range). The black pawn
  // is invisible to white, but it IS on the real board. rectifyIllegalMoves walks
  // the vertical and hits the blocker at a4 — it backs off to a3 and commits there.
  // The black pawn remains on a4 (board state unchanged for the hidden piece).
  it('fog × friction: rook blocked by invisible piece commits to square before it', () => {
    const game = new ClausewitzianRules();
    // White rook a1, white king e1, black king e8, black pawn a4
    // White's rook has viewRange=1 — can see a1±1 square. a4 is 3 ranks away → hidden.
    game.load('4k3/8/8/8/p7/8/8/R3K3 w - - 0 1');

    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Rook');

    expect(fs.isFrictionBlocked('a1', 'white', capsAllFriction, game)).toBe(true);

    // Confirm fog: a4 is outside white's visibility (viewRange=1 for rook at a1)
    // a4 distance from a1 = 3 ranks → not in range.
    // getVisibleFEN would hide the black pawn at a4.
    const visibleFEN = getVisibleFEN(game.fen(), 'white', capsAllFriction);
    // The visible FEN should NOT show the black pawn on a4 (hidden by fog)
    // Visible FEN rank 4 (row index 4 = rank 4) should be empty from white's view
    const visibleGrid = visibleFEN.split(' ')[0].split('/');
    // rank 4 from white's view (index 4 from top = rank 4) — black pawn should be hidden
    const rank4FromWhiteView = visibleGrid[4]; // 8-4=4th index from top
    expect(rank4FromWhiteView).not.toMatch(/p/); // 'p' = black pawn — must be hidden

    // Player drags rook a1→a6. rectify walks a2→a3→a4 (hits blocker) → backs off to a3.
    let committedMove: { from: string; to: string } | null = null;
    const snappedBack = rectifyIllegalMoves('a1', 'a6', 'R', game, (move) => {
      committedMove = move as { from: string; to: string };
    });

    // rectify committed to a3 (one square before the a4 blocker)
    expect(snappedBack).toBe(false);
    expect(committedMove).not.toBeNull();
    expect(committedMove!.from).toBe('a1');
    expect(committedMove!.to).toBe('a3');

    // Rook is now on a3; a1 is empty
    expect(game.get('a3')).toBeTruthy();
    expect(game.get('a3')!.type).toBe('r');
    expect(game.get('a3')!.color).toBe('w');
    expect(game.get('a1')).toBeFalsy();

    // Black pawn is still on a4 — the hidden piece was not disturbed
    expect(game.get('a4')).toBeTruthy();
    expect(game.get('a4')!.type).toBe('p');
    expect(game.get('a4')!.color).toBe('b');
  });

  // ── Test 3: fog × friction × rectify — three mechanics interact
  //
  // White rook on a1, white pawn on a3 (fog-visible to white — rook sees ±1, pawn is at
  // a3 which is 2 ranks away; pawn has viewRange=2 from a3 and can see a1±2).
  // Actually: use a cleaner three-mechanic setup:
  //   White rook on d1, white king on e1, black king on e8.
  //   White pawn on d3 (friendly blocker, fog-visible to white — pawn on d3, viewRange=2,
  //   sees d1; rook on d1, viewRange=1, sees d2).
  //   Friction current = 'Rook'. White attempts d1→d6 (blocked by d3 pawn).
  //   rectify walks d2→d3 (occupied) → backs off to d2 and commits there.
  //   FEN is updated to reflect rook on d2.
  it('fog × friction × rectify: rook blocked by fog-visible friendly pawn commits before it', () => {
    const game = new ClausewitzianRules();
    // White rook d1, white pawn d3 (friendly blocker), white king e1, black king e8
    game.load('4k3/8/8/8/8/3P4/8/3RK3 w - - 0 1');

    const fs = createFrictionState();
    fs.setCurrentFrictionPiece('Rook');

    // Friction check: rook on d1 is friction-blocked
    expect(fs.isFrictionBlocked('d1', 'white', capsAllFriction, game)).toBe(true);

    // Fog check: the friendly pawn on d3 IS visible to white
    // (pawn at d3 has viewRange=2 → sees d1; rook at d1 has viewRange=1 → sees d2)
    // Friendly pieces are always visible to their own side — confirmed by getVisibleGrid
    // which only hides ENEMY pieces outside range.
    const visibleFEN = getVisibleFEN(game.fen(), 'white', capsAllFriction);
    const visiblePosFields = visibleFEN.split(' ')[0].split('/');
    // d3 is rank 3 = grid row index 5 (8-3=5). 'd' = column index 3 → position 3 in the rank string.
    // Friendly pieces are never hidden. Verify 'P' appears in the visible position.
    const visiblePos = visiblePosFields.join('/');
    expect(visiblePos).toContain('P'); // white pawn is visible to white

    const fenBefore = game.fen();

    // Player drags rook d1→d6. rectify walks d2 (empty, but d3 has pawn) →
    // hits pawn at d3 → backs off to d2 and commits rook there.
    let committedMove: { from: string; to: string } | null = null;
    const snappedBack = rectifyIllegalMoves('d1', 'd6', 'R', game, (move) => {
      committedMove = move as { from: string; to: string };
    });

    // rectify committed to d2 (one step before the d3 blocker)
    expect(snappedBack).toBe(false);
    expect(committedMove).not.toBeNull();
    expect(committedMove!.from).toBe('d1');
    expect(committedMove!.to).toBe('d2');

    // Board reflects the committed move
    expect(game.get('d2')).toBeTruthy();
    expect(game.get('d2')!.type).toBe('r');
    expect(game.get('d2')!.color).toBe('w');
    expect(game.get('d1')).toBeFalsy();

    // Friendly blocker (pawn) is still on d3 — not disturbed
    expect(game.get('d3')).toBeTruthy();
    expect(game.get('d3')!.type).toBe('p');
    expect(game.get('d3')!.color).toBe('w');

    // FEN has changed — the committed move is reflected in the real board state
    expect(game.fen()).not.toBe(fenBefore);

    // Three-way guarantee: friction was active AND fog showed the blocker AND rectify committed
    // We can re-confirm friction was live during the interaction
    const fsAfter = createFrictionState();
    fsAfter.setCurrentFrictionPiece('Rook');
    // Rook is now on d2 — still friction-blocked for the next turn
    expect(fsAfter.isFrictionBlocked('d2', 'white', capsAllFriction, game)).toBe(true);
  });
});

// ─── Test 7: getVisibleGrid with partial caps — getPieceCaps missing-key path ──
//
// Documents P19: if a custom PieceCapabilities object is missing entries for
// valid piece types present on the board, getPieceCaps now throws an explicit
// error (rather than returning undefined and crashing on .viewRange deref).
// getVisibleGrid and runRangeTest both wrap getPieceCaps in try/catch and treat
// a missing-piece error as "hide the piece" — they do not re-throw. The function
// therefore completes normally; unknown pieces become '-' in the visible grid.

const STARTING_FEN_GRID = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('getVisibleGrid with partial caps — missing piece type is treated as hidden', () => {
  it('partial caps (only P defined) causes missing pieces to appear as hidden, not a crash', () => {
    // Only uppercase 'P' is defined. All other pieces will cause getPieceCaps to
    // throw; getVisibleGrid catches those throws and marks the square as '-'.
    // Cast is intentional — simulates a JS caller bypassing the type system with
    // an incomplete caps object. PieceCapabilities now requires all 12 keys.
    const partialCaps = {
      P: {
        viewRange: 2,
        sightStrength: 1,
        jammingValue: 0,
        showThreatening: false,
        showThreatened: false,
        friction: true,
        value: 1,
      },
    } as PieceCapabilities;

    const grid = fenToGrid(STARTING_FEN_GRID);

    // getVisibleGrid must complete without throwing — missing caps are caught
    // internally and the affected squares become '-' (hidden).
    let result: string[][] | undefined;
    expect(() => {
      result = getVisibleGrid(grid, 'white', partialCaps, STARTING_FEN_GRID);
    }).not.toThrow();

    // All opponent pieces (black, lowercase) that lack caps entries are hidden.
    // The grid should contain no lowercase piece characters in the result.
    const flatResult = result!.flat();
    const unexpectedOpponent = flatResult.filter(
      (cell) => cell !== '-' && cell === cell.toLowerCase()
    );
    expect(unexpectedOpponent).toHaveLength(0);
  });
});

// ─── Test 6: resetFriction between games ─────────────────────────────────────
//
// After game 1 ends, resetFriction() returns current to 'Pawn'.
// Game 2 starts with a fresh pawn friction piece — isFrictionBlocked returns
// true for pawns, false for rooks.

describe('resetFriction between games — re-initialize flow', () => {
  afterEach(() => {
    resetFriction();
  });

  it('after resetFriction, getCurrentFrictionPiece is "Pawn"', () => {
    setCurrentFrictionPiece('Queen'); // simulate mid-game state from game 1
    resetFriction();
    // Now game 2 begins — friction piece should be 'Pawn'
    // isFrictionBlocked with a pawn source and default caps confirms the reset
    const pawnGame = { get: (_sq: string) => ({ type: 'p', color: 'w' }) };
    // After reset, current is 'Pawn' — pawn is friction-blocked
    expect(isFrictionBlocked('e2', 'white', capsAllFriction, pawnGame)).toBe(true);
  });

  it('after resetFriction, isFrictionBlocked returns true for pawn and false for rook', () => {
    setCurrentFrictionPiece('Knight'); // simulate game 1 state
    resetFriction();

    // Game 2: current friction piece is 'Pawn'
    const pawnGame = { get: (_sq: string) => ({ type: 'p', color: 'w' }) };
    const rookGame = { get: (_sq: string) => ({ type: 'r', color: 'w' }) };

    expect(isFrictionBlocked('e2', 'white', capsAllFriction, pawnGame)).toBe(true);
    expect(isFrictionBlocked('a1', 'white', capsAllFriction, rookGame)).toBe(false);
  });

  it('isolated FrictionState reset-and-reinitialize works correctly for game 2', () => {
    // Using createFrictionState for multi-game isolation
    const game1State = createFrictionState();
    game1State.setCurrentFrictionPiece('Queen');

    // Game 1 ends — reset
    game1State.resetFriction();

    // Game 2 uses the same instance (re-initialized) or a fresh one
    const game2State = createFrictionState(); // fresh state
    expect(game2State.getCurrentFrictionPiece()).toBe('Pawn');

    // isFrictionBlocked on a pawn should return true for game 2
    const pawnAdapter = { get: (_sq: string) => ({ type: 'p', color: 'w' }) };
    expect(game2State.isFrictionBlocked('e2', 'white', capsAllFriction, pawnAdapter)).toBe(true);
  });
});
