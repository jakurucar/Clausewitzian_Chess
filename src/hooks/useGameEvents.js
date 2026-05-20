import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import {
  makeOnMove,
  makeOnGameOver,
  makeOnCompareScores,
  makeOnSendScores,
  makeOnKingCapture,
  makeOnResign,
  makeOnOpponentDropped,
} from './useGameEvents.handlers';

export function useGameEvents(rulesRef, pendingMoveRef) {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();

  useEffect(() => {
    const onMove = makeOnMove(rulesRef, pendingMoveRef, playerName, gameId, playerColor);
    const onGameOver = makeOnGameOver(gameId);
    const onCompareScores = makeOnCompareScores(playerName, gameId, socket);
    const onSendScores = makeOnSendScores(playerName, gameId);
    const onKingCapture = makeOnKingCapture(playerName, gameId, rulesRef);
    const onResign = makeOnResign(playerName, gameId);
    const onOpponentDropped = makeOnOpponentDropped(gameId);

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
      // Cancel any pending gameover fallback timer so it doesn't fire after
      // the component unmounts or handlers are re-registered.
      onGameOver._cancelFallback?.();
    };
  }, [playerName, gameId, playerColor, rulesRef, navigate]);
}
