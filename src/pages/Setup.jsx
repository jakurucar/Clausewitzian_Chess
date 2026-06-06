import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { defaultPieces } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { useSetupEvents } from '../hooks/useSetupEvents';
import { PIECE_VALUES, positionToFEN, mergeFENs } from '../utils/fenUtils';
import { isMyZone, canPlacePiece, computeBudget } from '../utils/setupUtils';
import { getVisibleFEN } from '../game/fog';
import GameSettingsModal from './GameSettingsModal';
import { useAccessibility } from '../hooks/useAccessibility';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';

const PIECE_NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const PIECE_ORDER = ['K', 'Q', 'R', 'B', 'N', 'P'];
// Hidden glyphs preserved for E2E selectors (button:has-text checks textContent, not visibility)
const PIECE_GLYPHS_W = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
const PIECE_GLYPHS_B = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

// ─── Preset layouts (white perspective, ranks 1–2; auto-mirrored for black) ──
const SETUP_PRESETS = [
  {
    name: 'Standard',
    layout: {
      a1: 'R',
      b1: 'N',
      c1: 'B',
      d1: 'Q',
      e1: 'K',
      f1: 'B',
      g1: 'N',
      h1: 'R',
      a2: 'P',
      b2: 'P',
      c2: 'P',
      d2: 'P',
      e2: 'P',
      f2: 'P',
      g2: 'P',
      h2: 'P',
    },
  },
  {
    name: 'Rook Rush',
    layout: {
      a1: 'R',
      b1: 'R',
      d1: 'Q',
      e1: 'K',
      g1: 'R',
      h1: 'R',
      a2: 'P',
      d2: 'P',
      e2: 'P',
      h2: 'P',
    },
  },
  {
    name: 'Scouting Party',
    layout: {
      a1: 'P',
      b1: 'P',
      c1: 'B',
      d1: 'Q',
      e1: 'K',
      f1: 'B',
      g1: 'P',
      h1: 'P',
      a2: 'P',
      b2: 'P',
      c2: 'P',
      d2: 'P',
      e2: 'P',
      f2: 'P',
    },
  },
  {
    name: 'Queenside Blitz',
    layout: {
      a1: 'Q',
      b1: 'Q',
      c1: 'Q',
      d1: 'Q',
      e1: 'K',
      a2: 'P',
      b2: 'P',
      c2: 'P',
      d2: 'P',
    },
  },
  {
    name: "Knight's Tour",
    layout: {
      b1: 'N',
      c1: 'B',
      d1: 'N',
      e1: 'K',
      f1: 'B',
      g1: 'N',
      a2: 'B',
      b2: 'N',
      c2: 'P',
      g2: 'P',
    },
  },
  {
    name: 'Bishop Beam',
    layout: {
      a1: 'R',
      b1: 'B',
      c1: 'R',
      d1: 'Q',
      e1: 'K',
      f1: 'B',
      g1: 'R',
      h1: 'B',
      a2: 'B',
      b2: 'P',
      c2: 'P',
      d2: 'P',
      e2: 'P',
    },
  },
];

function mirrorRankForBlack(square) {
  const file = square[0];
  const rank = parseInt(square[1]);
  return `${file}${rank === 1 ? 8 : 7}`;
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}

// S-05/S-15: reads pieceCapabilities from store at call time — not a hook.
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
  const { isColorblind } = useAccessibility();
  const navigate = useNavigate();
  const { playerName, gameId, playerColor, isBot } = useConnectionStore();
  const {
    maxBudget,
    maxTurns,
    meReady,
    setMeReady,
    setSetupFEN,
    opponentReady,
    pieceCapabilities,
  } = useGameStore();

  const [position, setPosition] = useState({});
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsPending, setSettingsPending] = useState(false);
  const [showStartWarning, setShowStartWarning] = useState(false);
  const [kingCapMessage, setKingCapMessage] = useState(null);
  const [dragOverSquare, setDragOverSquare] = useState(null);
  const [fogPreview, setFogPreview] = useState(false);

  useSetupEvents();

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
    return computeBudget(position, getPieceValueLive);
    // pieceCapabilities triggers recompute when caps change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, pieceCapabilities]);

  // C15: fog preview — squares in boardPosition that are hidden by fog
  const foggedSquares = useMemo(() => {
    if (!fogPreview || !playerColor || !pieceCapabilities) return {};
    const colorPrefix = playerColor === 'white' ? 'w' : 'b';
    const hasKing = Object.values(position).includes(`${colorPrefix}K`);
    if (!hasKing || Object.keys(position).length === 0) return {};
    try {
      const visibleFEN = getVisibleFEN(boardPosition, playerColor, pieceCapabilities);
      const actualParts = boardPosition.split(' ')[0].split('/');
      const visibleParts = visibleFEN.split(' ')[0].split('/');
      const fogged = {};
      for (let rankIdx = 0; rankIdx < 8; rankIdx++) {
        const rankNum = 8 - rankIdx;
        const aRank = actualParts[rankIdx] ?? '';
        const vRank = visibleParts[rankIdx] ?? '';
        // Build column arrays
        const actualCols = [];
        for (const ch of aRank) {
          if (/[1-8]/.test(ch)) {
            for (let k = 0; k < parseInt(ch, 10); k++) actualCols.push(null);
          } else actualCols.push(ch);
        }
        const visibleCols = [];
        for (const ch of vRank) {
          if (/[1-8]/.test(ch)) {
            for (let k = 0; k < parseInt(ch, 10); k++) visibleCols.push(null);
          } else visibleCols.push(ch);
        }
        for (let col = 0; col < 8; col++) {
          if (actualCols[col] && !visibleCols[col]) {
            const file = 'abcdefgh'[col];
            fogged[`${file}${rankNum}`] = {
              background: 'rgba(124,58,237,0.35)',
              backdropFilter: 'blur(2px)',
            };
          }
        }
      }
      return fogged;
    } catch {
      return {};
    }
  }, [fogPreview, boardPosition, playerColor, pieceCapabilities, position]);

  const naturalOrientation = playerColor ?? 'white';
  const boardOrientation = flipped
    ? naturalOrientation === 'white'
      ? 'black'
      : 'white'
    : naturalOrientation;

  const customSquareStylesAll = useMemo(() => {
    if (!playerColor) return {};
    const sqStyles = {};
    for (let rank = 1; rank <= 8; rank++) {
      const isOpponentZone = playerColor === 'white' ? rank >= 7 : rank <= 2;
      if (isOpponentZone) {
        'abcdefgh'.split('').forEach((f) => {
          sqStyles[`${f}${rank}`] = {
            backgroundColor: isColorblind ? 'rgba(0,102,255,0.14)' : 'rgba(220,38,38,0.14)',
          };
        });
      }
      const mine = playerColor === 'white' ? rank <= 2 : rank >= 7;
      if (mine) {
        'abcdefgh'.split('').forEach((f) => {
          const sq = `${f}${rank}`;
          if (sq === dragOverSquare) {
            sqStyles[sq] = {
              backgroundColor: 'rgba(167,139,250,0.55)',
              outline: '2px solid var(--violet)',
              outlineOffset: '-2px',
              cursor: 'pointer',
            };
          } else if (position[sq]) {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.28)', cursor: 'pointer' };
          } else if (selectedPiece) {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.38)', cursor: 'pointer' };
          } else {
            sqStyles[sq] = { backgroundColor: 'rgba(167,139,250,0.28)' };
          }
        });
      }
    }
    // Merge fog overlay squares on top
    for (const [sq, style] of Object.entries(foggedSquares)) {
      sqStyles[sq] = { ...sqStyles[sq], ...style };
    }
    return sqStyles;
  }, [selectedPiece, position, playerColor, dragOverSquare, foggedSquares, isColorblind]);

  // S-01: early return after all hooks
  if (!playerColor) {
    return (
      <div className="cw-page su-page">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flex: 1,
            color: 'var(--fg-3)',
          }}
        >
          Waiting for color assignment…
        </div>
      </div>
    );
  }

  const colorPrefix = playerColor === 'white' ? 'w' : 'b';

  function handleSquareClick(square) {
    if (meReady) return;
    if (!isMyZone(square, playerColor)) return;

    const occupant = position[square];
    if (occupant) {
      const newPos = { ...position };
      delete newPos[square];
      setPosition(newPos);
      setSelectedPiece(occupant);
      setKingCapMessage(null);
      return;
    }

    if (!selectedPiece) return;

    // When clicking a new empty square the piece isn't on the board yet, so
    // existingCost is 0. Pass budget directly — canPlacePiece computes net cost.
    const check = canPlacePiece(
      selectedPiece,
      square,
      position,
      playerColor,
      budget,
      maxBudget,
      pieceCount,
      getPieceValueLive
    );
    if (!check.ok) {
      if (check.reason === 'king') setKingCapMessage('Only one King allowed.');
      return;
    }
    setKingCapMessage(null);

    setPosition({ ...position, [square]: selectedPiece });
  }

  function handlePieceClick({ square }) {
    handleSquareClick(square);
  }

  function handleDrop(square, piece) {
    if (meReady) return;

    const check = canPlacePiece(
      piece,
      square,
      position,
      playerColor,
      budget,
      maxBudget,
      pieceCount,
      getPieceValueLive
    );
    if (!check.ok) {
      if (check.reason === 'king') setKingCapMessage('Only one King allowed.');
      return;
    }
    setKingCapMessage(null);

    setDragOverSquare(null);
    setPosition({ ...position, [square]: piece });
  }

  function handleBoardDragOver(e) {
    e.preventDefault();
    const el = elementFromPoint(e.clientX, e.clientY);
    const squareEl = el?.closest('[data-square]');
    const sq = squareEl?.getAttribute('data-square') ?? null;
    if (sq !== dragOverSquare) setDragOverSquare(sq && isMyZone(sq, playerColor) ? sq : null);
  }

  function handleBoardDragLeave(e) {
    // Only clear if leaving the board container entirely
    const related = e.relatedTarget;
    if (!e.currentTarget.contains(related)) setDragOverSquare(null);
  }

  function handleBoardDrop(e) {
    e.preventDefault();
    setDragOverSquare(null);
    const piece = e.dataTransfer.getData('piece');
    if (!piece) return;
    const el = elementFromPoint(e.clientX, e.clientY);
    const squareEl = el?.closest('[data-square]');
    if (!squareEl) return;
    handleDrop(squareEl.getAttribute('data-square'), piece);
  }

  // C14: apply a preset layout to the board
  function applyPreset(preset) {
    if (meReady) return;
    const newPos = {};
    for (const [sq, type] of Object.entries(preset.layout)) {
      const actualSq = playerColor === 'black' ? mirrorRankForBlack(sq) : sq;
      newPos[actualSq] = `${colorPrefix}${type}`;
    }
    setPosition(newPos);
    setSelectedPiece(null);
    setKingCapMessage(null);
  }

  // C14: auto-fill — random pieces up to budget, king always first
  function handleAutoFill() {
    if (meReady) return;
    const zone = [];
    for (const f of 'abcdefgh') {
      if (playerColor === 'white') {
        zone.push(`${f}1`, `${f}2`);
      } else {
        zone.push(`${f}8`, `${f}7`);
      }
    }
    const shuffled = [...zone].sort(() => Math.random() - 0.5);

    const kingCode = `${colorPrefix}K`;
    const kingCost = getPieceValueLive(kingCode);
    const newPos = {};
    let remaining = maxBudget - kingCost;
    newPos[shuffled[0]] = kingCode;

    const types = ['Q', 'R', 'B', 'N', 'P'];
    for (let i = 1; i < shuffled.length; i++) {
      const candidates = types.filter((t) => getPieceValueLive(`${colorPrefix}${t}`) <= remaining);
      if (candidates.length === 0) break;
      const type = candidates[Math.floor(Math.random() * candidates.length)];
      const code = `${colorPrefix}${type}`;
      newPos[shuffled[i]] = code;
      remaining -= getPieceValueLive(code);
    }

    setPosition(newPos);
    setSelectedPiece(null);
    setKingCapMessage(null);
  }

  const kingCode = `${colorPrefix}K`;
  const hasKing = Object.values(position).includes(kingCode);
  const canStart = hasKing && budget <= maxBudget && !meReady;
  const fogPreviewBlocked = fogPreview && !hasKing;

  const budgetPct = Math.min((budget / maxBudget) * 100, 100);
  const budgetOver = budget > maxBudget;
  const budgetRemaining = maxBudget - budget;

  return (
    <div className="cw-page su-page">
      <div className="cw-page__aurora" />

      <header className="su-header">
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
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            title="Toggle theme"
            onClick={toggleTheme}
          >
            ☾
          </button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={() => setFlipped((f) => !f)}>
            ⟲ Flip
          </button>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm"
            onClick={() => {
              useConnectionStore.getState().setPhase('lobby');
              if (!socket.connected) {
                // eslint-disable-next-line no-console
                console.warn('Setup: socket disconnected — tolobby not sent');
              } else {
                socket.emit('tolobby', { userId: playerName, gameId });
              }
              navigate('/lobby');
            }}
          >
            Quit Setup
          </button>
          <button
            className={`cw-btn cw-btn--ghost cw-btn--sm${settingsPending ? ' su-settings-btn--pending' : ''}`}
            onClick={() => setShowSettings(true)}
          >
            Game Settings{settingsPending ? ' ·' : ''}
          </button>
          <button
            className="cw-btn cw-btn--primary"
            onClick={() => {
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
              if (opponentReady && !theirStartFEN) return;
              if (opponentReady && theirStartFEN) {
                const fullFEN = mergeFENs(fen, theirStartFEN, playerColor);
                setActualFEN(fullFEN);
                useConnectionStore.getState().setPhase('play');
                navigate('/play');
              }
            }}
            disabled={!canStart}
          >
            {meReady ? 'Waiting for opponent…' : 'Start game →'}
          </button>
          {isBot && (
            <span
              className="cw-eyebrow"
              style={{
                fontSize: 11,
                marginLeft: 8,
                borderLeft: '1px solid var(--line)',
                paddingLeft: 12,
              }}
            >
              vs. Bot <span className="bot-badge">Bot</span>
            </span>
          )}
          {!meReady && opponentReady && (
            <span
              className="cw-eyebrow"
              style={{
                color: 'var(--violet)',
                fontSize: 11,
                marginLeft: 8,
                borderLeft: '1px solid var(--line)',
                paddingLeft: 12,
              }}
            >
              Opponent is ready
            </span>
          )}
          <TutorialButton page="setup" />
        </div>
      </header>

      <div className="su-body">
        <div className="su-left">
          <div className="su-instr">
            <span className="cw-pill cw-pill--cream" style={{ fontSize: 11 }}>
              You · {playerColor === 'white' ? 'White' : 'Black'}
            </span>
            <span>
              Place pieces in your zone. Drag from the tray or click a piece then click a square.
              Click a placed piece to pick it up and move it.
            </span>
          </div>

          {/* Board + zone labels */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}>
            <div
              onDragOver={handleBoardDragOver}
              onDragLeave={handleBoardDragLeave}
              onDrop={handleBoardDrop}
            >
              <Chessboard
                options={{
                  position: boardPosition,
                  onSquareClick: ({ square }) => handleSquareClick(square),
                  onPieceClick: handlePieceClick,
                  boardOrientation,
                  allowDragging: false,
                  showNotation: true,
                  squareStyles: customSquareStylesAll,
                  darkSquareStyle: isColorblind ? { backgroundColor: '#4a7bbf' } : undefined,
                  lightSquareStyle: isColorblind ? { backgroundColor: '#f0f0f0' } : undefined,
                  boardStyle: { width: 'min(480px, calc(100vh - 220px))', height: 'auto' },
                }}
              />
            </div>

            {(() => {
              const myZoneAtBottom = boardOrientation === playerColor;
              const myLabel = (
                <div
                  style={{
                    flex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    writingMode: 'vertical-rl',
                    textOrientation: 'mixed',
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: '0.10em',
                    textTransform: 'uppercase',
                    color: 'var(--violet)',
                    background: 'rgba(167,139,250,0.08)',
                    border: '1px solid rgba(167,139,250,0.25)',
                    borderRadius: 6,
                    padding: '6px 4px',
                  }}
                >
                  Your pieces
                </div>
              );
              const oppLabel = (
                <div
                  style={{
                    flex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    writingMode: 'vertical-rl',
                    textOrientation: 'mixed',
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: '0.10em',
                    textTransform: 'uppercase',
                    color: 'var(--claret)',
                    background: isColorblind ? 'rgba(0,102,255,0.08)' : 'rgba(220,38,38,0.08)',
                    border: isColorblind
                      ? '1px solid rgba(0,102,255,0.25)'
                      : '1px solid rgba(220,38,38,0.25)',
                    borderRadius: 6,
                    padding: '6px 4px',
                  }}
                >
                  Opponent
                </div>
              );
              const spacer = <div style={{ flex: 4 }} />;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 28 }}>
                  {myZoneAtBottom ? (
                    <>
                      {oppLabel}
                      {spacer}
                      {myLabel}
                    </>
                  ) : (
                    <>
                      {myLabel}
                      {spacer}
                      {oppLabel}
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Spare panel — data-testid preserved for E2E tests */}
          <div className="su-tray" data-testid="spare-panel">
            <div className="su-tray__h">
              <span className="cw-eyebrow" style={{ color: 'var(--fg-3)' }}>
                Your pieces · click to select
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  className={`cw-btn cw-btn--sm${fogPreview ? ' cw-btn--primary' : ' cw-btn--ghost'}`}
                  onClick={() => setFogPreview((p) => !p)}
                  title={
                    fogPreview && fogPreviewBlocked
                      ? 'Place a King to preview fog'
                      : 'Toggle fog-of-war preview'
                  }
                  style={fogPreviewBlocked ? { opacity: 0.5 } : undefined}
                >
                  {fogPreview ? 'Hide fog' : 'Preview fog'}
                </button>
                <span
                  style={{ fontSize: 11, color: 'var(--fg-3)', fontFamily: 'var(--font-mono)' }}
                >
                  {pieceCount} placed
                </span>
              </div>
            </div>

            {/* Piece tray */}
            <div className="su-tray__pieces">
              {PIECE_ORDER.map((type) => {
                const code = `${colorPrefix}${type}`;
                const cost = getPieceValueLive(code);
                const isSelected = selectedPiece === code;
                const canAfford = meReady || cost <= budgetRemaining;
                const PieceIcon = defaultPieces[code];
                return (
                  <button
                    key={code}
                    className={`su-piece-slot${isSelected ? ' su-piece-slot--active' : ''}`}
                    onClick={() => setSelectedPiece(isSelected ? null : code)}
                    title={`${PIECE_NAMES[type]} (${cost} pts)${!canAfford && !meReady ? ' — not enough budget' : ''}`}
                    style={!canAfford && !meReady ? { opacity: 0.4 } : undefined}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('piece', code);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                  >
                    <span style={{ display: 'none' }} aria-hidden="true">
                      {playerColor === 'white' ? PIECE_GLYPHS_W[type] : PIECE_GLYPHS_B[type]}
                    </span>
                    <div className="su-piece-slot__svg">{PieceIcon ? <PieceIcon /> : type}</div>
                    <span className="su-piece-slot__count">{cost}pt</span>
                  </button>
                );
              })}
            </div>

            {/* Auto-fill + presets */}
            <div className="su-presets">
              <button
                className="cw-btn cw-btn--ghost cw-btn--sm su-presets__autofill"
                onClick={handleAutoFill}
                disabled={meReady}
                title="Randomly place pieces up to your budget"
              >
                Auto-fill
              </button>
              <div className="su-presets__list">
                {SETUP_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    className="cw-btn cw-btn--ghost cw-btn--sm su-presets__btn"
                    onClick={() => applyPreset(preset)}
                    disabled={meReady}
                    title={preset.name}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget bar */}
            <div className="su-budget">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--fg-2)' }}>Points used</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    color: budgetOver ? 'var(--claret)' : 'var(--cream)',
                  }}
                >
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
              <p style={{ fontSize: 12, color: 'var(--brass)', margin: 0 }}>
                You need a King to start.
              </p>
            )}
            {fogPreviewBlocked && (
              <p style={{ fontSize: 12, color: 'var(--fg-3)', margin: 0 }}>
                Place a King to preview fog.
              </p>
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

        <aside className="su-side">
          <div>
            <h3 className="su-side__h">Victory conditions</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.5 }}>
              Your secret VC will be revealed when the game begins. Study all four — place your
              pieces with any in mind.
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
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(8,4,16,0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          }}
        >
          <div className="mo-card" style={{ maxWidth: 400, padding: 28 }}>
            <p className="cw-eyebrow" style={{ color: 'var(--brass)', marginBottom: 8 }}>
              Unreviewed settings
            </p>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--fg-2)', lineHeight: 1.6 }}>
              Your opponent has proposed changes you haven't reviewed yet. Open Game Settings to
              accept or negotiate before starting.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                className="cw-btn cw-btn--ghost cw-btn--sm"
                onClick={() => {
                  setShowStartWarning(false);
                  setShowSettings(true);
                }}
              >
                Review settings
              </button>
              <button
                className="cw-btn cw-btn--ghost cw-btn--sm"
                onClick={() => setShowStartWarning(false)}
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      )}
      <TutorialBanner page="setup" />
      <TutorialTooltip page="setup" />
    </div>
  );
}
