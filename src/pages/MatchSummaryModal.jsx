import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useLobbyStore } from '../store/lobbyStore';
import { useLastGameStore } from '../store/lastGameStore';
import { showVictories, checkAllVCs } from '../game/victory';
import { resetFriction } from '../game/friction';
import { mergeFENs } from '../utils/fenUtils';
import Toast from '../components/Toast';
import ReplayViewer from '../components/ReplayViewer';
import { toPgn, toJson } from '../lib/pgn';

const REASON_LABELS = {
  opponent_dropped: 'Opponent disconnected.',
  max_turns: 'Maximum turns reached.',
  king_capture: 'King captured.',
  flag: 'Time expired.',
};

export default function MatchSummaryModal() {
  const navigate = useNavigate();
  const backingOff = useRef(false);
  const rematchTimerRef = useRef(null);

  const { playerName, opponentName, gameId, playerColor, setPhase } = useConnectionStore();
  const {
    scores,
    opponentScores,
    victoryConditions,
    gameEndReason,
    resignedByMe,
    actualFEN,
    setupFEN,
    theirStartFEN,
    moveHistory,
    moveNumber,
    pieceCapabilities,
    setGameOver,
    setGameEndReason,
    setSentScores,
    setMeReady,
    setOpponentReady,
    setActualFEN,
    setVisibleFEN,
    setScores,
    setOpponentScores,
    setVictoryConditions,
    setDualKingCapture,
    setIsMyTurn,
    setSetupFEN,
    setTheirStartFEN,
    setResignedByMe,
    resetMoveHistory,
  } = useGameStore();
  const { setInviteState, setPendingInviters, setSentInviteTo } = useLobbyStore();
  const { saveLastGame } = useLastGameStore();

  const initialFEN = useMemo(() => {
    if (setupFEN && theirStartFEN && playerColor) {
      try {
        return mergeFENs(setupFEN, theirStartFEN, playerColor);
      } catch {
        return null;
      }
    }
    return null;
  }, [setupFEN, theirStartFEN, playerColor]);

  const hasReplayData = moveHistory?.length > 0 || !!initialFEN;

  const [showRematchToast, setShowRematchToast] = useState(false);

  const myVCs = victoryConditions ?? [];
  const result =
    opponentScores && myVCs.length > 0 ? showVictories(myVCs, scores, opponentScores) : null;
  const vcProgress = myVCs.length > 0 ? checkAllVCs(myVCs, scores, opponentScores) : [];

  const resignLabel = resignedByMe ? 'You resigned.' : 'Opponent resigned.';
  const won = result && result.myOutcome !== 'NO Victory!';

  useEffect(
    () => () => {
      clearTimeout(rematchTimerRef.current);
    },
    []
  );

  useEffect(() => {
    function onInviteReceived(data) {
      if (data?.from === opponentName) {
        clearTimeout(rematchTimerRef.current);
      }
    }
    socket.on('invitereceived', onInviteReceived);
    return () => socket.off('invitereceived', onInviteReceived);
  }, [opponentName]);

  function handleRematch() {
    socket.emit('sendinvite', opponentName);
    rematchTimerRef.current = setTimeout(() => {
      setShowRematchToast(true);
    }, 4000);
  }

  function handleBackToLobby() {
    // Guard against double-click overwriting the snapshot with cleared state.
    if (backingOff.current) return;
    backingOff.current = true;

    let snapshotFEN = null;
    if (setupFEN && theirStartFEN && playerColor) {
      try {
        snapshotFEN = mergeFENs(setupFEN, theirStartFEN, playerColor);
      } catch (_) {
        snapshotFEN = null;
      }
    }

    saveLastGame({
      opponentName,
      playerColor,
      initialFEN: snapshotFEN,
      finalFEN: actualFEN,
      moves: [...(moveHistory ?? [])],
      moveNumber,
      scores: { ...scores },
      opponentScores: opponentScores ? { ...opponentScores } : null,
      victoryConditions: [...myVCs],
      gameEndReason,
      result: result ?? null,
      pieceCapabilities,
    });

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
    resetMoveHistory();
    setOpponentScores(null);
    setVictoryConditions([]);
    setDualKingCapture(false);
    setIsMyTurn(false);
    setSetupFEN(null);
    setTheirStartFEN(null);
    // L-05: reset invite state so the Invite button reappears when returning to lobby
    setInviteState('none');
    setPendingInviters([]);
    setSentInviteTo(null);
    setPhase('lobby');
    navigate('/lobby');
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadPgn() {
    const meta = {
      gameId,
      playerName,
      opponentName,
      playerColor: playerColor ?? 'white',
      initialFEN,
      gameEndReason,
      victoryConditions: myVCs,
      moveNumber,
    };
    const moves = (moveHistory ?? []).map((san) => (typeof san === 'string' ? { san } : san));
    const text = toPgn(moves, meta);
    triggerDownload(
      new Blob([text], { type: 'application/x-chess-pgn' }),
      `clausewitzian-${gameId}-${Date.now()}.pgn`
    );
  }

  function handleDownloadJson() {
    const meta = {
      gameId,
      playerName,
      opponentName,
      playerColor: playerColor ?? 'white',
      initialFEN,
      gameEndReason,
      victoryConditions: myVCs,
      moveNumber,
    };
    const moves = (moveHistory ?? []).map((san) => (typeof san === 'string' ? { san } : san));
    const text = toJson(moves, meta);
    triggerDownload(
      new Blob([text], { type: 'application/json' }),
      `clausewitzian-${gameId}-${Date.now()}.json`
    );
  }

  return (
    <div className="mo-backdrop">
      <Toast
        message="Opponent already left"
        visible={showRematchToast}
        onDismiss={() => setShowRematchToast(false)}
      />

      <div className="mo-card" style={{ maxWidth: 520 }}>
        {/* ── Section 1: Header ── */}
        <div>
          <div
            className="mo-card__icon"
            style={{
              background: won ? 'rgba(127,208,149,0.18)' : 'rgba(220,38,38,0.18)',
              color: won ? 'var(--sage)' : 'var(--claret)',
            }}
          >
            {won ? '♛' : '✕'}
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="cw-eyebrow" style={{ color: won ? 'var(--sage)' : 'var(--claret)' }}>
                {result ? (won ? 'Victory' : 'Defeat') : 'Game Over'}
              </span>
              {gameId && <span className="ms-game-id">[gameId: {gameId}]</span>}
            </div>
            <h2 className="mo-card__title" style={{ marginTop: 4 }}>
              {gameEndReason === 'resign' ? (
                resignLabel
              ) : result ? (
                won ? (
                  <>
                    <em>{result.myOutcome}</em>
                  </>
                ) : (
                  <>Your opponent reached their objective.</>
                )
              ) : (
                'Waiting for opponent scores…'
              )}
            </h2>
            {gameEndReason && gameEndReason !== 'resign' && (
              <p style={{ fontSize: 13, color: 'var(--fg-3)', marginTop: 4 }}>
                {REASON_LABELS[gameEndReason] ?? ''}
              </p>
            )}
          </div>
        </div>

        {/* ── Section 2: Scores ── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 10,
            padding: 16,
            background: 'rgba(255,255,255,0.03)',
            borderRadius: 'var(--r-md)',
          }}
        >
          <div>
            <div className="cw-label">Your scores</div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                color: 'var(--cream)',
                marginTop: 4,
                lineHeight: 1.7,
              }}
            >
              {scores.vcKing ? '✓' : '—'} King Capture
              <br />
              {scores.vcChecks} / 3 Checks
              <br />
              {scores.vcMaterial} Material
              <br />
              {scores.vcPieces} Pieces
            </div>
            {vcProgress.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="cw-label" style={{ marginBottom: 4 }}>
                  Victory condition:
                </div>
                {vcProgress.map(({ vc, met }) => (
                  <div
                    key={vc}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: met ? 'var(--sage)' : 'var(--fg-3)',
                      marginBottom: 3,
                    }}
                  >
                    <span>{met ? '✓' : '✗'}</span>
                    <span>{vc}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {opponentScores && (
            <div>
              <div className="cw-label">Opponent scores</div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  color: 'var(--fg-2)',
                  marginTop: 4,
                  lineHeight: 1.7,
                }}
              >
                {opponentScores.KINGCAPTURE ? '✓' : '—'} King Capture
                <br />
                {opponentScores.THREECHECK} / 3 Checks
                <br />
                {opponentScores.MATERIAL} Material
                <br />
                {opponentScores.PIECES} Pieces
              </div>
              {(opponentScores.Conditions?.length || opponentScores.Condition) && (
                <div style={{ marginTop: 6 }}>
                  <div className="cw-label" style={{ marginBottom: 2 }}>
                    Victory condition:
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--fg-3)', fontStyle: 'italic' }}>
                    {(opponentScores.Conditions ?? [opponentScores.Condition]).join(' + ')}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Section 3: Replay (collapsible) ── */}
        <details className="ms-replay">
          <summary>Replay</summary>
          <div style={{ marginTop: 12 }}>
            {hasReplayData ? (
              <ReplayViewer
                moves={moveHistory ?? []}
                initialFEN={initialFEN}
                pieceCapabilities={pieceCapabilities}
                playerColor={playerColor}
                showFogToggle={true}
              />
            ) : (
              <p style={{ fontSize: 13, color: 'var(--fg-3)', margin: 0 }}>
                No replay data available.
              </p>
            )}
          </div>
        </details>

        {/* ── Section 4: Export ── */}
        {gameId && (
          <div className="ms-export">
            <button className="cw-btn cw-btn--ghost" onClick={handleDownloadPgn}>
              Download PGN
            </button>
            <button className="cw-btn cw-btn--ghost" onClick={handleDownloadJson}>
              Download JSON
            </button>
          </div>
        )}

        {/* ── Section 5: Actions ── */}
        <div className="mo-card__actions">
          {opponentName && (
            <button className="cw-btn cw-btn--ghost" onClick={handleRematch}>
              Rematch
            </button>
          )}
          <button className="cw-btn cw-btn--primary" onClick={handleBackToLobby}>
            Back to lobby
          </button>
        </div>
      </div>
    </div>
  );
}
