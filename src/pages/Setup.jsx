import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useSetupEvents } from '../hooks/useSetupEvents';
import { PIECE_VALUES, positionToFEN, mergeFENs } from '../utils/fenUtils';
import GameSettingsModal from './GameSettingsModal';

const PIECE_SYMBOLS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};
const PIECE_NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const PIECE_ORDER = ['K', 'Q', 'R', 'B', 'N', 'P'];
const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}

// S-05/S-15: reads pieceCapabilities from store at call time — not a hook.
// Module-level so it can be used both inside the component and in useMemo
// dependencies without triggering the react-hooks/exhaustive-deps rule.
function getPieceValueLive(pieceCode) {
  const caps = useGameStore.getState().pieceCapabilities;
  const typeKey = pieceCode[1].toUpperCase();
  if (caps) {
    const entry = caps[typeKey] ?? caps[typeKey.toLowerCase()];
    if (entry?.value != null) return entry.value;
  }
  return PIECE_VALUES[typeKey] ?? 0;
}

export default function Setup({ elementFromPoint = document.elementFromPoint.bind(document) }) {
  const navigate = useNavigate();
  const { playerName, gameId, playerColor } = useConnectionStore();
  const { maxBudget, maxTurns, meReady, setMeReady, setSetupFEN, opponentReady, pieceCapabilities } = useGameStore();

  const [position, setPosition] = useState({});
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsPending, setSettingsPending] = useState(false);
  const [showStartWarning, setShowStartWarning] = useState(false);
  const [kingCapMessage, setKingCapMessage] = useState(null);

  useSetupEvents();

  // Track whether any settings mark is neutral — drives the blinking button.
  // This is a SECOND listener for 'settingsState' alongside the one in
  // useSetupEvents. The split is intentional: useSetupEvents owns store
  // updates (maxTurns, maxBudget, pieceCapabilities); this effect owns the
  // local UI state (settingsPending) that drives the blinking header button.
  // Merging them would couple hook internals to component-specific UI state.
  useEffect(() => {
    function onSettingsState(payload) {
      const { marks } = payload;
      if (!marks) return;
      const isPending = Object.values(marks).some(
        (m) => m.white === 'neutral' || m.black === 'neutral'
      );
      setSettingsPending(isPending);
    }
    socket.on('settingsState', onSettingsState);
    return () => socket.off('settingsState', onSettingsState);
  }, []);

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
  // pieceCapabilities in deps triggers recompute when caps change; getPieceValueLive reads via getState() for freshness.
  // Do NOT remove pieceCapabilities from this array — it looks unused but is load-bearing for dynamic budget recalculation.
  }, [position, pieceCapabilities]);

  const naturalOrientation = playerColor ?? 'white';
  const boardOrientation = flipped
    ? (naturalOrientation === 'white' ? 'black' : 'white')
    : naturalOrientation;

  const customSquareStylesAll = useMemo(() => {
    if (!playerColor) return {};
    const sqStyles = {};
    for (let rank = 1; rank <= 8; rank++) {
      // Opponent's back two ranks — claret tint
      const isOpponentZone = playerColor === 'white' ? rank >= 7 : rank <= 2;
      if (isOpponentZone) {
        'abcdefgh'.split('').forEach((f) => {
          sqStyles[`${f}${rank}`] = { backgroundColor: 'rgba(220,38,38,0.14)' };
        });
      }
      // Player's own back two ranks — violet tint, brighter when piece selected
      const mine = playerColor === 'white' ? rank <= 2 : rank >= 7;
      if (mine) {
        'abcdefgh'.split('').forEach((f) => {
          const sq = `${f}${rank}`;
          if (position[sq]) {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.28)', cursor: 'pointer' };
          } else if (selectedPiece) {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.38)', cursor: 'pointer' };
          } else {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.28)' };
          }
        });
      }
    }
    return sqStyles;
  }, [selectedPiece, position, playerColor]);

  // S-01: early return after all hooks
  if (!playerColor) {
    return (
      <div className="cw-page su-page">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'var(--fg-3)' }}>
          Waiting for color assignment…
        </div>
      </div>
    );
  }

  const colorPrefix = playerColor === 'white' ? 'w' : 'b';

  function isMyZone(square) {
    const rank = parseInt(square[1]);
    return playerColor === 'white' ? rank <= 2 : rank >= 7;
  }

  function handleSquareClick(square) {
    if (meReady) return;
    if (!isMyZone(square)) return;

    const occupant = position[square];
    if (occupant) {
      // Lift the piece: remove from board and select it so it can be placed elsewhere.
      const newPos = { ...position };
      delete newPos[square];
      setPosition(newPos);
      setSelectedPiece(occupant);
      setKingCapMessage(null);
      return;
    }

    if (!selectedPiece) return;

    // S-04: cap kings at 1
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

  function handleDrop(square, piece) {
    if (meReady) return;
    if (!isMyZone(square)) return;

    const typeChar = piece[1];
    if (typeChar === 'K') {
      const kingCode = `${colorPrefix}K`;
      const existingKingSquare = Object.keys(position).find((sq) => position[sq] === kingCode);
      if (existingKingSquare && existingKingSquare !== square) {
        setKingCapMessage('Only one King allowed.');
        return;
      }
    }
    setKingCapMessage(null);

    const cost = getPieceValueLive(piece);
    const existingCost = position[square] ? getPieceValueLive(position[square]) : 0;
    const newBudget = budget - existingCost + cost;
    if (newBudget > maxBudget) return;

    const newCount = position[square] ? pieceCount : pieceCount + 1;
    if (newCount > 16) return;

    setPosition({ ...position, [square]: piece });
  }

  function handleBoardDrop(e) {
    e.preventDefault();
    const piece = e.dataTransfer.getData('piece');
    if (!piece) return;
    const el = elementFromPoint(e.clientX, e.clientY);
    const squareEl = el?.closest('[data-square]');
    if (!squareEl) return;
    handleDrop(squareEl.getAttribute('data-square'), piece);
  }

  const kingCode = `${colorPrefix}K`;
  const hasKing = Object.values(position).includes(kingCode);
  const canStart = hasKing && budget <= maxBudget && !meReady;

  function handleQuit() {
    if (!socket.connected) {
      // eslint-disable-next-line no-console
      console.warn('Setup: socket disconnected — tolobby not sent; server will clean up the game when the socket disconnect event fires');
    } else {
      socket.emit('tolobby', { userId: playerName, gameId });
    }
    useConnectionStore.getState().setPhase('lobby');
    navigate('/lobby');
  }

  function handleStart() {
    if (!canStart) return;
    if (settingsPending) {
      setShowStartWarning(true);
      return;
    }
    if (!socket.connected) {
      // eslint-disable-next-line no-console
      console.warn('Setup: socket disconnected — readyup not sent');
      return;
    }
    const fen = boardPosition;
    setSetupFEN(fen);
    setMeReady(true);
    socket.emit('readyup', { userId: playerName, gameId, startFEN: fen, readyup: true });

    const { theirStartFEN, setActualFEN } = useGameStore.getState();
    if (opponentReady && !theirStartFEN) {
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.warn('Setup: opponentReady=true but theirStartFEN is empty — treating opponent as not ready yet');
      }
      return;
    }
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
    <div className="cw-page su-page">
      <div className="cw-page__aurora" />

      <header className="su-header">
        <span className="cw-mark">
          <span className="cw-mark__glyph">♞</span>
          <a href="https://en.wikipedia.org/wiki/Carl_von_Clausewitz" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>Clausewitzian Chess</a>
        </span>

        <div className="su-steps">
          <span className="su-step">
            <span className="su-step__num">✓</span>Match
          </span>
          <span style={{ color: 'var(--fg-3)' }}>·</span>
          <span className="su-step su-step--active">
            <span className="su-step__num">2</span>Place your pieces
          </span>
          <span style={{ color: 'var(--fg-3)' }}>·</span>
          <span className="su-step">
            <span className="su-step__num">3</span>Play
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon" title="Toggle theme" onClick={toggleTheme}>☾</button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={() => setFlipped((f) => !f)}>⟲ Flip</button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={handleQuit}>Quit Setup</button>
          <button
            className={`cw-btn cw-btn--ghost cw-btn--sm${settingsPending ? ' su-settings-btn--pending' : ''}`}
            onClick={() => setShowSettings(true)}
          >
            Game Settings{settingsPending ? ' ·' : ''}
          </button>
          <button
            className="cw-btn cw-btn--primary"
            onClick={handleStart}
            disabled={!canStart}
          >
            {meReady ? 'Waiting for opponent…' : 'Start game →'}
          </button>
          {!meReady && opponentReady && (
            <span className="cw-eyebrow" style={{ color: 'var(--violet)', fontSize: 11, marginLeft: 8, borderLeft: '1px solid var(--line)', paddingLeft: 12 }}>
              Opponent is ready
            </span>
          )}
        </div>
      </header>

      <div className="su-body">
        <div className="su-left">
          <div className="su-instr">
            <span className="cw-pill cw-pill--cream" style={{ fontSize: 11 }}>
              You · {playerColor === 'white' ? 'White' : 'Black'}
            </span>
            <span>Place pieces in your zone. Drag from the tray or click a piece then click a square. Click a placed piece to pick it up and move it.</span>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}>
            <div onDragOver={(e) => e.preventDefault()} onDrop={handleBoardDrop}>
              <Chessboard options={{
                position: boardPosition,
                onSquareClick: ({ square }) => handleSquareClick(square),
                onPieceClick: handlePieceClick,
                boardOrientation,
                allowDragging: false,
                showNotation: true,
                squareStyles: customSquareStylesAll,
                boardStyle: { width: 'min(480px, calc(100vh - 220px))', height: 'auto' },
              }} />
            </div>

            {/* Zone labels — flex column aligned to board thirds */}
            {(() => {
              const myZoneAtBottom = boardOrientation === playerColor;
              const myLabel = (
                <div style={{
                  flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  writingMode: 'vertical-rl', textOrientation: 'mixed',
                  fontSize: 10, fontWeight: 600, letterSpacing: '0.10em',
                  textTransform: 'uppercase', color: 'var(--violet)',
                  background: 'rgba(167,139,250,0.08)',
                  border: '1px solid rgba(167,139,250,0.25)',
                  borderRadius: 6, padding: '6px 4px',
                }}>Your pieces</div>
              );
              const oppLabel = (
                <div style={{
                  flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  writingMode: 'vertical-rl', textOrientation: 'mixed',
                  fontSize: 10, fontWeight: 600, letterSpacing: '0.10em',
                  textTransform: 'uppercase', color: 'var(--claret)',
                  background: 'rgba(220,38,38,0.08)',
                  border: '1px solid rgba(220,38,38,0.25)',
                  borderRadius: 6, padding: '6px 4px',
                }}>Opponent</div>
              );
              const spacer = <div style={{ flex: 4 }} />;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 28 }}>
                  {myZoneAtBottom ? <>{oppLabel}{spacer}{myLabel}</> : <>{myLabel}{spacer}{oppLabel}</>}
                </div>
              );
            })()}
          </div>

          {/* Spare panel — data-testid preserved for E2E tests */}
          <div className="su-tray" data-testid="spare-panel">
            <div className="su-tray__h">
              <span className="cw-eyebrow" style={{ color: 'var(--fg-3)' }}>Your pieces · click to select</span>
              <span style={{ fontSize: 11, color: 'var(--fg-3)', fontFamily: 'var(--font-mono)' }}>
                {pieceCount} placed
              </span>
            </div>
            <div className="su-tray__pieces">
              {PIECE_ORDER.map((type) => {
                const code = `${colorPrefix}${type}`;
                const cost = getPieceValueLive(code);
                const isSelected = selectedPiece === code;
                return (
                  <button
                    key={code}
                    className={`su-piece-slot${isSelected ? ' su-piece-slot--active' : ''}`}
                    onClick={() => setSelectedPiece(isSelected ? null : code)}
                    title={`${PIECE_NAMES[type]} (${cost} pts)`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('piece', code);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                  >
                    {PIECE_SYMBOLS[code]}
                    <span className="su-piece-slot__count">{cost}pt</span>
                  </button>
                );
              })}
            </div>

            <div className="su-budget">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--fg-2)' }}>Points used</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: budgetOver ? 'var(--claret)' : 'var(--cream)' }}>
                  {budget} / {maxBudget} pts
                </span>
              </div>
              <div className="su-budget__bar">
                <div
                  className={`su-budget__fill${budgetOver ? ' su-budget__fill--over' : ''}`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
            </div>

            {!hasKing && pieceCount > 0 && (
              <p style={{ fontSize: 12, color: 'var(--brass)', margin: 0 }}>You need a King to start.</p>
            )}
            {kingCapMessage && (
              <p style={{ fontSize: 12, color: 'var(--claret)', margin: 0 }}>{kingCapMessage}</p>
            )}
            {budgetOver && (
              <p style={{ fontSize: 12, color: 'var(--claret)', margin: 0 }}>
                Over budget — remove pieces to continue.
              </p>
            )}
          </div>
        </div>

        {/* VC sidebar — DEFERRED: VCs not assigned at setup time in current data model.
            Post-MVP: gameStore needs a setupVictoryConditions field populated by the server
            before setup begins so players can see their VCs during placement. */}
        <aside className="su-side">
          <div>
            <h3 className="su-side__h">Victory conditions</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.5 }}>
              Each player draws one secret victory condition when the game begins. These are the four possibilities — plan your placement with all of them in mind.
            </p>
          </div>
          <div className="su-vc">
            <div className="su-vc__title">VC1 · King Capture</div>
            <div className="su-vc__desc">Capture your opponent's king.</div>
          </div>
          <div className="su-vc">
            <div className="su-vc__title">VC2 · Three Checks</div>
            <div className="su-vc__desc">Put your opponent in check three times.</div>
          </div>
          <div className="su-vc">
            <div className="su-vc__title">VC3 · Material</div>
            <div className="su-vc__desc">End with more total piece value than your opponent.</div>
          </div>
          <div className="su-vc">
            <div className="su-vc__title">VC4 · Pieces</div>
            <div className="su-vc__desc">End with more pieces on the board than your opponent.</div>
          </div>
          <p style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 8 }}>
            {maxTurns} turns · {maxBudget} point budget
          </p>
        </aside>
      </div>

      {showSettings && <GameSettingsModal onClose={() => setShowSettings(false)} />}

      {showStartWarning && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,4,16,0.78)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}>
          <div className="mo-card" style={{ maxWidth: 400, padding: 28 }}>
            <p className="cw-eyebrow" style={{ color: 'var(--brass)', marginBottom: 8 }}>Unreviewed settings</p>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--fg-2)', lineHeight: 1.6 }}>
              Your opponent has proposed changes you haven't reviewed yet. Open Game Settings to accept or negotiate before starting.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={() => { setShowStartWarning(false); setShowSettings(true); }}>
                Review settings
              </button>
              <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={() => setShowStartWarning(false)}>
                Go Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
