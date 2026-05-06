import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useSetupEvents } from '../hooks/useSetupEvents';
import { PIECE_VALUES, positionToFEN, mergeFENs } from '../utils/fenUtils';
import AdminConfigModal from './AdminConfigModal';
import PieceConfigModal from './PieceConfigModal';
import styles from './Setup.module.css';

const PIECE_SYMBOLS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};
const PIECE_NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const PIECE_ORDER = ['K', 'Q', 'R', 'B', 'N', 'P'];
const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

export default function Setup() {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();
  const { maxBudget, maxTurns, meReady, setMeReady, setSetupFEN } = useGameStore();

  const [position, setPosition] = useState({});
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showPieceCfg, setShowPieceCfg] = useState(false);
  const [kingCapMessage, setKingCapMessage] = useState(null);

  useSetupEvents();

  // S-05/S-15: helper reads pieceCapabilities from store at call time — not a hook
  function getPieceValueLive(pieceCode) {
    const caps = useGameStore.getState().pieceCapabilities;
    const typeKey = pieceCode[1].toUpperCase();
    if (caps) {
      const entry = caps[typeKey] ?? caps[typeKey.toLowerCase()];
      if (entry?.value != null) return entry.value;
    }
    return PIECE_VALUES[typeKey] ?? 0;
  }

  // All hooks must be called before any conditional return (Rules of Hooks)
  const boardPosition = useMemo(() => {
    if (!playerColor || Object.keys(position).length === 0) return EMPTY_BOARD_FEN;
    return positionToFEN(position, playerColor);
  }, [position, playerColor]);

  // S-05/S-15: derive budget and pieceCount from position — no separate useState
  const { budget, pieceCount } = useMemo(() => {
    let b = 0;
    let c = 0;
    for (const code of Object.values(position)) {
      b += getPieceValueLive(code);
      c += 1;
    }
    return { budget: b, pieceCount: c };
  // pieceCapabilities not in deps — store is read at call time; position drives recalc
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const naturalOrientation = playerColor ?? 'white';
  const boardOrientation = flipped
    ? (naturalOrientation === 'white' ? 'black' : 'white')
    : naturalOrientation;

  const customSquareStylesAll = useMemo(() => {
    if (!playerColor) return {};
    const sqStyles = {};
    for (let rank = 1; rank <= 8; rank++) {
      const isOpponentZone = playerColor === 'white' ? rank >= 7 : rank <= 2;
      if (isOpponentZone) {
        'abcdefgh'.split('').forEach((f) => {
          sqStyles[`${f}${rank}`] = { backgroundColor: 'rgba(124, 92, 191, 0.12)' };
        });
      }
      const mine = playerColor === 'white' ? rank <= 2 : rank >= 7;
      if (mine) {
        'abcdefgh'.split('').forEach((f) => {
          const sq = `${f}${rank}`;
          if (position[sq]) {
            // S-16: pointer cursor on occupied squares to signal they're removable
            sqStyles[sq] = { ...(sqStyles[sq] ?? {}), cursor: 'pointer' };
          } else if (selectedPiece) {
            sqStyles[sq] = { backgroundColor: 'rgba(201, 162, 39, 0.18)', cursor: 'pointer' };
          }
        });
      }
    }
    return sqStyles;
  }, [selectedPiece, position, playerColor]);

  // S-01: early return after all hooks — component still mounts, just shows loading state
  if (!playerColor) return <div className={styles.loading}>Waiting for color assignment…</div>;

  const colorPrefix = playerColor === 'white' ? 'w' : 'b';

  function isMyZone(square) {
    const rank = parseInt(square[1]);
    return playerColor === 'white' ? rank <= 2 : rank >= 7;
  }

  function handleSquareClick(square) {
    if (!isMyZone(square)) return;

    const occupant = position[square];
    if (occupant) {
      // S-14: zone check on removal — belt-and-suspenders guard
      if (!isMyZone(square)) return;
      const newPos = { ...position };
      delete newPos[square];
      setPosition(newPos);
      setSelectedPiece(null);
      return;
    }

    if (!selectedPiece) return;

    // S-04: cap kings at 1 — show visible feedback on second placement attempt
    const typeChar = selectedPiece[1];
    if (typeChar === 'K') {
      const kingCode = `${colorPrefix}K`;
      if (Object.values(position).includes(kingCode)) {
        setKingCapMessage('Only one King allowed.');
        return;
      }
    }
    setKingCapMessage(null);

    const cost = getPieceValueLive(selectedPiece);
    if (budget + cost > maxBudget) return;
    if (pieceCount >= 16) return;

    setPosition({ ...position, [square]: selectedPiece });
  }

  function handlePieceClick({ square }) {
    handleSquareClick(square);
  }

  const kingCode = `${colorPrefix}K`;
  const hasKing = Object.values(position).includes(kingCode);
  const canStart = hasKing && budget <= maxBudget && !meReady;

  function handleStart() {
    if (!canStart) return;
    // S-09: guard against silent drop when socket is disconnected
    if (!socket.connected) {
      // eslint-disable-next-line no-console
      console.warn('Setup: socket disconnected — readyup not sent');
      return;
    }
    // S-10: use memoized boardPosition instead of calling positionToFEN again
    const fen = boardPosition;
    setSetupFEN(fen);
    setMeReady(true);
    socket.emit('readyup', { userId: playerName, gameId, startFEN: fen, readyup: true });

    const { opponentReady, theirStartFEN, setActualFEN } = useGameStore.getState();
    if (opponentReady && theirStartFEN) {
      const fullFEN = mergeFENs(fen, theirStartFEN, playerColor);
      setActualFEN(fullFEN);
      useConnectionStore.getState().setPhase('play');
      navigate('/play');
    }
  }

  const budgetPct = Math.min((budget / maxBudget) * 100, 100);
  const budgetOver = budget > maxBudget;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={styles.headerSub}>
          {meReady ? 'Waiting for opponent…' : 'Game Setup'}
        </span>
        <div className={styles.headerActions}>
          <button className={styles.cfgBtn} onClick={() => setFlipped((f) => !f)}>⟲ Flip</button>
          <button className={styles.cfgBtn} onClick={() => setShowAdmin(true)}>Admin Config</button>
          <button className={styles.cfgBtn} onClick={() => setShowPieceCfg(true)}>Piece Config</button>
        </div>
      </header>

      <div className={styles.columns}>
        <section className={styles.boardCol}>
          <div className={styles.boardWrap}>
            <Chessboard options={{
              position: boardPosition,
              onSquareClick: ({ square }) => handleSquareClick(square),
              onPieceClick: handlePieceClick,
              boardOrientation,
              allowDragging: false,
              squareStyles: customSquareStylesAll,
            }} />
          </div>

          <div className={styles.sparePanel} data-testid="spare-panel">
            {PIECE_ORDER.map((type) => {
              const code = `${colorPrefix}${type}`;
              const cost = getPieceValueLive(code);
              const isSelected = selectedPiece === code;
              return (
                <button
                  key={code}
                  className={`${styles.spareBtn} ${isSelected ? styles.spareBtnActive : ''}`}
                  onClick={() => setSelectedPiece(isSelected ? null : code)}
                  title={`${PIECE_NAMES[type]} (${cost} pts)`}
                >
                  <span className={styles.spareSym}>{PIECE_SYMBOLS[code]}</span>
                  <span className={styles.spareInfo}>{cost}pt</span>
                </button>
              );
            })}
          </div>

          <div className={styles.budgetRow}>
            <div className={styles.budgetBar}>
              <div
                className={`${styles.budgetFill} ${budgetOver ? styles.budgetOver : ''}`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
            <span className={`${styles.budgetLabel} ${budgetOver ? styles.budgetLabelOver : ''}`}>
              {budget} / {maxBudget} pts
            </span>
          </div>

          <button className={styles.startBtn} onClick={handleStart} disabled={!canStart}>
            {meReady ? 'Waiting…' : 'Start Game'}
          </button>

          {!hasKing && pieceCount > 0 && (
            <p className={styles.hint}>Place a King to enable Start.</p>
          )}
          {/* S-04: visible feedback when a second king placement is attempted */}
          {kingCapMessage && (
            <p className={styles.hintWarning}>{kingCapMessage}</p>
          )}
          {/* S-07: explain disabled Start when opponent lowered maxBudget */}
          {budget > maxBudget && (
            <p className={styles.hintWarning}>
              Opponent changed max budget. Please remove pieces to meet the new limit.
            </p>
          )}
        </section>

        <section className={styles.configCol}>
          <h2 className={styles.colHeading}>Placed Pieces</h2>
          <div className={styles.pieceCountList}>
            {PIECE_ORDER.map((type) => {
              const code = `${colorPrefix}${type}`;
              const count = Object.values(position).filter((p) => p === code).length;
              return (
                <div key={type} className={styles.pieceCountRow}>
                  <span className={styles.pcSym}>{PIECE_SYMBOLS[code]}</span>
                  <span className={styles.pcName}>{PIECE_NAMES[type]}</span>
                  <span className={styles.pcCount}>{count}</span>
                </div>
              );
            })}
          </div>
          <p className={styles.pieceTotals}>
            {pieceCount} pieces · {budget}/{maxBudget} pts · max {maxTurns} turns
          </p>
        </section>
      </div>

      {showAdmin && <AdminConfigModal onClose={() => setShowAdmin(false)} />}
      {showPieceCfg && <PieceConfigModal onClose={() => setShowPieceCfg(false)} />}
    </div>
  );
}
