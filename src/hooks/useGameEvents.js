import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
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

export function useGameEvents(rulesRef) {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();

  useEffect(() => {
    function onMove(msg) {
      if (msg.userId === playerName) return;
      if (msg.gameId !== gameId) return;
      if (!rulesRef.current) return;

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
      useGameStore.getState().setIsMyTurn(true);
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
