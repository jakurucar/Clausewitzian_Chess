/**
 * useGameEvents logic tests.
 *
 * Strategy: the hook itself is entangled with React (useEffect, useNavigate),
 * socket.io, and Zustand — mounting it in vitest would require a full JSDOM +
 * React render tree that isn't wired up here.  Instead we test the exported
 * handler factories (makeOnMove, makeOnSendScores, etc.) directly:
 *
 *   - Zustand stores (work fine outside React — .getState()/.setState() are plain JS)
 *   - ClausewitzianRules (pure TS class)
 *   - Fake rulesRef objects ({ current: ClausewitzianRules | null })
 *
 * If a handler factory changes in useGameEvents.js, the tests break here — that
 * is the point.  Hand-written clones of the production logic are gone.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { useGameStore } from '../store/gameStore';
import { useConnectionStore } from '../store/connectionStore';
import {
  setNextFrictionPiece as fpSetNext,
  resetFriction,
} from '../game/friction';
import {
  makeOnMove,
  makeOnGameOver,
  makeOnSendScores,
  makeOnCompareScores,
  makeOnKingCapture,
  makeOnResign,
  makeOnOpponentDropped,
} from './useGameEvents.handlers';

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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: 'e7e5' });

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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    onMove({ userId: 'alice', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    // Nothing should change — own move was filtered
    expect(useGameStore.getState().actualFEN).toBeNull();
  });

  // -------------------------------------------------------------------------
  // 3b. onMove: wrong gameId is ignored (gameId filter)
  // -------------------------------------------------------------------------
  it('onMove: ignores move with wrong gameId', () => {
    const rules = new ClausewitzianRules();
    rules.move({ from: 'e2', to: 'e4' });
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    onMove({ userId: 'bob', gameId: 'game-WRONG', move: { from: 'e7', to: 'e5' } });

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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    // Capture piece positions before pass (after white's opening pawn move)
    const piecesBefore = rules.fen().split(' ')[0];

    onMove({ userId: 'bob', gameId: 'game-1', move: 'pass' });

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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    expect(rules.game_over()).toBe(true);
    expect(useGameStore.getState().gameEndReason).toBe('max_turns');
    // isMyTurn should NOT be set when game ended
    expect(useGameStore.getState().isMyTurn).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 5b. onMove: move() returning null leaves store unchanged
  // -------------------------------------------------------------------------
  it('onMove: move() returning null (failed move) leaves store unchanged', () => {
    const rules = new ClausewitzianRules();
    // Do NOT advance to black's turn — a move from e7 to e5 will be illegal
    // because it's white's turn, so rules.move() returns null.
    const rulesRef = { current: rules };
    const pendingMoveRef = { current: null as string | null };
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

    onMove({ userId: 'bob', gameId: 'game-1', move: { from: 'e7', to: 'e5' } });

    // move() returned null — nothing in the store should have changed
    expect(useGameStore.getState().actualFEN).toBeNull();
    expect(useGameStore.getState().visibleFEN).toBeNull();
    expect(useGameStore.getState().isMyTurn).toBe(false);
    expect(useGameStore.getState().gameEndReason).toBeNull();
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
    const onMove = makeOnMove(rulesRef, pendingMoveRef, 'alice', 'game-1', 'white');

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

    const onSendScores = makeOnSendScores('alice', 'game-1');
    onSendScores({ userId: 'bob', gameId: 'game-1', scores: { MATERIAL: 7, PIECES: 4 } });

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

    const onSendScores = makeOnSendScores('alice', 'game-1');
    onSendScores({ userId: 'bob', gameId: 'game-1', scores: { MATERIAL: 5 } });
    onSendScores({ userId: 'bob', gameId: 'game-1', scores: { MATERIAL: 7 } });

    const result = useGameStore.getState().opponentScores;
    expect(result?.MATERIAL).toBe(7);
    expect(result?.Condition).toBe('King Capture');
  });

  // -------------------------------------------------------------------------
  // 8b. onSendScores: own message is filtered (userId === playerName)
  // -------------------------------------------------------------------------
  it('onSendScores: ignores message from local player', () => {
    useGameStore.getState().setOpponentScores({ MATERIAL: 3 });

    const onSendScores = makeOnSendScores('alice', 'game-1');
    onSendScores({ userId: 'alice', gameId: 'game-1', scores: { MATERIAL: 99 } });

    // Self-message should be filtered — store unchanged
    expect(useGameStore.getState().opponentScores?.MATERIAL).toBe(3);
  });

  // -------------------------------------------------------------------------
  // 9. onCompareScores: sentScores guard prevents double-emit
  // -------------------------------------------------------------------------
  it('onCompareScores: sentScores flag blocks re-emission on second call', () => {
    let emitCount = 0;
    const fakeSocket = { emit: () => { emitCount++; } };

    const onCompareScores = makeOnCompareScores('alice', 'game-1', fakeSocket);

    // First call: sentScores=false → emits and sets flag
    onCompareScores({ userId: 'bob', gameId: 'game-1', scores: {} });
    expect(emitCount).toBe(1);
    expect(useGameStore.getState().sentScores).toBe(true);

    // Second call: sentScores=true → guard prevents second emit
    onCompareScores({ userId: 'bob', gameId: 'game-1', scores: {} });
    expect(emitCount).toBe(1);  // still 1
  });

  // -------------------------------------------------------------------------
  // 10. onKingCapture: sets gameOver, dualKingCapture, and gameEndReason
  // -------------------------------------------------------------------------
  it('onKingCapture: sets dualKingCapture, gameEndReason=king_capture, gameOver=true', () => {
    const rules = new ClausewitzianRules();
    const rulesRef = { current: rules };

    const onKingCapture = makeOnKingCapture('alice', 'game-1', rulesRef);
    onKingCapture({ userId: 'bob', gameId: 'game-1' });

    const state = useGameStore.getState();
    expect(state.dualKingCapture).toBe(true);
    expect(state.gameEndReason).toBe('king_capture');
    expect(state.gameOver).toBe(true);
    // set_max_move_number('Inf') means game_over() should be false on current position
    // (moveNumber=1 << 300) — confirming the call went through
    expect(rules.game_over()).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 11. onResign: sets gameOver and gameEndReason=resign
  // -------------------------------------------------------------------------
  it('onResign: sets gameEndReason=resign and gameOver=true', () => {
    const onResign = makeOnResign('alice', 'game-1');
    onResign({ userId: 'bob', gameId: 'game-1' });

    expect(useGameStore.getState().gameEndReason).toBe('resign');
    expect(useGameStore.getState().gameOver).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 11a. onResign: self-filter — ignores message from local player
  // -------------------------------------------------------------------------
  it('onResign: self-filter — ignores message from local player', () => {
    const onResign = makeOnResign('alice', 'game-1');
    onResign({ userId: 'alice', gameId: 'game-1' });
    expect(useGameStore.getState().gameOver).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 11b. onResign: stale-gameId — ignores message with wrong gameId
  // -------------------------------------------------------------------------
  it('onResign: stale-gameId — ignores message with wrong gameId', () => {
    const onResign = makeOnResign('alice', 'game-1');
    onResign({ userId: 'bob', gameId: 'game-WRONG' });
    expect(useGameStore.getState().gameOver).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 12. onOpponentDropped: sets gameOver and clears invite state
  // -------------------------------------------------------------------------
  it('onOpponentDropped: sets gameEndReason=opponent_dropped and gameOver=true', () => {
    const onOpponentDropped = makeOnOpponentDropped('game-1');
    onOpponentDropped({ gameId: 'game-1' });

    expect(useGameStore.getState().gameEndReason).toBe('opponent_dropped');
    expect(useGameStore.getState().gameOver).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 12a. onOpponentDropped: stale-gameId — ignores message with wrong gameId
  // -------------------------------------------------------------------------
  it('onOpponentDropped: stale-gameId — ignores message with wrong gameId', () => {
    const onOpponentDropped = makeOnOpponentDropped('game-1');
    onOpponentDropped({ gameId: 'game-WRONG' });
    expect(useGameStore.getState().gameOver).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 13. onGameOver: wrong gameId is ignored
  // -------------------------------------------------------------------------
  it('onGameOver: ignores message with wrong gameId', () => {
    vi.useFakeTimers();
    const onGameOver = makeOnGameOver('game-1', 100);
    onGameOver({ gameId: 'game-WRONG' });
    vi.advanceTimersByTime(200);
    // Wrong gameId — fallback timer never started, store unchanged
    expect(useGameStore.getState().gameOver).toBe(false);
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // 14. onGameOver: fallback fires when comparescores is never received
  // -------------------------------------------------------------------------
  it('onGameOver: fallback sets gameOver=true when comparescores never arrives', () => {
    vi.useFakeTimers();
    const onGameOver = makeOnGameOver('game-1', 100);
    onGameOver({ gameId: 'game-1' });

    // Before delay elapses, gameOver should still be false
    vi.advanceTimersByTime(50);
    expect(useGameStore.getState().gameOver).toBe(false);

    // After delay elapses, fallback fires
    vi.advanceTimersByTime(100);
    expect(useGameStore.getState().gameOver).toBe(true);
    expect(useGameStore.getState().gameEndReason).toBe('max_turns');
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // 15. onGameOver: fallback does not override gameOver already set by comparescores
  // -------------------------------------------------------------------------
  it('onGameOver: fallback is a no-op when comparescores already set gameOver=true', () => {
    vi.useFakeTimers();
    const onGameOver = makeOnGameOver('game-1', 100);
    onGameOver({ gameId: 'game-1' });

    // Simulate comparescores arriving before the fallback fires
    useGameStore.getState().setGameOver(true);
    useGameStore.getState().setGameEndReason('king_capture');

    vi.advanceTimersByTime(200);

    // gameEndReason should stay king_capture — fallback must not overwrite it
    expect(useGameStore.getState().gameEndReason).toBe('king_capture');
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // 16. onGameOver: _cancelFallback clears the timer before it fires
  // -------------------------------------------------------------------------
  it('onGameOver: _cancelFallback prevents the fallback from opening the modal', () => {
    vi.useFakeTimers();
    const onGameOver = makeOnGameOver('game-1', 100);
    onGameOver({ gameId: 'game-1' });

    // Cancel before the delay elapses (simulates component unmount cleanup)
    onGameOver._cancelFallback?.();
    vi.advanceTimersByTime(200);

    expect(useGameStore.getState().gameOver).toBe(false);
    vi.useRealTimers();
  });
});
