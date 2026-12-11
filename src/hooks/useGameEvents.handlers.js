/**
 * Pure handler factories for useGameEvents.
 *
 * Extracted from useGameEvents.js so they can be unit-tested without pulling
 * in socket.io-client (which requires browser globals). useGameEvents.js
 * imports these factories and wires them to the socket inside useEffect.
 *
 * Casing reference — use these consistently when checking sender identity:
 *   All events: msg.userId (camelCase, lowercase d) — matches Play.jsx emits.
 * The server re-broadcasts each event unchanged, so canonical casing is whatever
 * the emitting client sends. Play.jsx is the single source of truth for each event.
 */

import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useLobbyStore } from '../store/lobbyStore';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';
import {
  advanceFriction,
  getCurrentFrictionPiece as fpGetCurrent,
  getNextFrictionPiece as fpGetNext,
} from '../game/friction';

export function makeOnMove(rulesRef, pendingMoveRef, playerName, gameId, playerColor) {
  return function onMove(msg) {
    if (msg.userId === playerName) return;
    if (msg.gameId !== gameId) return;

    if (!rulesRef.current) {
      // rulesRef is null when the game engine hasn't initialized yet (race on
      // first render). Store the move so Play.jsx can drain it after init (P-05).
      if (pendingMoveRef) pendingMoveRef.current = msg.move;
      return;
    }

    const moveData = msg.move;
    let result;
    if (moveData === 'pass' || moveData?.san === '--') {
      result = rulesRef.current.move('pass');
    } else {
      result = rulesRef.current.move({
        from: moveData.from,
        to: moveData.to,
        promotion: moveData.promotion,
      });
    }
    if (!result) return;

    const moveSan = moveData === 'pass' || moveData?.san === '--' ? '--' : (result.san ?? '--');
    useGameStore.getState().appendMove(moveSan);

    const fen = rulesRef.current.fen();
    const caps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;
    useGameStore.getState().setActualFEN(fen);
    useGameStore.getState().setVisibleFEN(getVisibleFEN(fen, playerColor, caps));
    advanceFriction();
    useGameStore.getState().setCurrentFrictionPiece(fpGetCurrent());
    useGameStore.getState().setNextFrictionPiece(fpGetNext());
    // Mirror Play.jsx's executeMove/handlePass: keep gameStore.moveNumber in
    // sync with rulesRef so receiver-side reads see the same value as sender.
    useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());
    // Only return turn to local player if the game hasn't ended (P-06/P-15).
    if (!rulesRef.current.game_over()) {
      useGameStore.getState().setIsMyTurn(true);
    } else {
      // Game ended on opponent's move via max_turns. The capturing-player path
      // (kingcapture) sets its own reason; this branch covers the symmetric
      // max_turns case so the receiver's modal displays "Maximum turns reached."
      // alongside the comparescores that follows.
      if (!useGameStore.getState().gameEndReason) {
        useGameStore.getState().setGameEndReason('max_turns');
      }
    }
  };
}

export function makeOnGameOver(gameId, fallbackDelayMs = 3000) {
  return function onGameOver(msg) {
    if (msg.gameId !== gameId) return;
    // Flag forfeit: server provides reason directly. No comparescores follows
    // (neither client has a move to score), so open the modal immediately
    // rather than waiting for the fallback timer.
    if (msg.reason === 'flag' && !useGameStore.getState().gameEndReason) {
      useGameStore.getState().setGameEndReason('flag');
      useGameStore.getState().setGameOver(true);
    }
    // Prefer not to open the modal here — comparescores arrives immediately
    // after and has the full scores + Condition. Let onCompareScores trigger
    // gameOver so the modal always opens with complete data.
    //
    // Fallback: if comparescores is delayed or dropped (network loss, server
    // bug, disconnect timing) the game-over modal would never render. The
    // timer below fires after fallbackDelayMs and forces gameOver=true when
    // comparescores hasn't arrived yet. The modal handles missing opponentScores
    // gracefully ("Waiting for opponent scores…" render path).
    const timer = setTimeout(() => {
      if (!useGameStore.getState().gameOver) {
        if (!useGameStore.getState().gameEndReason) {
          useGameStore.getState().setGameEndReason('max_turns');
        }
        useGameStore.getState().setGameOver(true);
      }
    }, fallbackDelayMs);
    // Cancel the fallback if the current game-over handler is replaced (e.g.
    // the component unmounts and re-registers handlers). The timer id is
    // attached to the closure so the useEffect cleanup in useGameEvents.js can
    // reach it via the returned cancel function.
    onGameOver._cancelFallback = () => clearTimeout(timer);
  };
}

export function makeOnCompareScores(playerName, gameId, emitSocket) {
  return function onCompareScores(msg) {
    if (msg.userId === playerName) return;
    if (msg.gameId !== gameId) return;

    useGameStore.getState().setOpponentScores(msg.scores);
    useGameStore.getState().setGameOver(true);
    // Default game-end reason to 'max_turns' when receiving comparescores
    // without a prior reason — resign and king_capture paths set their own
    // reasons before this fires. Receiver-side flows lacked this previously,
    // leaving the modal's reason-line empty when the opponent's last move
    // (a pass) triggered game_over.
    if (!useGameStore.getState().gameEndReason) {
      useGameStore.getState().setGameEndReason('max_turns');
    }

    const { sentScores } = useGameStore.getState();
    if (!sentScores) {
      const { scores, victoryConditions } = useGameStore.getState();
      const { playerName: pn, gameId: gid, playerColor: pc } = useConnectionStore.getState();
      emitSocket.emit('comparescores', {
        userId: pn,
        gameId: gid,
        pColor: pc,
        scores: {
          KINGCAPTURE: scores.vcKing,
          THREECHECK: scores.vcChecks,
          MATERIAL: scores.vcMaterial,
          PIECES: scores.vcPieces,
          Conditions: victoryConditions,
        },
      });
      useGameStore.getState().setSentScores(true);
    }
  };
}

export function makeOnSendScores(playerName, gameId) {
  return function onSendScores(msg) {
    if (msg.userId === playerName) return;
    if (msg.gameId !== gameId) return;
    // Merge rather than overwrite — sendscores has no Condition field, but
    // comparescores (which arrives at game end) does. Merging preserves it.
    const current = useGameStore.getState().opponentScores;
    useGameStore.getState().setOpponentScores({ ...(current || {}), ...msg.scores });
  };
}

export function makeOnKingCapture(playerName, gameId, rulesRef) {
  return function onKingCapture(msg) {
    if (msg.userId === playerName) return;
    if (msg.gameId !== gameId) return;
    useGameStore.getState().setDualKingCapture(true);
    if (rulesRef.current) rulesRef.current.set_max_move_number('Inf');
    // Opponent captured our king — game is over for us too. gameOver=true opens the
    // modal; the board lock (allowDragging=false) follows from gameOver being true,
    // so the set_max_move_number('Inf') above can't extend play. comparescores is
    // emitted by the capturing player via executeMove; we set opponentScores when it
    // arrives via onCompareScores. Until then the modal shows "Waiting for opponent
    // scores…" which is a valid render state (not a crash).
    useGameStore.getState().setGameEndReason('king_capture');
    useGameStore.getState().setGameOver(true);
  };
}

export function makeOnResign(playerName, gameId) {
  return function onResign(msg) {
    if (msg.userId === playerName) return;
    if (msg.gameId !== gameId) return;
    useGameStore.getState().setGameEndReason('resign');
    useGameStore.getState().setGameOver(true);
  };
}

export function makeOnClockSync(gameId) {
  return function onClockSync(msg) {
    if (msg.gameId !== gameId) return;
    useGameStore.getState().setClockState({ white: msg.white, black: msg.black });
  };
}

export function makeOnOpponentDropped(gameId) {
  return function onOpponentDropped(msg) {
    if (msg.gameId !== gameId) return;
    useGameStore.getState().setGameEndReason('opponent_dropped');
    useGameStore.getState().setGameOver(true);
    // L-11: clear invite state so the Invite button reappears after opponent drops
    useLobbyStore.getState().setInviteState('none');
    useLobbyStore.getState().setPendingInviters([]);
    useLobbyStore.getState().setSentInviteTo(null);
  };
}
