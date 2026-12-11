import { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useGameEvents } from '../hooks/useGameEvents';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';
import { rectifyIllegalMoves } from '../game/rectify';
import { checkScores, checkScoresPass } from '../game/victory';
import {
  createFrictionState,
  resolveFriction,
  setFrictionRandom,
  resetFrictionRandom,
  setCurrentFrictionPiece as fpSetCurrent,
} from '../game/friction';
import { buildFenSequence, computeCaptures } from '../lib/captures';
import { mergeFENs } from '../utils/fenUtils';
import Toast from '../components/Toast';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';
import MatchSummaryModal from './MatchSummaryModal';
import VCDrawerModal from './VCDrawerModal';
import { useAccessibility } from '../hooks/useAccessibility';

const FRICTION_PIECE_CHARS = {
  Pawn: '♟',
  Rook: '♜',
  Bishop: '♝',
  Knight: '♞',
  Queen: '♛',
  King: '♚',
};
const FP_LETTER_MAP = {
  Pawn: 'P',
  Knight: 'N',
  Bishop: 'B',
  Rook: 'R',
  Queen: 'Q',
  King: 'K',
};
const OUTCOME_LETTER_MAP = { normal: 'n', deviated: 'd', blocked: 'b' };
const VCS = ['King Capture', 'Three Check', 'Most Material', 'Most Pieces'];
const _testVC = import.meta.env?.VITE_TEST_VC;
const _pickVCs = (n) => {
  if (_testVC !== undefined && _testVC !== '') {
    return String(_testVC)
      .split(',')
      .map((s) => VCS[parseInt(s.trim(), 10) % VCS.length])
      .slice(0, n);
  }
  const pool = [...VCS];
  const result = [];
  for (let i = 0; i < Math.min(n, pool.length); i++) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool.splice(idx, 1)[0]);
  }
  return result;
};

function formatMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function initials(name) {
  return (name || '?').slice(0, 2).toUpperCase();
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}

function VCProgressBar({ vc, scores, opponentScores }) {
  const barBase = {
    height: 6,
    borderRadius: 'var(--r-pill)',
    background: 'var(--line-2)',
    marginTop: 6,
    overflow: 'hidden',
  };
  const fill = (pct, color) => ({
    height: '100%',
    borderRadius: 'var(--r-pill)',
    background: color,
    width: `${pct}%`,
    transition: 'width 200ms var(--ease-soft)',
  });
  const label = {
    fontFamily: 'var(--font-mono)',
    fontSize: 12,
    color: 'var(--fg-2)',
    marginTop: 4,
  };

  if (vc === 'Three Check') {
    const pct = Math.min(100, ((scores?.vcChecks ?? 0) / 3) * 100);
    const done = (scores?.vcChecks ?? 0) >= 3;
    return (
      <div>
        <div className="cw-label">Checks</div>
        <div style={barBase}>
          <div style={fill(pct, done ? 'var(--sage)' : 'var(--violet)')} />
        </div>
        <div style={label}>{scores?.vcChecks ?? 0} / 3</div>
      </div>
    );
  }
  if (vc === 'Most Material') {
    const mine = scores?.vcMaterial ?? 0;
    const opp = opponentScores?.MATERIAL ?? 0;
    const total = mine + opp;
    const pct = total > 0 ? Math.round((mine / total) * 100) : 50;
    return (
      <div>
        <div className="cw-label">Material</div>
        <div style={barBase}>
          <div style={fill(pct, mine >= opp ? 'var(--sage)' : 'var(--claret)')} />
        </div>
        <div style={label}>{mine} pts</div>
      </div>
    );
  }
  if (vc === 'Most Pieces') {
    const mine = scores?.vcPieces ?? 0;
    const opp = opponentScores?.PIECES ?? 0;
    const total = mine + opp;
    const pct = total > 0 ? Math.round((mine / total) * 100) : 50;
    return (
      <div>
        <div className="cw-label">Pieces</div>
        <div style={barBase}>
          <div style={fill(pct, mine >= opp ? 'var(--sage)' : 'var(--claret)')} />
        </div>
        <div style={label}>{mine}</div>
      </div>
    );
  }
  if (vc === 'King Capture') {
    return (
      <div>
        <div className="cw-label">King Capture</div>
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 16,
            marginTop: 6,
            color: scores?.vcKing ? 'var(--sage)' : 'var(--fg-3)',
          }}
        >
          {scores?.vcKing ? '✓' : '—'}
        </div>
      </div>
    );
  }
  return null;
}

export default function Play() {
  const { isColorblind } = useAccessibility();
  const { playerName, gameId, playerColor, opponentName, isBot } = useConnectionStore();
  const store = useGameStore();
  const {
    actualFEN,
    visibleFEN,
    currentFrictionPiece,
    pieceCapabilities,
    scores,
    opponentScores,
    victoryConditions,
    gameOver,
    isMyTurn,
    maxTurns,
    maxVCs,
    moveNumber,
    moveHistory,
    setupFEN,
    theirStartFEN,
    clock,
    clockPreset,
    setActualFEN,
    setVisibleFEN,
    setVictoryConditions,
    setCurrentFrictionPiece,
    setNextFrictionPiece,
    setScores,
    setGameOver,
    setGameEndReason,
    setSentScores,
    setIsMyTurn,
    setResignedByMe,
    appendMove,
  } = store;

  const rulesRef = useRef(null);
  const frictionRef = useRef(null);
  const vcInitialized = useRef(false);
  const pendingMoveRef = useRef(null);
  const initialScoresSent = useRef(false);

  const [showVC, setShowVC] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [opponentConnected, setOpponentConnected] = useState(true);
  const [lastOpponentChat, setLastOpponentChat] = useState(null);
  const [spectatorReact, setSpectatorReact] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [turnKey, setTurnKey] = useState(0);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [deviationSquare, setDeviationSquare] = useState(null);
  const [displayClock, setDisplayClock] = useState({ white: null, black: null });
  const [fogRevealDone, setFogRevealDone] = useState(false);
  const flaggedRef = useRef(false);
  const historyScrollRef = useRef(null);
  const chatTimeoutRef = useRef(null);
  const reactTimeoutRef = useRef(null);

  const dismissToast = useCallback(() => setToastVisible(false), []);
  const prevIsMyTurnRef = useRef(false);

  useEffect(() => {
    if (isMyTurn && !prevIsMyTurnRef.current) {
      setTurnKey((k) => k + 1);
      setDeviationSquare(null);
    }
    prevIsMyTurnRef.current = isMyTurn;
    document.title =
      isMyTurn && !gameOver ? 'Your turn — Clausewitzian Chess' : 'Clausewitzian Chess';
    return () => {
      document.title = 'Clausewitzian Chess';
    };
  }, [isMyTurn, gameOver]);

  useGameEvents(rulesRef, pendingMoveRef);

  useEffect(() => {
    if (!gameOver) {
      setFogRevealDone(false);
      return;
    }
    const t = setTimeout(() => setFogRevealDone(true), 900);
    return () => clearTimeout(t);
  }, [gameOver]);

  // C22: opponent connection indicator — mark disconnected on opponentdropped.
  useEffect(() => {
    const onDrop = (msg) => {
      if (msg.gameId === gameId) setOpponentConnected(false);
    };
    socket.on('opponentdropped', onDrop);
    return () => socket.off('opponentdropped', onDrop);
  }, [gameId]);

  useEffect(() => {
    const onDowngrade = () => {
      setToastMessage('Hard bot unavailable — playing at Intermediate difficulty instead.');
      setToastVisible(true);
    };
    socket.on('botDifficultyDowngraded', onDowngrade);
    return () => socket.off('botDifficultyDowngraded', onDowngrade);
  }, []);

  // C6: quick-chat — show incoming emoji, auto-clear after 4s.
  useEffect(() => {
    const onChat = (msg) => {
      if (msg.gameId !== gameId) return;
      setLastOpponentChat(msg.emoji);
      clearTimeout(chatTimeoutRef.current);
      chatTimeoutRef.current = setTimeout(() => setLastOpponentChat(null), 4000);
    };
    socket.on('quickchat', onChat);
    return () => {
      socket.off('quickchat', onChat);
      clearTimeout(chatTimeoutRef.current);
    };
  }, [gameId]);

  // C7: spectator reactions — show incoming emoji badge, auto-clear after 3s.
  useEffect(() => {
    const onReact = (msg) => {
      if (msg.gameId !== gameId) return;
      setSpectatorReact({ from: msg.from, emoji: msg.emoji });
      clearTimeout(reactTimeoutRef.current);
      reactTimeoutRef.current = setTimeout(() => setSpectatorReact(null), 3000);
    };
    socket.on('spectatorreact', onReact);
    return () => {
      socket.off('spectatorreact', onReact);
      clearTimeout(reactTimeoutRef.current);
    };
  }, [gameId]);

  // Sync display clock from store when server emits clockSync
  useEffect(() => {
    if (clock) setDisplayClock({ white: clock.white, black: clock.black });
  }, [clock]);

  const playerColorRef = useRef(playerColor);
  useEffect(() => {
    playerColorRef.current = playerColor;
  }, [playerColor]);

  // Client countdown interval — ticks every 100ms on active player's turn
  useEffect(() => {
    if (clockPreset === 'untimed' || clockPreset == null) return;
    if (!isMyTurn || gameOver) return;
    const start = Date.now();
    const id = setInterval(() => {
      const myColor = playerColorRef.current;
      const elapsed = Date.now() - start;
      setDisplayClock((prev) => {
        if (!prev[myColor] && prev[myColor] !== 0) return prev;
        const remaining = Math.max(0, prev[myColor] - elapsed);
        const next = { ...prev, [myColor]: remaining };
        if (remaining === 0 && !flaggedRef.current) {
          flaggedRef.current = true;
          socket.emit('flag', { userId: playerName, gameId, pColor: myColor });
        }
        return next;
      });
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMyTurn, gameOver, clockPreset]);

  const caps = pieceCapabilities || pieceCapabilitiesDefault;

  // Mount: create a fresh FrictionState instance for this game. Each Play mount
  // gets its own instance so two games in the same Node process don't share state.
  useEffect(() => {
    frictionRef.current = createFrictionState();
    frictionRef.current.setCurrentFrictionPiece(null);
    frictionRef.current.setNextFrictionPiece(undefined);
    setCurrentFrictionPiece(null);
    setNextFrictionPiece(undefined); // clear Zustand store to match instance reset above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mount: init game, fog, friction, VC
  useEffect(() => {
    if (!actualFEN) return;
    if (!playerColor) return;
    // After a king capture the FEN is missing one king. chess.js 1.x throws
    // on FENs without both kings, so don't try to re-init the rules engine —
    // the game is already over and the modal is rendering.
    if (gameOver) return;

    let rules;
    try {
      rules = new ClausewitzianRules(actualFEN);
    } catch {
      // FEN unparseable (e.g. king-capture FEN arriving for the receiving
      // player before their gameOver flag has been set). Bail out — the
      // game-over event will fire on the same render cycle and the modal
      // will render on the next re-render.
      return;
    }
    rules.set_max_move_number(maxTurns);
    rules.set_move_number(useGameStore.getState().moveNumber);
    rulesRef.current = rules;

    let fenForFog = actualFEN;
    if (pendingMoveRef.current) {
      const pending = pendingMoveRef.current;
      pendingMoveRef.current = null;
      let pendingResult;
      if (pending === 'pass' || pending?.san === '--') {
        pendingResult = rules.move('pass');
      } else {
        pendingResult = rules.move({
          from: pending.from,
          to: pending.to,
          promotion: pending.promotion,
        });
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

    frictionRef.current.setCurrentFrictionPiece(null);
    frictionRef.current.setNextFrictionPiece(undefined);
    setCurrentFrictionPiece(frictionRef.current.getCurrentFrictionPiece());
    setNextFrictionPiece(frictionRef.current.getNextFrictionPiece());

    if (!vcInitialized.current) {
      setVictoryConditions(_pickVCs(maxVCs ?? 1));
      vcInitialized.current = true;
    }
    setIsMyTurn(rules.turn() === (playerColor === 'white' ? 'w' : 'b'));

    // Emit initial board state so spectators see the position before any moves.
    if (!initialScoresSent.current) {
      initialScoresSent.current = true;
      const initCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;
      // sendscores payload: userId (lowercase d) — server auth checks msg.userId
      socket.emit('sendscores', {
        userId: playerName,
        gameId,
        pColor: playerColor,
        scores: { KINGCAPTURE: 0, THREECHECK: 0, MATERIAL: 0, PIECES: 0 },
        actualFEN,
        myVisibleFEN: getVisibleFEN(actualFEN, playerColor, initCaps),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actualFEN, playerColor]);

  const executeMove = useCallback(
    (move, frictionAnnotation) => {
      if (!rulesRef.current) return;
      const fen = rulesRef.current.fen();
      const currentCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;

      setActualFEN(fen);
      setVisibleFEN(getVisibleFEN(fen, playerColor, currentCaps));
      frictionRef.current.advanceFriction();
      useGameStore
        .getState()
        .setCurrentFrictionPiece(frictionRef.current.getCurrentFrictionPiece());
      useGameStore.getState().setNextFrictionPiece(frictionRef.current.getNextFrictionPiece());

      const newScores = { ...useGameStore.getState().scores };
      const isDual = useGameStore.getState().dualKingCapture;
      checkScores(move, newScores, rulesRef.current, currentCaps, isDual, () =>
        rulesRef.current?.forceEnd()
      );
      setScores(newScores);
      useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());
      appendMove(move.san);

      socket.emit('move', {
        userId: playerName,
        move,
        gameId,
        board: fen,
        friction: frictionAnnotation,
      });
      // sendscores payload: userId (lowercase d) — server auth checks msg.userId
      socket.emit('sendscores', {
        userId: playerName,
        gameId,
        pColor: playerColor,
        scores: {
          KINGCAPTURE: newScores.vcKing,
          THREECHECK: newScores.vcChecks,
          MATERIAL: newScores.vcMaterial,
          PIECES: newScores.vcPieces,
        },
        actualFEN: fen,
        myVisibleFEN: getVisibleFEN(fen, playerColor, currentCaps),
      });

      const currentVCs = useGameStore.getState().victoryConditions;
      if (currentVCs.includes('King Capture') && newScores.vcKing) {
        // kingcapture payload: userId (lowercase d) — server auth checks msg.userId
        socket.emit('kingcapture', {
          userId: playerName,
          gameId,
          pColor: playerColor,
          conditions: currentVCs,
        });
        // King capture ends the game immediately for the capturing player. chess.js
        // won't report game_over() (pseudo-legal mode, king still on board in FEN), so
        // we set state directly here rather than relying on the game_over() branch below.
        setGameOver(true);
        setGameEndReason('king_capture');
        socket.emit('comparescores', {
          userId: playerName,
          gameId,
          pColor: playerColor,
          scores: {
            KINGCAPTURE: newScores.vcKing,
            THREECHECK: newScores.vcChecks,
            MATERIAL: newScores.vcMaterial,
            PIECES: newScores.vcPieces,
            Conditions: currentVCs,
          },
        });
        setSentScores(true);
        setIsMyTurn(false);
        return;
      }

      setIsMyTurn(false);

      if (rulesRef.current.game_over()) {
        setGameOver(true);
        setGameEndReason('max_turns');
        socket.emit('gameover', { userId: playerName, gameId, board: fen });
        socket.emit('comparescores', {
          userId: playerName,
          gameId,
          pColor: playerColor,
          scores: {
            KINGCAPTURE: newScores.vcKing,
            THREECHECK: newScores.vcChecks,
            MATERIAL: newScores.vcMaterial,
            PIECES: newScores.vcPieces,
            Conditions: currentVCs,
          },
        });
        setSentScores(true);
      }
    },
    [
      gameId,
      playerName,
      playerColor,
      setActualFEN,
      setVisibleFEN,
      setScores,
      setIsMyTurn,
      setGameOver,
      setGameEndReason,
      setSentScores,
      appendMove,
    ]
  );

  const handleDrop = useCallback(
    ({ sourceSquare: from, targetSquare: to }) => {
      if (!isMyTurn || gameOver || !rulesRef.current) return false;

      const piece = rulesRef.current.get(from);
      if (!piece) return false;

      const currentCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;

      setDeviationSquare(null);
      const frictionResult = resolveFriction(
        from,
        playerColor,
        currentCaps,
        rulesRef.current,
        to,
        frictionRef.current
      );
      const frictionAnnotation = frictionResult.frictionPiece
        ? `f${FP_LETTER_MAP[frictionResult.frictionPiece]}${OUTCOME_LETTER_MAP[frictionResult.outcome]}`
        : undefined;

      if (frictionResult.outcome === 'blocked') {
        setToastMessage(`Your ${frictionResult.frictionPiece} was blocked by friction.`);
        setToastVisible(true);
        return false;
      }

      const actualTo = frictionResult.outcome === 'deviated' ? frictionResult.actualMove.to : to;

      if (frictionResult.outcome === 'deviated') {
        setDeviationSquare(actualTo);
        setToastMessage(`Your ${frictionResult.frictionPiece} deviated to ${actualTo}!`);
        setToastVisible(true);
      }

      const isPromotion =
        piece.type === 'p' &&
        ((playerColor === 'white' && actualTo[1] === '8') ||
          (playerColor === 'black' && actualTo[1] === '1'));
      const moveObj = isPromotion ? { from, to: actualTo, promotion: 'q' } : { from, to: actualTo };

      const result = rulesRef.current.move(moveObj);
      if (result) {
        executeMove(result, frictionAnnotation);
        return true;
      }

      // Fog bump: visibleFEN may lack the opponent's king (chess.js 1.x throws on missing kings),
      // so bypass it and rectify directly using the already-fetched piece type.
      const pt = piece.type.toLowerCase();
      if (pt !== 'k' && pt !== 'n') {
        // rectifyIllegalMoves returns true when still blocked; invert for onPieceDrop (false = snap back)
        return !rectifyIllegalMoves(from, to, piece.type, rulesRef.current, (move) =>
          executeMove(move, frictionAnnotation)
        );
      }
      return false;
    },
    [isMyTurn, gameOver, playerColor, executeMove]
  );

  // Test-only escape hatch — exposed under VITE_TEST_MODE so Playwright can
  // bypass dnd-kit when its pointer-collision detection misses a drop target
  // (notably: dropping onto a square already occupied by an opponent piece,
  // which is required by the king-capture E2E flow). NOT for production use.
  useEffect(() => {
    if (!import.meta.env.VITE_TEST_MODE) return;
    window.__onPieceDrop = (from, to) => handleDrop({ sourceSquare: from, targetSquare: to });
    return () => {
      delete window.__onPieceDrop;
    };
  }, [handleDrop]);

  // Test-only friction overrides — kept in sync between the module singleton and Zustand store.
  // window.__frictionOverride(piece) — sets the friction piece (FrictionPieceValue | null)
  // window.__setFrictionRandom(fn) — overrides the RNG used by resolveFriction (pass ()=>0.5 for deviated)
  // window.__resetFrictionRandom() — restores Math.random
  useEffect(() => {
    if (!import.meta.env.VITE_TEST_MODE) return;
    window.__frictionOverride = (fp) => {
      frictionRef.current.setCurrentFrictionPiece(fp ?? null);
      fpSetCurrent(fp ?? null);
      setCurrentFrictionPiece(frictionRef.current.getCurrentFrictionPiece());
    };
    window.__setFrictionRandom = (fn) => setFrictionRandom(fn);
    window.__resetFrictionRandom = () => resetFrictionRandom();
    return () => {
      delete window.__frictionOverride;
      delete window.__setFrictionRandom;
      delete window.__resetFrictionRandom;
    };
  }, [setCurrentFrictionPiece]);

  const handlePass = useCallback(() => {
    if (!isMyTurn || gameOver || !rulesRef.current) return;
    const result = rulesRef.current.move('pass');
    if (!result) return;

    const fen = rulesRef.current.fen();
    const currentCaps = useGameStore.getState().pieceCapabilities || pieceCapabilitiesDefault;

    // Capture friction piece before advancing — annotation records the piece active this turn.
    const priorFP = frictionRef.current.getCurrentFrictionPiece();
    const passAnnotation = priorFP ? `f${FP_LETTER_MAP[priorFP]}n` : undefined;

    setActualFEN(fen);
    setVisibleFEN(getVisibleFEN(fen, playerColor, currentCaps));
    frictionRef.current.advanceFriction();
    useGameStore.getState().setCurrentFrictionPiece(frictionRef.current.getCurrentFrictionPiece());
    useGameStore.getState().setNextFrictionPiece(frictionRef.current.getNextFrictionPiece());

    const newScores = { ...useGameStore.getState().scores };
    checkScoresPass(newScores, rulesRef.current);
    setScores(newScores);
    useGameStore.getState().setMoveNumber(rulesRef.current.get_move_number());
    appendMove('--');

    socket.emit('move', {
      userId: playerName,
      move: 'pass',
      gameId,
      board: fen,
      friction: passAnnotation,
    });
    // sendscores payload: userId (lowercase d) — server auth checks msg.userId
    socket.emit('sendscores', {
      userId: playerName,
      gameId,
      pColor: playerColor,
      scores: {
        KINGCAPTURE: newScores.vcKing,
        THREECHECK: newScores.vcChecks,
        MATERIAL: newScores.vcMaterial,
        PIECES: newScores.vcPieces,
      },
      actualFEN: fen,
      myVisibleFEN: getVisibleFEN(fen, playerColor, currentCaps),
    });

    setIsMyTurn(false);

    if (rulesRef.current.game_over()) {
      const currentVCs = useGameStore.getState().victoryConditions;
      setGameOver(true);
      setGameEndReason('max_turns');
      socket.emit('gameover', { userId: playerName, gameId, board: fen });
      socket.emit('comparescores', {
        userId: playerName,
        gameId,
        pColor: playerColor,
        scores: {
          KINGCAPTURE: newScores.vcKing,
          THREECHECK: newScores.vcChecks,
          MATERIAL: newScores.vcMaterial,
          PIECES: newScores.vcPieces,
          Conditions: currentVCs,
        },
      });
      setSentScores(true);
    }
  }, [
    isMyTurn,
    gameOver,
    gameId,
    playerName,
    playerColor,
    setActualFEN,
    setVisibleFEN,
    setScores,
    setIsMyTurn,
    setGameOver,
    setGameEndReason,
    setSentScores,
    appendMove,
  ]);

  const handleResign = useCallback(() => {
    // Resign flow: emit resign → comparescores in sequence. The opponent receives
    // resign via makeOnResign (sets gameOver immediately) then comparescores via
    // makeOnCompareScores (updates scores, replies with their own comparescores via
    // the !sentScores guard). The reply arrives here via makeOnCompareScores, which
    // updates oppScores and sets the final modal state. The opponent's modal shows
    // "waiting for opponent scores" briefly between the two events — this is correct.
    socket.emit('resign', { userId: playerName, gameId });
    const currentState = useGameStore.getState();
    socket.emit('comparescores', {
      userId: playerName,
      gameId,
      pColor: playerColor,
      scores: {
        KINGCAPTURE: currentState.scores.vcKing,
        THREECHECK: currentState.scores.vcChecks,
        MATERIAL: currentState.scores.vcMaterial,
        PIECES: currentState.scores.vcPieces,
        Conditions: currentState.victoryConditions,
      },
    });
    setSentScores(true);
    setResignedByMe(true);
    setGameEndReason('resign');
    setGameOver(true);
  }, [
    gameId,
    playerName,
    playerColor,
    setSentScores,
    setResignedByMe,
    setGameEndReason,
    setGameOver,
  ]);

  const handleQuickChat = useCallback(
    (emoji) => {
      socket.emit('quickchat', { userId: playerName, gameId, emoji });
    },
    [gameId, playerName]
  );

  const initialFENForCaptures = useMemo(() => {
    if (!setupFEN || !theirStartFEN || !playerColor) return null;
    try {
      return mergeFENs(setupFEN, theirStartFEN, playerColor);
    } catch {
      return null;
    }
  }, [setupFEN, theirStartFEN, playerColor]);

  const captured = useMemo(() => {
    if (!moveHistory?.length || !initialFENForCaptures) return { white: [], black: [] };
    try {
      return computeCaptures(buildFenSequence(moveHistory, initialFENForCaptures));
    } catch {
      return { white: [], black: [] };
    }
  }, [moveHistory, initialFENForCaptures]);

  const fpChar = currentFrictionPiece ? (FRICTION_PIECE_CHARS[currentFrictionPiece] ?? '?') : '?';

  // Tint squares of the frozen piece type so the player can't miss them on the board.
  const frozenSquareStyles = useMemo(() => {
    if (!currentFrictionPiece || !visibleFEN) return {};
    const FEN_CHAR = { Pawn: 'p', Knight: 'n', Bishop: 'b', Rook: 'r', Queen: 'q', King: 'k' };
    const fenChar =
      playerColor === 'white'
        ? (FEN_CHAR[currentFrictionPiece] ?? '').toUpperCase()
        : (FEN_CHAR[currentFrictionPiece] ?? '');
    if (!fenChar) return {};
    const styles = {};
    const ranks = visibleFEN.split(' ')[0].split('/');
    for (let ri = 0; ri < 8; ri++) {
      let fi = 0;
      for (const ch of ranks[ri]) {
        if (ch >= '1' && ch <= '8') {
          fi += parseInt(ch, 10);
        } else {
          if (ch === fenChar) {
            styles[`${'abcdefgh'[fi]}${8 - ri}`] = {
              backgroundColor: isColorblind ? 'rgba(0, 102, 255, 0.35)' : 'rgba(210, 50, 50, 0.35)',
            };
          }
          fi++;
        }
      }
    }
    return styles;
  }, [currentFrictionPiece, visibleFEN, playerColor, isColorblind]);

  const currentMoveNum = rulesRef.current?.get_move_number() ?? moveNumber ?? 1;
  const glowClass = gameOver ? 'cw-glow--idle' : isMyTurn ? 'cw-glow--your' : 'cw-glow--their';
  const isTimed = clockPreset && clockPreset !== 'untimed';
  const myClockMs = isTimed ? (displayClock[playerColor] ?? null) : null;
  const oppColor = playerColor === 'white' ? 'black' : 'white';
  const oppClockMs = isTimed ? (displayClock[oppColor] ?? null) : null;
  // Auto-scroll history panel to the latest move when it opens or updates.
  useEffect(() => {
    if (showHistory && historyScrollRef.current) {
      historyScrollRef.current.scrollTop = historyScrollRef.current.scrollHeight;
    }
  }, [moveHistory, showHistory]);

  return (
    <div className="gp-page">
      <div className="cw-page__aurora" />
      <div className={`cw-glow ${glowClass}`} />

      {/* Top register: you ← turn count → opponent */}
      <header className="gp-top">
        <div className="gp-player">
          <div className="cw-avatar cw-avatar--you">{initials(playerName)}</div>
          <div>
            <div className="gp-player__name">{playerName ?? 'You'}</div>
            <div className="gp-player__meta">
              {playerColor ?? '—'} · <span className="cw-mono">your side</span>
            </div>
            {isTimed && (
              <div
                className={`gp-clock${isMyTurn && myClockMs != null && myClockMs < 30000 ? ' gp-clock--urgent' : ''}`}
              >
                {formatMs(myClockMs)}
              </div>
            )}
          </div>
        </div>

        <div className="gp-center">
          <span className="cw-mark">
            <span className="cw-mark__glyph">♞</span>
            <a
              href="https://en.wikipedia.org/wiki/Carl_von_Clausewitz"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'inherit', textDecoration: 'none' }}
            >
              Clausewitzian Chess
            </a>
          </span>
          <div className="gp-center__turn">
            Turn <span className="type-italic-display">{Math.min(currentMoveNum, maxTurns)}</span>{' '}
            of {maxTurns}
          </div>
          <div className="gp-center__progress">
            {Array.from({ length: maxTurns }, (_, i) => (
              <span
                key={i}
                className={
                  i < Math.min(currentMoveNum, maxTurns) ? 'gp-pip gp-pip--done' : 'gp-pip'
                }
              />
            ))}
          </div>
        </div>

        <div
          className={`gp-player gp-player--right${!isMyTurn && !gameOver ? ' gp-player--thinking' : ''}`}
        >
          <div>
            <div className="gp-player__name">
              {opponentName ?? 'Opponent'}
              {isBot && <span className="bot-badge">Bot</span>}
              <span
                className={`cw-conn-dot${opponentConnected ? ' cw-conn-dot--on' : ' cw-conn-dot--off'}`}
                title={opponentConnected ? 'Connected' : 'Disconnected'}
                aria-label={opponentConnected ? 'Opponent connected' : 'Opponent disconnected'}
              />
            </div>
            <div className="gp-player__meta">their side</div>
            {isTimed && (
              <div
                className={`gp-clock${!isMyTurn && oppClockMs != null && oppClockMs < 30000 ? ' gp-clock--urgent' : ''}`}
              >
                {formatMs(oppClockMs)}
              </div>
            )}
          </div>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <div
              className={`cw-avatar cw-avatar--opp${!isMyTurn && !gameOver ? ' cw-avatar--thinking' : ''}`}
            >
              {initials(opponentName)}
            </div>
            {lastOpponentChat && (
              <span className="cw-chat-bubble" aria-live="polite">
                {lastOpponentChat}
              </span>
            )}
          </div>
        </div>

        {/* Settings buttons — inside header grid to avoid absolute overlap */}
        <div className="gp-settings">
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            title="Toggle theme"
            aria-label="Toggle theme"
            onClick={toggleTheme}
          >
            ☾
          </button>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            title="Flip board"
            aria-label="Flip board"
            onClick={() => setBoardFlipped((f) => !f)}
          >
            ⟲
          </button>
          <button
            className="cw-btn cw-btn--danger cw-btn--sm"
            onClick={handleResign}
            disabled={gameOver}
          >
            Resign
          </button>
          <TutorialButton page="play" />
        </div>
      </header>

      {/* Turn pill + friction chip */}
      <div className="gp-state">
        <span
          key={isMyTurn ? turnKey : 0}
          className={`cw-turn cw-turn--${isMyTurn ? 'your' : 'their'}${isMyTurn ? ' cw-turn--flash' : ''}`}
        >
          <span className="cw-turn__dot" />
          {isMyTurn ? 'Your move' : `${opponentName ?? 'Opponent'}'s move`}
        </span>

        {currentFrictionPiece && (
          <span className="cw-friction">
            <span className="cw-friction__label">Friction</span>
            <span className="cw-friction__glyph">{fpChar}</span>
            <span>
              Your <strong>{currentFrictionPiece}s</strong> won't cooperate this turn.
            </span>
          </span>
        )}
      </div>

      {/* Board */}
      <main className="gp-main">
        <Toast message={toastMessage} visible={toastVisible} onDismiss={dismissToast} />
        {visibleFEN || (gameOver && actualFEN) ? (
          <div className={gameOver && !fogRevealDone ? 'gp-fog-reveal' : undefined}>
            <Chessboard
              options={{
                position: gameOver ? (actualFEN ?? visibleFEN) : visibleFEN,
                boardOrientation: boardFlipped
                  ? playerColor === 'white'
                    ? 'black'
                    : 'white'
                  : playerColor || 'white',
                onPieceDrop: handleDrop,
                allowDragging: isMyTurn && !gameOver,
                showNotation: true,
                squareStyles: {
                  ...frozenSquareStyles,
                  ...(deviationSquare
                    ? { [deviationSquare]: { backgroundColor: 'rgba(255, 140, 0, 0.45)' } }
                    : {}),
                },
                darkSquareStyle: isColorblind ? { backgroundColor: '#4a7bbf' } : undefined,
                lightSquareStyle: isColorblind ? { backgroundColor: '#f0f0f0' } : undefined,
                boardStyle: { width: 'min(520px, calc(100vh - 300px))', height: 'auto' },
              }}
            />
          </div>
        ) : (
          <div style={{ color: 'var(--fg-3)', fontSize: 14 }}>Setting up board…</div>
        )}
        {spectatorReact && <div className="gp-spec-react">👤 {spectatorReact.emoji}</div>}
      </main>

      {/* Pass button */}
      <div className="gp-pass">
        <button
          className="cw-btn cw-btn--ghost cw-btn--sm"
          onClick={handlePass}
          disabled={!isMyTurn || gameOver}
        >
          Pass turn
        </button>
      </div>

      {/* Score summary strip */}
      <div className="gp-captures">
        <div className="gp-cap">
          {victoryConditions?.[0] && (
            <VCProgressBar
              vc={victoryConditions[0]}
              scores={scores}
              opponentScores={opponentScores}
            />
          )}
          <div className="gp-cap__list" title="Pieces captured by you">
            {captured.white.length > 0 ? captured.white.join('') : '—'}
          </div>
        </div>
        <div className="gp-lastmove">
          <span className="cw-mono cw-fg-3">
            Victory condition{victoryConditions?.length > 1 ? 's' : ''}:
          </span>
          <span className="cw-mono">{victoryConditions?.join(' + ') ?? '—'}</span>
        </div>
        <div className="gp-cap" style={{ textAlign: 'right' }}>
          {victoryConditions?.[1] && (
            <VCProgressBar
              vc={victoryConditions[1]}
              scores={scores}
              opponentScores={opponentScores}
            />
          )}
          <div className="gp-cap__list" title="Pieces captured by opponent">
            {captured.black.length > 0 ? captured.black.join('') : '—'}
          </div>
        </div>
      </div>

      {/* Move history panel — collapsible */}
      {showHistory && (
        <div className="gp-history-panel" aria-label="Move history">
          <div className="gp-history-panel__scroll" ref={historyScrollRef}>
            {moveHistory.length === 0 ? (
              <span className="gp-history-panel__empty">No moves yet.</span>
            ) : (
              moveHistory.map((move, i) => (
                <span
                  key={i}
                  className={`gp-history-panel__move${i === moveHistory.length - 1 ? ' gp-history-panel__move--latest' : ''}`}
                >
                  <span className="gp-history-panel__num">{i + 1}.</span>
                  {move}
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {/* Bottom drawers */}
      <div className="gp-bottom">
        <button className="cw-drawer-btn" onClick={() => setShowVC(true)}>
          <span className="cw-drawer-btn__icon">◆</span>
          Your victory condition
        </button>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            className="cw-drawer-btn"
            onClick={() => setShowHistory((s) => !s)}
            aria-expanded={showHistory}
          >
            <span className="cw-drawer-btn__icon">≡</span>
            Move history
          </button>
          <button
            className="cw-drawer-btn"
            onClick={() => setShowSettings((s) => !s)}
            aria-expanded={showSettings}
          >
            <span className="cw-drawer-btn__icon">⚙</span>
            Game settings
          </button>
          <button
            className="cw-drawer-btn"
            onClick={() => setShowChat((s) => !s)}
            aria-expanded={showChat}
            disabled={gameOver}
          >
            <span className="cw-drawer-btn__icon">💬</span>
            Quick chat
          </button>
        </div>
      </div>

      {/* Quick-chat emoji palette */}
      {showChat && !gameOver && (
        <div className="gp-chat-palette" aria-label="Quick chat">
          {['👍', '👎', '🤝', '😮', '♟', '⏳'].map((emoji) => (
            <button
              key={emoji}
              className="cw-btn cw-btn--ghost cw-chat-emoji"
              onClick={() => {
                handleQuickChat(emoji);
                setShowChat(false);
              }}
              aria-label={`Send ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* In-game settings summary — collapsible read-only panel */}
      {showSettings && (
        <div className="gp-settings-panel" aria-label="Game settings summary">
          <div className="gp-settings-panel__row">
            <span className="cw-label">
              Victory condition{(victoryConditions?.length ?? 0) > 1 ? 's' : ''}
            </span>
            <span className="cw-mono" style={{ fontSize: 13 }}>
              {victoryConditions?.join(' + ') || '—'}
            </span>
          </div>
          <div className="gp-settings-panel__row">
            <span className="cw-label">Time control</span>
            <span className="cw-mono" style={{ fontSize: 13 }}>
              {clockPreset === 'untimed' || !clockPreset
                ? 'Untimed'
                : clockPreset.charAt(0).toUpperCase() + clockPreset.slice(1)}
            </span>
          </div>
          <div className="gp-settings-panel__row">
            <span className="cw-label">Max turns</span>
            <span className="cw-mono" style={{ fontSize: 13 }}>
              {maxTurns}
            </span>
          </div>
          <div className="gp-settings-panel__row">
            <span className="cw-label">Friction</span>
            <span className="cw-mono" style={{ fontSize: 13 }}>
              {caps && Object.values(caps).some((c) => c.friction) ? 'On' : 'Off'}
            </span>
          </div>
        </div>
      )}

      {showVC && (
        <VCDrawerModal
          victoryConditions={victoryConditions}
          scores={scores}
          onClose={() => setShowVC(false)}
        />
      )}
      {gameOver && fogRevealDone && <MatchSummaryModal />}
      <TutorialBanner page="play" />
      <TutorialTooltip page="play" />
    </div>
  );
}
