// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { getVisibleFEN } from '../game/fog';
import { createFrictionState, setFrictionRandom, resetFrictionRandom } from '../game/friction';
import { pieceCapabilitiesDefault } from '../game/piece-config';

// ─── Pipeline Integration Tests ───────────────────────────────────────────────
//
// These tests verify that two ClausewitzianRules instances — one for Alice
// (white) and one for Bob (black) — remain in sync as moves are applied.
// State divergence between the two clients is the #1 cause of "we see
// different boards" bugs. No other test suite catches it.

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('pipeline — single move round-trip', () => {
  let alice: ClausewitzianRules;
  let bob: ClausewitzianRules;

  beforeEach(() => {
    alice = new ClausewitzianRules();
    bob = new ClausewitzianRules();
  });

  it('Alice and Bob start from identical FEN', () => {
    expect(alice.fen()).toBe(bob.fen());
    expect(alice.fen()).toBe(STARTING_FEN);
  });

  it('after Alice makes e2→e4, applying same move to Bob produces matching FEN', () => {
    alice.move({ from: 'e2', to: 'e4' });
    bob.move({ from: 'e2', to: 'e4' });
    expect(alice.fen()).toBe(bob.fen());
  });

  it("Bob's visible FEN equals getVisibleFEN(alice.fen(), 'black', caps) after e4", () => {
    alice.move({ from: 'e2', to: 'e4' });
    bob.move({ from: 'e2', to: 'e4' });

    // Bob's visible FEN is what black should see given the authoritative state.
    // Compute it independently from alice's FEN to cross-check.
    const expectedBobView = getVisibleFEN(alice.fen(), 'black', pieceCapabilitiesDefault);
    const actualBobView = getVisibleFEN(bob.fen(), 'black', pieceCapabilitiesDefault);

    expect(actualBobView).toBe(expectedBobView);
  });

  it('turn flips on both sides after a white move', () => {
    alice.move({ from: 'e2', to: 'e4' });
    bob.move({ from: 'e2', to: 'e4' });

    expect(alice.turn()).toBe('b');
    expect(bob.turn()).toBe('b');
  });

  it('move number increments correctly on both sides after one full round', () => {
    // White move
    alice.move({ from: 'e2', to: 'e4' });
    bob.move({ from: 'e2', to: 'e4' });

    // Black move — should trigger moveNumber increment on both
    alice.move({ from: 'e7', to: 'e5' });
    bob.move({ from: 'e7', to: 'e5' });

    expect(alice.get_move_number()).toBe(bob.get_move_number());
    expect(alice.get_move_number()).toBe(2);
  });

  it('detects FEN desync — two different moves produce different FENs', () => {
    const alice2 = new ClausewitzianRules();
    const bob2 = new ClausewitzianRules();
    alice2.move({ from: 'e2', to: 'e4' });
    bob2.move({ from: 'd2', to: 'd4' });
    expect(alice2.fen()).not.toBe(bob2.fen()); // explicit divergence check
  });
});

describe('pipeline — multi-move sequence', () => {
  let alice: ClausewitzianRules;
  let bob: ClausewitzianRules;

  // 4-move opening: 1. e4 e5 2. Nf3 Nc6
  const MOVES: Array<{ from: string; to: string }> = [
    { from: 'e2', to: 'e4' },
    { from: 'e7', to: 'e5' },
    { from: 'g1', to: 'f3' },
    { from: 'b8', to: 'c6' },
  ];

  beforeEach(() => {
    alice = new ClausewitzianRules();
    bob = new ClausewitzianRules();
    for (const m of MOVES) {
      alice.move(m);
      bob.move(m);
    }
  });

  it('after 4 moves (2 per side), both FENs match', () => {
    expect(alice.fen()).toBe(bob.fen());
  });

  it("after 4 moves, Alice's visible FEN equals getVisibleFEN(fen, 'white', caps)", () => {
    const authoritative = alice.fen();
    const expected = getVisibleFEN(authoritative, 'white', pieceCapabilitiesDefault);
    const actual = getVisibleFEN(alice.fen(), 'white', pieceCapabilitiesDefault);
    expect(actual).toBe(expected);
  });

  it("after 4 moves, Bob's visible FEN equals getVisibleFEN(fen, 'black', caps)", () => {
    const authoritative = alice.fen();
    const expected = getVisibleFEN(authoritative, 'black', pieceCapabilitiesDefault);
    const actual = getVisibleFEN(bob.fen(), 'black', pieceCapabilitiesDefault);
    expect(actual).toBe(expected);
  });

  it("undo on Alice side — Bob's undo produces matching FEN", () => {
    // Undo the last move (Nc6) on both instances
    alice.undo();
    bob.undo();

    expect(alice.fen()).toBe(bob.fen());
  });
});

describe('pipeline — friction advances in sync', () => {
  it('friction advancement is deterministic from the same seed', () => {
    // Each call to makeSeededRng() returns a fresh counter-based RNG starting
    // from zero. Using separate factory calls prevents manual counter resets
    // and makes each phase's sequence independent and readable.
    const makeSeededRng = () => {
      let c = 0;
      return () => ((c++ * 0.137) % 1);
    };

    // Create state1 with its own RNG sequence
    setFrictionRandom(makeSeededRng());
    const state1 = createFrictionState();
    resetFrictionRandom();

    // Create state2 with a fresh identical-starting sequence
    setFrictionRandom(makeSeededRng());
    const state2 = createFrictionState();
    resetFrictionRandom();

    // Advance state1 ten times with a fresh sequence
    setFrictionRandom(makeSeededRng());
    for (let i = 0; i < 10; i++) {
      state1.setCurrentFrictionPiece(); // no arg → calls getNextFP() internally
    }
    resetFrictionRandom();

    // Advance state2 ten times with a fresh identical-starting sequence
    setFrictionRandom(makeSeededRng());
    for (let i = 0; i < 10; i++) {
      state2.setCurrentFrictionPiece();
    }
    resetFrictionRandom();

    expect(state1.getCurrentFrictionPiece()).toBe(state2.getCurrentFrictionPiece());
  });

  it('isFrictionBlocked returns the same result for both sides given identical state', () => {
    const aliceFriction = createFrictionState();
    const bobFriction = createFrictionState();

    // Set both to 'Rook'
    aliceFriction.setCurrentFrictionPiece('Rook');
    bobFriction.setCurrentFrictionPiece('Rook');

    // Position with a white rook on e4 and both kings present for valid FEN
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/4R3/8/8/4K3 w - - 0 1');

    const aliceBlocked = aliceFriction.isFrictionBlocked(
      'e4',
      'white',
      pieceCapabilitiesDefault,
      game,
    );
    const bobBlocked = bobFriction.isFrictionBlocked(
      'e4',
      'white',
      pieceCapabilitiesDefault,
      game,
    );

    expect(aliceBlocked).toBe(bobBlocked);
    expect(aliceBlocked).toBe(true);
  });
});

describe('pipeline — king tracking stays in sync', () => {
  it('after king moves on both instances, getKings() matches', () => {
    // Use a stripped FEN where the white king can move: king on e1, clear path
    const KING_FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

    const alice = new ClausewitzianRules(KING_FEN);
    const bob = new ClausewitzianRules(KING_FEN);

    // White king e1→d1
    alice.move({ from: 'e1', to: 'd1' });
    bob.move({ from: 'e1', to: 'd1' });

    const aliceKings = alice.getKings();
    const bobKings = bob.getKings();

    expect(aliceKings).toEqual(bobKings);
    expect(aliceKings.w).toBe('d1');
    // Black king not moved — should still be on e8
    expect(aliceKings.b).toBe('e8');
  });
});

describe('pipeline — socket serialization round-trip', () => {
  let alice: ClausewitzianRules;
  let bob: ClausewitzianRules;

  beforeEach(() => {
    alice = new ClausewitzianRules();
    bob = new ClausewitzianRules();
  });

  it('move survives JSON round-trip and produces identical FEN on both sides', () => {
    // Alice makes a move and captures the from/to for transmission
    const move = alice.move({ from: 'e2', to: 'e4' });
    expect(move).not.toBeNull();

    // Simulate socket serialization: app.js relays msg.move as { from, to } object
    // (Play.jsx emits: socket.emit('move', { userId, move: { from, to }, gameId, board }))
    const payload = JSON.parse(JSON.stringify({ move: { from: move!.from, to: move!.to } }));

    // Bob deserializes and applies
    bob.move({ from: payload.move.from, to: payload.move.to });

    expect(alice.fen()).toBe(bob.fen());
  });

  it('promotion move survives JSON round-trip with promotion field intact', () => {
    // Set up a position where white can promote: pawn on a7, kings on corners
    const PRE_PROMOTE_FEN = '7k/P7/8/8/8/8/8/7K w - - 0 1';
    alice = new ClausewitzianRules(PRE_PROMOTE_FEN);
    bob = new ClausewitzianRules(PRE_PROMOTE_FEN);

    // Alice promotes a7→a8=Q
    const move = alice.move({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(move).not.toBeNull();

    // Simulate socket serialization: promotion is nested inside msg.move
    const payload = JSON.parse(
      JSON.stringify({ move: { from: move!.from, to: move!.to, promotion: move!.promotion } }),
    );

    // Promotion field must survive the round-trip
    expect(payload.move.promotion).toBe('q');

    // Bob applies the deserialized move including promotion
    bob.move({ from: payload.move.from, to: payload.move.to, promotion: payload.move.promotion as string });

    expect(alice.fen()).toBe(bob.fen());
  });
});
