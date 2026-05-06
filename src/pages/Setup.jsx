import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useSetupEvents } from '../hooks/useSetupEvents';
import { getPieceValue, positionToFEN, mergeFENs } from '../utils/fenUtils';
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
  const [budget, setBudget] = useState(0);
  const [pieceCount, setPieceCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showPieceCfg, setShowPieceCfg] = useState(false);

  useSetupEvents();

  const colorPrefix = playerColor === 'white' ? 'w' : 'b';

  // Pass position object directly so react-chessboard uses its native 'wK'/'bK' piece codes
  // rather than going through FEN string parsing (avoids potential color inversion on flip).
  // Empty board must be an explicit FEN — react-chessboard treats {} as default start position.
  const boardPosition = useMemo(() => {
    return Object.keys(position).length === 0 ? EMPTY_BOARD_FEN : position;
  }, [position]);

  const naturalOrientation = playerColor || 'white';
  const boardOrientation = flipped
    ? (naturalOrientation === 'white' ? 'black' : 'white')
    : naturalOrientation;

  function isMyZone(square) {
    const rank = parseInt(square[1]);
    return playerColor === 'white' ? rank <= 2 : rank >= 7;
  }

  function handleSquareClick(square) {
    if (!isMyZone(square)) return;

    const occupant = position[square];
    if (occupant) {
      const newPos = { ...position };
      delete newPos[square];
      setPosition(newPos);
      setBudget((b) => b - getPieceValue(occupant));
      setPieceCount((c) => c - 1);
      setSelectedPiece(null);
      return;
    }

    if (!selectedPiece) return;

    const cost = getPieceValue(selectedPiece);
    if (budget + cost > maxBudget) return;
    if (pieceCount >= 16) return;

    setPosition({ ...position, [square]: selectedPiece });
    setBudget((b) => b + cost);
    setPieceCount((c) => c + 1);
  }

  // v5 fires onPieceClick for occupied squares; both use { square } destructuring
  function handlePieceClick({ square }) {
    handleSquareClick(square);
  }

  const kingCode = `${colorPrefix}K`;
  const hasKing = Object.values(position).includes(kingCode);
  const canStart = hasKing && budget <= maxBudget && !meReady;

  function handleStart() {
    if (!canStart) return;
    const fen = positionToFEN(position, playerColor);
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

  const customSquareStyles = useMemo(() => {
    const sqStyles = {};
    for (let rank = 1; rank <= 8; rank++) {
      const isOpponentZone = playerColor === 'white' ? rank >= 7 : rank <= 2;
      if (isOpponentZone) {
        'abcdefgh'.split('').forEach((f) => {
          sqStyles[`${f}${rank}`] = { backgroundColor: 'rgba(124, 92, 191, 0.12)' };
        });
      }
      if (selectedPiece) {
        const mine = playerColor === 'white' ? rank <= 2 : rank >= 7;
        if (mine) {
          'abcdefgh'.split('').forEach((f) => {
            const sq = `${f}${rank}`;
            if (!position[sq]) {
              sqStyles[sq] = { backgroundColor: 'rgba(201, 162, 39, 0.18)', cursor: 'pointer' };
            }
          });
        }
      }
    }
    return sqStyles;
  }, [selectedPiece, position, playerColor]);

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
              squareStyles: customSquareStyles,
            }} />
          </div>

          <div className={styles.sparePanel}>
            {PIECE_ORDER.map((type) => {
              const code = `${colorPrefix}${type}`;
              const cost = getPieceValue(code);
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
