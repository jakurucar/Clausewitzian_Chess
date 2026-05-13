import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useLobbyStore } from '../store/lobbyStore';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';
import {
  setCurrentFrictionPiece as fpSetCurrent,
  setNextFrictionPiece as fpSetNext,
  getCurrentFrictionPiece as fpGetCurrent,
  getNextFrictionPiece as fpGetNext,
} from '../game/friction';

function advanceFriction() {
  fpSetCurrent(fpGetNext());
  fpSetNext(null);
  useGameStore.getState().setCurrentFrictionPiece(fpGetCurrent());
  useGameStore.getState().setNextFrictionPiece(fpGetNext());
}

// Casing reference — use these consistently when checking sender identity:
//   resign, move, tolobby:      msg.userId  (camelCase, matches Play.jsx emits)
//   comparescores, sendscores,
//   kingcapture:                msg.userID  (uppercase D, matches Play.jsx emits)
// The server re-broadcasts each event unchanged, so canonical casing is whatever
// the emitting client sends. Play.jsx is the single source of truth for each event.

export function useGameEvents(rulesRef, pendingMoveRef) {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();

  useEffect(() => {
    function onMove(msg) {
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
        result = rulesRef.current.move({ from: moveData.from, to: moveData.to, promotion: moveData.promotion });
      }
      if (!result) return;

      const fen = rulesRef.current.fen();
      const caps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;
      useGameStore.getState().setActualFEN(fen);
      useGameStore.getState().setVisibleFEN(getVisibleFEN(fen, playerColor, caps));
      advanceFriction();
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
    }

    function onGameOver(msg) {
      if (msg.gameId !== gameId) return;
      // Don't open the modal here — comparescores arrives immediately after
      // and has the full scores + Condition. Let onCompareScores trigger gameOver
      // so the modal always opens with complete data.
    }

    function onCompareScores(msg) {
      if (msg.userID === playerName) return;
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
        const { scores, victoryCondition } = useGameStore.getState();
        const { playerName: pn, gameId: gid, playerColor: pc } = useConnectionStore.getState();
        socket.emit('comparescores', {
          userID: pn, gameId: gid, pColor: pc,
          scores: {
            KINGCAPTURE: scores.vcKing,
            THREECHECK: scores.vcChecks,
            MATERIAL: scores.vcMaterial,
            PIECES: scores.vcPieces,
            Condition: victoryCondition,
          },
        });
        useGameStore.getState().setSentScores(true);
      }
    }

    function onSendScores(msg) {
      if (msg.userID === playerName) return;
      if (msg.gameId !== gameId) return;
      // Merge rather than overwrite — sendscores has no Condition field, but
      // comparescores (which arrives at game end) does. Merging preserves it.
      const current = useGameStore.getState().opponentScores;
      useGameStore.getState().setOpponentScores({ ...(current || {}), ...msg.scores });
    }

    function onKingCapture(msg) {
      if (msg.userID === playerName) return;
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
    }

    function onResign(msg) {
      if (msg.userId === playerName) return;
      if (msg.gameId !== gameId) return;
      useGameStore.getState().setGameEndReason('resign');
      useGameStore.getState().setGameOver(true);
    }

    function onOpponentDropped(msg) {
      if (msg.gameId !== gameId) return;
      useGameStore.getState().setGameEndReason('opponent_dropped');
      useGameStore.getState().setGameOver(true);
      // L-11: clear invite state so the Invite button reappears after opponent drops
      useLobbyStore.getState().setInviteState('none');
      useLobbyStore.getState().setPendingInvite(null);
      useLobbyStore.getState().setSentInviteTo(null);
    }

    socket.on('move', onMove);
    socket.on('gameover', onGameOver);
    socket.on('comparescores', onCompareScores);
    socket.on('sendscores', onSendScores);
    socket.on('kingcapture', onKingCapture);
    socket.on('resign', onResign);
    socket.on('opponentdropped', onOpponentDropped);

    return () => {
      socket.off('move', onMove);
      socket.off('gameover', onGameOver);
      socket.off('comparescores', onCompareScores);
      socket.off('sendscores', onSendScores);
      socket.off('kingcapture', onKingCapture);
      socket.off('resign', onResign);
      socket.off('opponentdropped', onOpponentDropped);
    };
  }, [playerName, gameId, playerColor, rulesRef, navigate]);
}
