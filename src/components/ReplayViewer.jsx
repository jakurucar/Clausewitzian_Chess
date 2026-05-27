import { useState, useMemo, useRef, useEffect } from 'react';
import { Chessboard } from 'react-chessboard';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { getVisibleFEN } from '../game/fog';
import { pieceCapabilitiesDefault } from '../game/piece-config';

export function buildFenSequence(moves, initialFEN) {
  const rules = new ClausewitzianRules();
  if (initialFEN) {
    rules.load(initialFEN);
  }
  const seq = [rules.fen()];
  for (const san of moves) {
    rules.move(san);
    seq.push(rules.fen());
  }
  return seq;
}

function countPieces(fen) {
  const board = fen.split(' ')[0];
  const counts = {};
  for (const ch of board) {
    if (/[pnbrqkPNBRQK]/.test(ch)) {
      counts[ch] = (counts[ch] ?? 0) + 1;
    }
  }
  return counts;
}

export function computeCaptures(fenSequence) {
  const PIECE_UNICODE = {
    P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔',
    p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚',
  };

  const initial = countPieces(fenSequence[0]);
  const current = countPieces(fenSequence[fenSequence.length - 1]);

  const white = [];
  const black = [];

  for (const [piece, initCount] of Object.entries(initial)) {
    const lost = initCount - (current[piece] ?? 0);
    for (let i = 0; i < lost; i++) {
      if (piece === piece.toUpperCase()) {
        black.push(PIECE_UNICODE[piece]);
      } else {
        white.push(PIECE_UNICODE[piece]);
      }
    }
  }

  return { white, black };
}

function computeCapturesAt(fenSequence, idx) {
  const PIECE_UNICODE = {
    P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔',
    p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚',
  };

  const initial = countPieces(fenSequence[0]);
  const current = countPieces(fenSequence[idx]);

  const white = [];
  const black = [];

  for (const [piece, initCount] of Object.entries(initial)) {
    const lost = initCount - (current[piece] ?? 0);
    for (let i = 0; i < lost; i++) {
      if (piece === piece.toUpperCase()) {
        black.push(PIECE_UNICODE[piece]);
      } else {
        white.push(PIECE_UNICODE[piece]);
      }
    }
  }

  return { white, black };
}

export default function ReplayViewer({
  moves,
  initialFEN,
  pieceCapabilities,
  playerColor,
  showFogToggle = true,
}) {
  const [moveIdx, setMoveIdx] = useState(0);
  const [fogView, setFogView] = useState(playerColor ?? 'truth');

  const caps = pieceCapabilities ?? pieceCapabilitiesDefault;

  const { fenSequence, whiteFENs, blackFENs } = useMemo(() => {
    const seq = buildFenSequence(moves, initialFEN);
    const wFENs = seq.map((f) => getVisibleFEN(f, 'white', caps));
    const bFENs = seq.map((f) => getVisibleFEN(f, 'black', caps));
    return { fenSequence: seq, whiteFENs: wFENs, blackFENs: bFENs };
  }, [moves, initialFEN, caps]);

  const displayFEN =
    fogView === 'truth'
      ? fenSequence[moveIdx]
      : fogView === 'white'
        ? whiteFENs[moveIdx]
        : blackFENs[moveIdx];

  const captures = computeCapturesAt(fenSequence, moveIdx);

  const movePairs = useMemo(() => {
    const pairs = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push([moves[i], moves[i + 1]]);
    }
    return pairs;
  }, [moves]);

  const logRef = useRef(null);
  const activeRef = useRef(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [moveIdx]);

  function handleMoveClick(idx) {
    setMoveIdx(idx);
  }

  return (
    <div className="rv-root">
      <div className="rv-board-row">
        <div>
          <Chessboard
            position={displayFEN}
            arePiecesDraggable={false}
            boardWidth={360}
          />
          <div className="rv-controls">
            <button
              className="cw-btn cw-btn--ghost cw-btn--sm"
              onClick={() => setMoveIdx(0)}
              disabled={moveIdx === 0}
              aria-label="Start"
            >
              &#171;
            </button>
            <button
              className="cw-btn cw-btn--ghost cw-btn--sm"
              onClick={() => setMoveIdx((i) => Math.max(0, i - 1))}
              disabled={moveIdx === 0}
              aria-label="Previous"
            >
              &#8249;
            </button>
            <span style={{ fontSize: 12, color: 'var(--fg-2)', minWidth: 60, textAlign: 'center' }}>
              {moveIdx === 0 ? 'Start' : `Move ${moveIdx}`}
            </span>
            <button
              className="cw-btn cw-btn--ghost cw-btn--sm"
              onClick={() => setMoveIdx((i) => Math.min(moves.length, i + 1))}
              disabled={moveIdx === moves.length}
              aria-label="Next"
            >
              &#8250;
            </button>
            <button
              className="cw-btn cw-btn--ghost cw-btn--sm"
              onClick={() => setMoveIdx(moves.length)}
              disabled={moveIdx === moves.length}
              aria-label="End"
            >
              &#187;
            </button>
          </div>

          {showFogToggle && (
            <div className="rv-fog-toggle" style={{ marginTop: 8 }}>
              {['truth', 'white', 'black'].map((v) => (
                <button
                  key={v}
                  className={`rv-fog-btn${fogView === v ? ' rv-fog-btn--active' : ''}`}
                  onClick={() => setFogView(v)}
                >
                  {v === 'truth' ? 'Truth' : v === 'white' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
          )}

          <div className="rv-captures" style={{ marginTop: 8 }}>
            <span title="Captured by white">{captures.white.join('')}</span>
            <span title="Captured by black">{captures.black.join('')}</span>
          </div>
        </div>

        <div className="rv-move-log" ref={logRef}>
          {movePairs.map(([wSan, bSan], pairIdx) => {
            const wIdx = pairIdx * 2 + 1;
            const bIdx = pairIdx * 2 + 2;
            return (
              <div key={pairIdx} className="rv-move-row">
                <span style={{ color: 'var(--fg-3)', minWidth: 20 }}>{pairIdx + 1}.</span>
                <span
                  data-move-idx={wIdx}
                  className={`rv-move-cell${moveIdx === wIdx ? ' rv-move--active' : ''}`}
                  onClick={() => handleMoveClick(wIdx)}
                  ref={moveIdx === wIdx ? activeRef : null}
                >
                  {wSan}
                </span>
                {bSan !== undefined && (
                  <span
                    data-move-idx={bIdx}
                    className={`rv-move-cell${moveIdx === bIdx ? ' rv-move--active' : ''}`}
                    onClick={() => handleMoveClick(bIdx)}
                    ref={moveIdx === bIdx ? activeRef : null}
                  >
                    {bSan}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
