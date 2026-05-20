// @ts-nocheck
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useLobbyStore } from '../store/lobbyStore';
import { showVictories } from '../game/victory';
import { resetFriction } from '../game/friction';

const REASON_LABELS = {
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

  const resignLabel = resignedByMe ? 'You resigned.' : 'Opponent resigned.';
  const won = result && result.myOutcome !== 'NO Victory!';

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
    <div className="mo-backdrop">
      <div className="mo-card" style={{ maxWidth: 480 }}>
        <div
          className="mo-card__icon"
          style={{
            background: won ? 'rgba(127,208,149,0.18)' : 'rgba(220,38,38,0.18)',
            color: won ? 'var(--sage)' : 'var(--claret)',
          }}
        >
          {won ? '♛' : '✕'}
        </div>

        <div>
          <span className="cw-eyebrow" style={{ color: won ? 'var(--sage)' : 'var(--claret)' }}>
            {result ? (won ? 'Victory' : 'Defeat') : 'Game Over'}
          </span>
          <h2 className="mo-card__title" style={{ marginTop: 4 }}>
            {gameEndReason === 'resign'
              ? resignLabel
              : result
                ? (won
                  ? <><em>{result.myOutcome}</em></>
                  : <>Your opponent reached their objective.</>)
                : 'Waiting for opponent scores…'}
          </h2>
          {gameEndReason && gameEndReason !== 'resign' && (
            <p style={{ fontSize: 13, color: 'var(--fg-3)', marginTop: 4 }}>
              {REASON_LABELS[gameEndReason] ?? ''}
            </p>
          )}
        </div>

        {/* VC summary grid */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10,
          padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--r-md)',
        }}>
          <div>
            <div className="cw-label">Your scores</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--cream)', marginTop: 4, lineHeight: 1.7 }}>
              {scores.vcKing ? '✓' : '—'} King Capture<br />
              {scores.vcChecks} / 3 Checks<br />
              {scores.vcMaterial} Material<br />
              {scores.vcPieces} Pieces
            </div>
            {victoryCondition && (
              <div style={{ fontSize: 11, color: 'var(--violet)', marginTop: 6, fontStyle: 'italic' }}>
                Victory condition: {victoryCondition}
              </div>
            )}
          </div>
          {opponentScores && (
            <div>
              <div className="cw-label">Opponent scores</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fg-2)', marginTop: 4, lineHeight: 1.7 }}>
                {opponentScores.KINGCAPTURE ? '✓' : '—'} King Capture<br />
                {opponentScores.THREECHECK} / 3 Checks<br />
                {opponentScores.MATERIAL} Material<br />
                {opponentScores.PIECES} Pieces
              </div>
              {opponentScores.Condition && (
                <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 6, fontStyle: 'italic' }}>
                  Victory condition: {opponentScores.Condition}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mo-card__actions">
          <button className="cw-btn cw-btn--primary" onClick={handleBackToLobby}>
            Back to lobby
          </button>
        </div>
      </div>
    </div>
  );
}
