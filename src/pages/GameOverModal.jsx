import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useLobbyStore } from '../store/lobbyStore';
import { showVictories } from '../game/victory';
import { resetFriction } from '../game/friction';
import styles from './GameOverModal.module.css';

const REASON_LABELS = {
  // resign label is dynamic — see resignLabel below (P-13)
  opponent_dropped: 'Opponent disconnected.',
  max_turns: 'Maximum turns reached.',
  king_capture: 'King captured.',
};

export default function GameOverModal() {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor, setPhase } = useConnectionStore();
  const {
    scores, opponentScores, victoryCondition, gameEndReason, resignedByMe,
    setGameOver, setGameEndReason, setSentScores, setMeReady,
    setOpponentReady, setActualFEN, setVisibleFEN,
    setScores, setOpponentScores, setVictoryCondition, setDualKingCapture, setIsMyTurn,
    setSetupFEN, setTheirStartFEN, setResignedByMe,
  } = useGameStore();
  const { setInviteState, setPendingInvite, setSentInviteTo } = useLobbyStore();

  const result = opponentScores && victoryCondition
    ? showVictories(scores, opponentScores, victoryCondition)
    : null;

  // P-13: show the correct resign label depending on who resigned.
  const resignLabel = resignedByMe ? 'You resigned.' : 'Opponent resigned.';

  function handleBackToLobby() {
    socket.emit('tolobby', { userId: playerName, gameId });
    resetFriction();
    setGameOver(false);
    setGameEndReason(null);
    setSentScores(false);
    setResignedByMe(false);
    setMeReady(false);
    setOpponentReady(false);
    setActualFEN(null);
    setVisibleFEN(null);
    setScores({ vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 });
    setOpponentScores(null);
    setVictoryCondition(null);
    setDualKingCapture(false);
    setIsMyTurn(false);
    setSetupFEN(null);
    setTheirStartFEN(null);
    // L-05: reset invite state so the Invite button reappears when returning to lobby
    setInviteState('none');
    setPendingInvite(null);
    setSentInviteTo(null);
    setPhase('lobby');
    navigate('/lobby');
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>Game Over</h2>

        {gameEndReason && gameEndReason !== 'max_turns' && (
          <p className={styles.reason}>
            {gameEndReason === 'resign' ? resignLabel : (REASON_LABELS[gameEndReason] ?? '')}
          </p>
        )}

        {result ? (
          <div className={styles.outcomes}>
            <div className={`${styles.outcome} ${result.myOutcome === 'NO Victory!' ? styles.loss : styles.win}`}>
              <span className={styles.outcomeLabel}>You</span>
              <span className={styles.outcomeResult}>{result.myOutcome}</span>
            </div>
            <div className={`${styles.outcome} ${result.theirOutcome === 'NO Victory!' ? styles.loss : styles.win}`}>
              <span className={styles.outcomeLabel}>Opponent</span>
              <span className={styles.outcomeResult}>{result.theirOutcome}</span>
            </div>
          </div>
        ) : (
          <p className={styles.reason}>Waiting for opponent scores…</p>
        )}

        <div className={styles.scores}>
          <div className={styles.scoreCol}>
            <p className={styles.scoreHeading}>Your Scores</p>
            <p>King Capture: {scores.vcKing ? '✓' : '✗'}</p>
            <p>Checks: {scores.vcChecks}</p>
            <p>Material: {scores.vcMaterial}</p>
            <p>Pieces: {scores.vcPieces}</p>
            <p className={styles.vcLabel}>VC: {victoryCondition}</p>
          </div>
          {opponentScores && (
            <div className={styles.scoreCol}>
              <p className={styles.scoreHeading}>Opponent Scores</p>
              <p>King Capture: {opponentScores.KINGCAPTURE ? '✓' : '✗'}</p>
              <p>Checks: {opponentScores.THREECHECK}</p>
              <p>Material: {opponentScores.MATERIAL}</p>
              <p>Pieces: {opponentScores.PIECES}</p>
              <p className={styles.vcLabel}>VC: {opponentScores.Condition}</p>
            </div>
          )}
        </div>

        <button className={styles.lobbyBtn} onClick={handleBackToLobby}>
          Back to Lobby
        </button>
      </div>
    </div>
  );
}
