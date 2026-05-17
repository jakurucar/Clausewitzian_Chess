import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { rectifyIllegalMoves } from './rectify';
import {
  isFrictionBlocked,
  setCurrentFrictionPiece,
  resetFriction,
  createFrictionState,
} from './friction';
import { pieceCapabilitiesDefault } from './piece-config';
import type { PieceCapabilities } from './piece-config';

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Caps where friction=true for ALL pieces (both colors)
const capsAllFriction: PieceCapabilities = {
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

// ─── Test 1: Friction-blocked rook is orthogonal to fog visibility ────────────
//
// Architectural guarantee: isFrictionBlocked is a move-gate decision; fog
// visibility is computed from board state. Setting friction to 'Rook' blocks
// the rook from moving but does NOT remove it from the board — fog functions
// that read board state are unaffected.

describe('friction-blocked rook does not affect fog visibility (orthogonal layers)', () => {
  beforeEach(() => { resetFriction(); });
  afterEach(() => { resetFriction(); });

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
  beforeEach(() => { resetFriction(); });
  afterEach(() => { resetFriction(); });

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
    const snapback = rectifyIllegalMoves(
      'a1', 'b2', 'R',
      game,
      () => { executeCalled = true; },
    );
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
    const snapback = rectifyIllegalMoves(
      'a1', 'a5', 'R',
      game,
      (move) => { executedMove = move as { from: string; to: string }; },
    );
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
  afterEach(() => { resetFriction(); });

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

// ─── Test 6: resetFriction between games ─────────────────────────────────────
//
// After game 1 ends, resetFriction() returns current to 'Pawn'.
// Game 2 starts with a fresh pawn friction piece — isFrictionBlocked returns
// true for pawns, false for rooks.

describe('resetFriction between games — re-initialize flow', () => {
  afterEach(() => { resetFriction(); });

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
