import { useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useGameEvents } from '../hooks/useGameEvents';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';
import { rectifyIllegalMoves } from '../game/rectify';
import { checkScores, checkScoresPass, showVictories } from '../game/victory';
import {
  setCurrentFrictionPiece as fpSetCurrent,
  setNextFrictionPiece as fpSetNext,
  getCurrentFrictionPiece as fpGetCurrent,
  getNextFrictionPiece as fpGetNext,
  getFrictionPieceByVal,
  isFrictionBlocked,
} from '../game/friction';
import GameOverModal from './GameOverModal';
import styles from './Play.module.css';

const FRICTION_PIECE_CHARS = {
  Pawn: '♟', Rook: '♜', Bishop: '♝', Knight: '♞', Queen: '♛', King: '♚',
};
const VCS = ['King Capture', 'Three Check', 'Most Material', 'Most Pieces'];
// TEST_VC env var (Vite exposes as import.meta.env.VITE_TEST_VC): index 0-3 pins the VC for testing.
const _testVC = typeof import.meta !== 'undefined' && import.meta.env?.VITE_TEST_VC;
const _pickVC = () => _testVC !== undefined && _testVC !== ''
  ? VCS[parseInt(_testVC, 10) % 4]
  : VCS[Math.floor(Math.random() * 4)];

function advanceFriction(store) {
  fpSetCurrent(fpGetNext());
  fpSetNext(null);
  store.setCurrentFrictionPiece(fpGetCurrent());
  store.setNextFrictionPiece(fpGetNext());
}

export default function Play() {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();
  const store = useGameStore();
  const {
    actualFEN, visibleFEN, currentFrictionPiece, nextFrictionPiece,
    pieceCapabilities, scores, victoryCondition, gameOver, isMyTurn,
    maxTurns, dualKingCapture,
    setActualFEN, setVisibleFEN, setVictoryCondition,
    setCurrentFrictionPiece, setNextFrictionPiece,
    setScores, setGameOver, setGameEndReason, setSentScores, setIsMyTurn, setResignedByMe,
  } = store;

  const rulesRef = useRef(null);
  const vcInitialized = useRef(false);
  const pendingMoveRef = useRef(null);

  useGameEvents(rulesRef, pendingMoveRef);

  const caps = pieceCapabilities || pieceCapabilitiesDefault;

  // Mount: init game, fog, friction, VC
  useEffect(() => {
    if (!actualFEN) return;
    // playerColor is set asynchronously from the server; guard here mirrors the
    // S-01 guard in Setup.jsx — board init is deferred until color is known.
    if (!playerColor) return;

    const rules = new ClausewitzianRules(actualFEN);
    rules.set_max_move_number(maxTurns);
    // Re-sync the Clausewitzian move counter from the store. chess.js's moveNumber()
    // reads the FEN's full-move field, which diverges from our counter over time.
    rules.set_move_number(useGameStore.getState().moveNumber);
    rulesRef.current = rules;

    // Drain any opponent move that arrived before rulesRef was ready (P-05).
    // The move is applied immediately after the engine is initialized so the
    // board stays in sync. pendingMoveRef is cleared before applying to
    // prevent a re-render from triggering a second drain.
    let fenForFog = actualFEN;
    if (pendingMoveRef.current) {
      const pending = pendingMoveRef.current;
      pendingMoveRef.current = null;
      let pendingResult;
      if (pending === 'pass' || pending?.san === '--') {
        pendingResult = rules.move('pass');
      } else {
        pendingResult = rules.move({ from: pending.from, to: pending.to, promotion: pending.promotion });
      }
      if (pendingResult) {
        fenForFog = rules.fen();
        const drainCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;
        useGameStore.getState().setActualFEN(fenForFog);
        useGameStore.getState().setVisibleFEN(getVisibleFEN(fenForFog, playerColor, drainCaps));
        if (!rules.game_over()) {
          useGameStore.getState().setIsMyTurn(true);
        }
      }
    }

    setVisibleFEN(getVisibleFEN(fenForFog, playerColor, caps));

    fpSetCurrent(null);
    fpSetNext(null);
    setCurrentFrictionPiece(fpGetCurrent());
    setNextFrictionPiece(fpGetNext());

    if (!vcInitialized.current) {
      setVictoryCondition(_pickVC());
      vcInitialized.current = true;
    }
    setIsMyTurn(rules.turn() === (playerColor === 'white' ? 'w' : 'b'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actualFEN, playerColor]);

  const executeMove = useCallback((move) => {
    if (!rulesRef.current) return;
    const fen = rulesRef.current.fen();
    const currentCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;

    setActualFEN(fen);
    setVisibleFEN(getVisibleFEN(fen, playerColor, currentCaps));
    advanceFriction(useGameStore.getState());

    const newScores = { ...useGameStore.getState().scores };
    const isDual = useGameStore.getState().dualKingCapture;
    // checkScores runs only on the local player's moves. Opponent scores are computed
    // on the opponent's client and arrive via sendscores/comparescores. This is
    // intentional — each client is authoritative for its own score state.
    checkScores(move, newScores, rulesRef.current, currentCaps, isDual,
      () => rulesRef.current?.forceEnd());
    setScores(newScores);
    useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());

    socket.emit('move', { move, gameId, board: fen });
    socket.emit('sendscores', {
      userID: playerName, gameId, pColor: playerColor,
      scores: {
        KINGCAPTURE: newScores.vcKing,
        THREECHECK: newScores.vcChecks,
        MATERIAL: newScores.vcMaterial,
        PIECES: newScores.vcPieces,
      },
    });

    // Emit kingcapture only when a king was actually captured this move
    const currentVC = useGameStore.getState().victoryCondition;
    if (currentVC === 'King Capture' && newScores.vcKing) {
      socket.emit('kingcapture', { userID: playerName, gameId, pColor: playerColor, condition: currentVC });
    }

    setIsMyTurn(false);

    if (rulesRef.current.game_over()) {
      setGameOver(true);
      setGameEndReason('max_turns');
      socket.emit('gameover', { gameId, board: fen });
      socket.emit('comparescores', {
        userID: playerName, gameId, pColor: playerColor,
        scores: {
          KINGCAPTURE: newScores.vcKing,
          THREECHECK: newScores.vcChecks,
          MATERIAL: newScores.vcMaterial,
          PIECES: newScores.vcPieces,
          Condition: currentVC,
        },
      });
      setSentScores(true);
    }
  }, [gameId, playerName, playerColor, setActualFEN, setVisibleFEN, setScores,
    setIsMyTurn, setGameOver, setGameEndReason, setSentScores]);

  function handleDrop({ sourceSquare: from, targetSquare: to }) {
    if (!isMyTurn || gameOver || !rulesRef.current) return false;

    const piece = rulesRef.current.get(from);
    if (!piece) return false;

    // Friction-blocked: piece drags freely but snaps back on drop (intentional design)
    if (isFrictionBlocked(from, playerColor, caps, rulesRef.current)) return false;

    // Only pass promotion for pawns reaching the back rank
    const isPromotion = piece.type === 'p' &&
      ((playerColor === 'white' && to[1] === '8') ||
       (playerColor === 'black' && to[1] === '1'));
    const moveObj = isPromotion ? { from, to, promotion: 'q' } : { from, to };

    const result = rulesRef.current.move(moveObj);
    if (result) {
      executeMove(result);
      return true;
    }

    // Rectification: legal on visible board but illegal on actual board.
    // The piece "bounces" to the last reachable square before the hidden blocker.
    // rectifyIllegalMoves returns false when executeMove was called (bounce succeeded),
    // true when no shorter move was possible (snapback). Invert for onPieceDrop semantics.
    if (!visibleFEN) return false;
    try {
      const visRules = new ClausewitzianRules(visibleFEN);
      const visResult = visRules.move(isPromotion ? { from, to, promotion: 'q' } : { from, to });
      if (visResult) {
        return !rectifyIllegalMoves(from, to, visResult.piece, rulesRef.current, executeMove);
      }
    } catch {
      // visibleFEN missing kings — rectification path not applicable
    }

    return false;
  }

  function handlePass() {
    if (!isMyTurn || gameOver || !rulesRef.current) return;
    const result = rulesRef.current.move('pass');
    if (!result) return;

    const fen = rulesRef.current.fen();
    const currentCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;

    setActualFEN(fen);
    setVisibleFEN(getVisibleFEN(fen, playerColor, currentCaps));
    advanceFriction(useGameStore.getState());

    const newScores = { ...useGameStore.getState().scores };
    checkScoresPass(newScores, rulesRef.current);
    setScores(newScores);
    useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());

    socket.emit('move', { move: 'pass', gameId, board: fen });
    socket.emit('sendscores', {
      userID: playerName, gameId, pColor: playerColor,
      scores: {
        KINGCAPTURE: newScores.vcKing, THREECHECK: newScores.vcChecks,
        MATERIAL: newScores.vcMaterial, PIECES: newScores.vcPieces,
      },
    });

    setIsMyTurn(false);

    if (rulesRef.current.game_over()) {
      const currentVC = useGameStore.getState().victoryCondition;
      setGameOver(true);
      setGameEndReason('max_turns');
      socket.emit('gameover', { gameId, board: fen });
      socket.emit('comparescores', {
        userID: playerName, gameId, pColor: playerColor,
        scores: {
          KINGCAPTURE: newScores.vcKing, THREECHECK: newScores.vcChecks,
          MATERIAL: newScores.vcMaterial, PIECES: newScores.vcPieces,
          Condition: currentVC,
        },
      });
      setSentScores(true);
    }
  }

  function handleResign() {
    socket.emit('resign', { userId: playerName, gameId });
    // Emit comparescores so the opponent's onCompareScores fires and their modal
    // can resolve. Without this, the opponent hangs on "Waiting for opponent scores…"
    const currentState = useGameStore.getState();
    socket.emit('comparescores', {
      userID: playerName,
      gameId,
      pColor: playerColor,
      scores: {
        KINGCAPTURE: currentState.scores.vcKing,
        THREECHECK: currentState.scores.vcChecks,
        MATERIAL: currentState.scores.vcMaterial,
        PIECES: currentState.scores.vcPieces,
        Condition: currentState.victoryCondition,
      },
    });
    setSentScores(true);
    setResignedByMe(true);
    setGameEndReason('resign');
    setGameOver(true);
  }

  const turnLabel = isMyTurn ? 'Your turn' : "Opponent's turn";
  const fpChar = currentFrictionPiece ? FRICTION_PIECE_CHARS[currentFrictionPiece] ?? '?' : '?';
  const nfpChar = nextFrictionPiece ? FRICTION_PIECE_CHARS[nextFrictionPiece] ?? '?' : '?';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={`${styles.turnBadge} ${isMyTurn ? styles.myTurn : ''}`}>{turnLabel}</span>
        <span className={styles.headerSub}>Move {rulesRef.current?.get_move_number() ?? 1}</span>
      </header>

      <div className={styles.columns}>
        <section className={styles.boardCol}>
          <div className={styles.boardWrap}>
            {visibleFEN && (
              <Chessboard options={{
                position: visibleFEN,
                boardOrientation: playerColor || 'white',
                onPieceDrop: handleDrop,
                allowDragging: isMyTurn && !gameOver,
              }} />
            )}
            {!visibleFEN && (
              <div className={styles.boardLoading}>Setting up board…</div>
            )}
          </div>
          <div className={styles.actions}>
            <button
              className={styles.passBtn}
              onClick={handlePass}
              disabled={!isMyTurn || gameOver}
            >
              Pass
            </button>
            <button
              className={styles.resignBtn}
              onClick={handleResign}
              disabled={gameOver}
            >
              Resign
            </button>
          </div>
        </section>

        <aside className={styles.panel}>
          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Friction</h3>
            <div className={styles.fpRow}>
              <div className={styles.fpCard}>
                <span className={styles.fpLabel}>Active</span>
                <span className={styles.fpSym}>{fpChar}</span>
                <span className={styles.fpName}>{currentFrictionPiece ?? '—'}</span>
              </div>
              <div className={styles.fpCard}>
                <span className={styles.fpLabel}>Next</span>
                <span className={styles.fpSym}>{nfpChar}</span>
                <span className={styles.fpName}>{nextFrictionPiece ?? '—'}</span>
              </div>
            </div>
          </div>

          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Scores</h3>
            <p className={styles.vcTag}>{victoryCondition ?? '—'}</p>
            <div className={styles.scoreGrid}>
              <span className={styles.scoreLabel}>King Capture</span>
              <span className={styles.scoreVal}>{scores.vcKing ? '✓' : '✗'}</span>
              <span className={styles.scoreLabel}>Checks</span>
              <span className={styles.scoreVal}>{scores.vcChecks}</span>
              <span className={styles.scoreLabel}>Material</span>
              <span className={styles.scoreVal}>{scores.vcMaterial}</span>
              <span className={styles.scoreLabel}>Pieces</span>
              <span className={styles.scoreVal}>{scores.vcPieces}</span>
            </div>
          </div>

          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Move Log</h3>
            <p className={styles.muted}>
              {rulesRef.current?.history().slice(-8).join(' · ') || '—'}
            </p>
          </div>
        </aside>
      </div>

      {gameOver && <GameOverModal />}
    </div>
  );
}
