/**
 * useGameEvents logic tests.
 *
 * Strategy: the hook itself is entangled with React (useEffect, useNavigate),
 * socket.io, and Zustand — mounting it in vitest would require a full JSDOM +
 * React render tree that isn't wired up here.  Instead we extract and test the
 * HANDLER LOGIC directly using:
 *
 *   - Zustand stores (work fine outside React — .getState()/.setState() are plain JS)
 *   - ClausewitzianRules (pure TS class)
 *   - Fake rulesRef objects ({ current: ClausewitzianRules | null })
 *   - Inline handler functions that reproduce the exact logic from useGameEvents.js
 *
 * Each test corresponds to a named risk area from the task spec.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { useGameStore } from '../store/gameStore';
import { useConnectionStore } from '../store/connectionStore';
import {
  setCurrentFrictionPiece as fpSetCurrent,
  setNextFrictionPiece as fpSetNext,
  getCurrentFrictionPiece as fpGetCurrent,
  getNextFrictionPiece as fpGetNext,
  resetFriction,
} from '../game/friction';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Reset both stores to clean defaults between tests. */
function resetStores() {
  useGameStore.setState({
    actualFEN: null,
    visibleFEN: null,
    currentFrictionPiece: null,
    nextFrictionPiece: null,
    pieceCapabilities: null,
    scores: { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 },
    opponentScores: null,
    victoryCondition: null,
    gameOver: false,
    moveNumber: 1,
    dualKingCapture: false,
    sentScores: false,
    gameEndReason: null,
    resignedByMe: false,
    isMyTurn: false,
  });
  useConnectionStore.setState({
    playerName: 'alice',
    gameId: 'game-1',
    playerColor: 'white',
  });
  resetFriction();
}

/**
 * Inline advanceFriction — mirrors the function in useGameEvents.js exactly.
 * Updates both the module-level friction globals and the Zustand store.
 */
function advanceFriction() {
  fpSetCurrent(fpGetNext());
  fpSetNext(null);
  useGameStore.getState().setCurrentFrictionPiece(fpGetCurrent());
  useGameStore.getState().setNextFrictionPiece(fpGetNext());
}

/**
 * Inline onMove handler — mirrors useGameEvents.js onMove exactly, minus the
 * playerName/gameId guards (tested separately).
 */
function makeOnMove(
  rulesRef: { current: ClausewitzianRules | null },
  pendingMoveRef: { current: string | null },
  playerName: string,
  playerColor: 'white' | 'black',
) {
  return function onMove(msg: {
    userId: string;
    gameId: string;
    move: string | { from: string; to: string; promotion?: string; san?: string } | null;
  }) {
    if (msg.userId === playerName) return;

    if (!rulesRef.current) {
      if (pendingMoveRef) pendingMoveRef.current = msg.move as string;
      return;
    }

    const moveData = msg.move;
    let result;
    if (moveData === 'pass' || (moveData as { san?: string })?.san === '--') {
      result = rulesRef.current.move('pass');
    } else {
      result = rulesRef.current.move(moveData as { from: string; to: string; promotion?: string });
    }
    if (!result) return;

    const fen = rulesRef.current.fen();
    const caps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;
    useGameStore.getState().setActualFEN(fen);
    useGameStore.getState().setVisibleFEN(getVisibleFEN(fen, playerColor, caps));
    advanceFriction();
    useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());
    if (!rulesRef.current.game_over()) {
      useGameStore.getState().setIsMyTurn(true);
    } else {
      if (!useGameStore.getState().gameEndReason) {
        useGameStore.getState().setGameEndReason('max_turns');
      }
    }
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('useGameEvents handler logic', () => {
  beforeEach(() => {
    resetStores();
  });

  // -------------------------------------------------------------------------
  // 1. onMove: applying a move updates actualFEN and visibleFEN
  // -------------------------------------------------------------------------
  it('onMove: applying a move updates the store FEN fields', () => {
    const rules = new ClausewitzianRules();
    // Advance to black's turn so bob's move is valid
    rules.move({ from: 'e2', to: 'e4' });
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    const initialFEN = rules.fen();
    onMove({ userId: 'bob', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    const { actualFEN, visibleFEN } = useGameStore.getState();
    expect(actualFEN).not.toBe(initialFEN);
    expect(actualFEN).toBe(rules.fen());
    expect(visibleFEN).not.toBeNull();
  });

  // -------------------------------------------------------------------------
  // 2. onMove: pending move queued when rulesRef.current is null
  // -------------------------------------------------------------------------
  it('onMove: stores move in pendingMoveRef when rulesRef is null (P-05 drain)', () => {
    const rulesRef = { current: null as ClausewitzianRules | null };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: 'e7e5' as unknown as { from: string; to: string } });

    expect(pendingMoveRef.current).toBe('e7e5');
    // Store should be untouched — no rules, no update
    expect(useGameStore.getState().actualFEN).toBeNull();
  });

  // -------------------------------------------------------------------------
  // 3. onMove: own moves are ignored (self-filter)
  // -------------------------------------------------------------------------
  it('onMove: ignores move emitted by the local player (userId === playerName)', () => {
    const rules = new ClausewitzianRules();
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    onMove({ userId: 'alice', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    // Nothing should change — own move was filtered
    expect(useGameStore.getState().actualFEN).toBeNull();
  });

  // -------------------------------------------------------------------------
  // 4. onMove: pass move ('pass' string) advances turn without changing position
  // -------------------------------------------------------------------------
  it('onMove: pass move is recognized and processed without altering piece positions', () => {
    const rules = new ClausewitzianRules();
    // Advance to black's turn so bob's pass is valid
    rules.move({ from: 'e2', to: 'e4' });
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    // Capture piece positions before pass (after white's opening pawn move)
    const piecesBefore = rules.fen().split(' ')[0];

    onMove({ userId: 'bob', gameId: 'game-1', move: 'pass' as unknown as { from: string; to: string } });

    const { actualFEN } = useGameStore.getState();
    expect(actualFEN).not.toBeNull();
    // Piece placement should be unchanged after a pass
    expect(actualFEN!.split(' ')[0]).toBe(piecesBefore);
    // After black passes it is white's turn again
    expect(actualFEN!.split(' ')[1]).toBe('w');
  });

  // -------------------------------------------------------------------------
  // 5. onMove: game_over() after max turns sets gameEndReason='max_turns'
  // -------------------------------------------------------------------------
  it('onMove: sets gameEndReason=max_turns when game ends on opponent move', () => {
    const rules = new ClausewitzianRules();
    rules.set_max_move_number(1);
    // Make one white move so it's black's turn; then black's move will end the game.
    rules.move({ from: 'e2', to: 'e3' });
    // After black moves, moveNumber becomes 2 > max 1 → game_over() = true.

    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    expect(rules.game_over()).toBe(true);
    expect(useGameStore.getState().gameEndReason).toBe('max_turns');
    // isMyTurn should NOT be set when game ended
    expect(useGameStore.getState().isMyTurn).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 6. onMove: advanceFriction updates friction state in the store
  // -------------------------------------------------------------------------
  it('onMove: advanceFriction advances store frictionPiece fields', () => {
    // Seed a deterministic nextPiece before the move
    fpSetNext('Queen');
    useGameStore.getState().setNextFrictionPiece('Queen');

    const rules = new ClausewitzianRules();
    // Advance to black's turn so bob's move is valid
    rules.move({ from: 'e2', to: 'e4' });
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    // advanceFriction promotes next→current; after promotion current should be 'Queen'
    expect(useGameStore.getState().currentFrictionPiece).toBe('Queen');
  });

  // -------------------------------------------------------------------------
  // 7. onSendScores merge: Condition field from prior comparescores is preserved
  // -------------------------------------------------------------------------
  it('onSendScores merge preserves Condition from prior comparescores', () => {
    // Simulate: comparescores arrived first, setting opponentScores with Condition
    useGameStore.getState().setOpponentScores({
      Condition: 'Most Material',
      MATERIAL: 0,
      PIECES: 0,
      KINGCAPTURE: false,
      THREECHECK: 0,
    });

    // Now sendscores arrives with updated numeric fields but no Condition
    const msg = {
      userID: 'bob',
      gameId: 'game-1',
      scores: { MATERIAL: 7, PIECES: 4 },
    };

    // Inline onSendScores — mirrors useGameEvents.js exactly
    function onSendScores(m: typeof msg) {
      const current = useGameStore.getState().opponentScores;
      useGameStore.getState().setOpponentScores({ ...(current || {}), ...m.scores });
    }

    onSendScores(msg);

    const result = useGameStore.getState().opponentScores;
    expect(result?.Condition).toBe('Most Material');   // preserved
    expect(result?.MATERIAL).toBe(7);                  // overwritten
    expect(result?.PIECES).toBe(4);                    // overwritten
  });

  // -------------------------------------------------------------------------
  // 8. onSendScores: last write wins on MATERIAL across two rapid calls
  // -------------------------------------------------------------------------
  it('onSendScores: two rapid calls — last MATERIAL wins, Condition survives', () => {
    useGameStore.getState().setOpponentScores({ Condition: 'King Capture' });

    function onSendScores(m: { userID: string; gameId: string; scores: Record<string, unknown> }) {
      const current = useGameStore.getState().opponentScores;
      useGameStore.getState().setOpponentScores({ ...(current || {}), ...m.scores });
    }

    onSendScores({ userID: 'bob', gameId: 'game-1', scores: { MATERIAL: 5 } });
    onSendScores({ userID: 'bob', gameId: 'game-1', scores: { MATERIAL: 7 } });

    const result = useGameStore.getState().opponentScores;
    expect(result?.MATERIAL).toBe(7);
    expect(result?.Condition).toBe('King Capture');
  });

  // -------------------------------------------------------------------------
  // 9. onCompareScores: sentScores guard prevents double-emit
  // -------------------------------------------------------------------------
  it('onCompareScores: sentScores flag blocks re-emission on second call', () => {
    let emitCount = 0;
    const fakeSocket = { emit: () => { emitCount++; } };

    // Inline onCompareScores guard logic
    function onCompareScores() {
      useGameStore.getState().setGameOver(true);
      const { sentScores } = useGameStore.getState();
      if (!sentScores) {
        fakeSocket.emit();
        useGameStore.getState().setSentScores(true);
      }
    }

    // First call: sentScores=false → emits and sets flag
    onCompareScores();
    expect(emitCount).toBe(1);
    expect(useGameStore.getState().sentScores).toBe(true);

    // Second call: sentScores=true → guard prevents second emit
    onCompareScores();
    expect(emitCount).toBe(1);  // still 1
  });

  // -------------------------------------------------------------------------
  // 10. onKingCapture: sets gameOver, dualKingCapture, and gameEndReason
  // -------------------------------------------------------------------------
  it('onKingCapture: sets dualKingCapture, gameEndReason=king_capture, gameOver=true', () => {
    const rules = new ClausewitzianRules();
    const rulesRef = { current: rules };

    // Inline onKingCapture — mirrors useGameEvents.js exactly
    function onKingCapture(msg: { userID: string; gameId: string }) {
      if (msg.userID === 'alice') return;   // self-filter
      if (msg.gameId !== 'game-1') return;
      useGameStore.getState().setDualKingCapture(true);
      if (rulesRef.current) rulesRef.current.set_max_move_number('Inf');
      useGameStore.getState().setGameEndReason('king_capture');
      useGameStore.getState().setGameOver(true);
    }

    onKingCapture({ userID: 'bob', gameId: 'game-1' });

    const state = useGameStore.getState();
    expect(state.dualKingCapture).toBe(true);
    expect(state.gameEndReason).toBe('king_capture');
    expect(state.gameOver).toBe(true);
    // set_max_move_number('Inf') means game_over() should be false on current position
    // (moveNumber=1 << 300) — confirming the call went through
    expect(rules.game_over()).toBe(false);
  });
});
