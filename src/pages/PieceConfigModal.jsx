import { useState, useEffect, useCallback } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './PieceConfigModal.module.css';

// ── Constants ────────────────────────────────────────────────────────────────

const PIECE_ORDER = ['K', 'Q', 'R', 'B', 'N', 'P'];

const PIECE_GLYPHS = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
};

const PIECE_NAMES = {
  K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn',
};

const PIECE_ROLES = {
  K: 'The crown. Lose it and lose the war — but it sees only what stands beside it.',
  Q: 'Long reach, every direction. Devastating in the open; vulnerable in fog.',
  R: 'Files and ranks. The siege engine — straight lines, heavy footprint.',
  B: 'Diagonals only, but at distance. Watches what others miss.',
  N: 'Leaps over terrain. Short sight, but unblockable movement.',
  P: 'The eyes of the army. Numerous, expendable, the deepest scouts.',
};

const FIELD_HELP = {
  viewRange:      { label: 'Sight range',       desc: 'How many squares this piece can see. Beyond this, the world is fog.', max: 8 },
  sightStrength:  { label: 'Sight strength',    desc: 'How well this piece sees through enemy jamming.', max: 2 },
  jammingValue:   { label: 'Jamming',           desc: 'Reduces enemy view range when this piece is nearby.', max: 2 },
};

const BOOLEAN_FIELDS = [
  { key: 'showThreatening', label: 'Reveals attackers', desc: 'When under attack from fog, the attacker is revealed.' },
  { key: 'showThreatened',  label: 'Reveals targets',   desc: 'When this piece can attack a hidden enemy, it is revealed.' },
  { key: 'friction',        label: 'Friction',           desc: "Subject to the random 'one piece type frozen' rule." },
];

const DEFAULT_CAPS = {
  P: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  N: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  B: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  R: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  Q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  K: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
};

const PRESETS = {
  default:   { label: 'Default',    apply: () => JSON.parse(JSON.stringify(DEFAULT_CAPS)) },
  longRange: { label: 'Long-range', apply: () => { const c = JSON.parse(JSON.stringify(DEFAULT_CAPS)); c.B.viewRange = 4; c.Q.viewRange = 5; c.R.viewRange = 3; return c; } },
  blind:     { label: 'Blind',      apply: () => { const c = JSON.parse(JSON.stringify(DEFAULT_CAPS)); PIECE_ORDER.forEach((k) => { c[k].viewRange = 1; }); return c; } },
  scouting:  { label: 'Scouting',   apply: () => { const c = JSON.parse(JSON.stringify(DEFAULT_CAPS)); c.N.viewRange = 3; c.P.viewRange = 3; return c; } },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildCaps(stored) {
  const caps = {};
  PIECE_ORDER.forEach((t) => {
    caps[t] = stored?.[t] != null ? { ...stored[t] } : { ...DEFAULT_CAPS[t] };
    caps[t.toLowerCase()] = stored?.[t.toLowerCase()] != null
      ? { ...stored[t.toLowerCase()] }
      : { ...DEFAULT_CAPS[t] };
  });
  return caps;
}

// ── Sub-components ───────────────────────────────────────────────────────────

function MarkDot({ state, side, title }) {
  return (
    <span
      title={title}
      className={`${styles.markDot} ${styles[`markDot--${state}`]} ${styles[`markDot--${side}`]}`}
    >
      {state === 'ok' ? '✓' : state === 'neutral' ? '' : '!'}
    </span>
  );
}

function MarkPair({ meState, opState }) {
  return (
    <span className={styles.markPair}>
      <MarkDot state={meState} side="me" title="Your agreement" />
      <MarkDot state={opState} side="op" title="Opponent's agreement" />
    </span>
  );
}

function RangeSlider({ value, onChange, min = 0, max = 9 }) {
  return (
    <div className={styles.rangeRow}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.rangeInput}
      />
      <span className={styles.rangeValue}>{value}</span>
    </div>
  );
}

function Switch({ checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`${styles.toggle} ${checked ? styles['toggle--on'] : ''}`}
      aria-checked={checked}
      role="switch"
    >
      <span className={styles.toggleThumb} />
    </button>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function PieceConfigModal({ onClose }) {
  const { playerName, gameId, playerColor, opponentName } = useConnectionStore();
  const { pieceCapabilities, setPieceCapabilities } = useGameStore();

  const [caps, setCaps]         = useState(() => buildCaps(pieceCapabilities));
  const [selected, setSelected] = useState('Q');
  const [side, setSide]         = useState('both');
  const [preset, setPreset]     = useState('default');
  const [marks, setMarks]       = useState({ pieceCapabilities: { white: 'neutral', black: 'neutral' } });
  const [meReady, setMeReady]   = useState(false);
  const [opReady, setOpReady]   = useState(false);

  // Listen for server-pushed settings state
  useEffect(() => {
    function onSettingsState(payload) {
      if (payload?.pieceCapabilities) {
        setCaps(buildCaps(payload.pieceCapabilities));
        setPieceCapabilities(payload.pieceCapabilities);
      }
      if (payload?.marks?.pieceCapabilities) {
        setMarks((prev) => ({ ...prev, pieceCapabilities: payload.marks.pieceCapabilities }));
      }
      if (payload?.readyFlags) {
        setMeReady(!!payload.readyFlags[playerColor]);
        setOpReady(!!payload.readyFlags[playerColor === 'white' ? 'black' : 'white']);
      }
    }
    socket.on('settingsState', onSettingsState);
    return () => socket.off('settingsState', onSettingsState);
  }, [playerColor, setPieceCapabilities]);

  // Emit full caps object after any local change
  const emitUpdate = useCallback((newCaps) => {
    socket.emit('settingsUpdate', { userId: playerName, gameId, path: 'pieceCapabilities', value: newCaps });
  }, [playerName, gameId]);

  function updateCap(type, field, value) {
    setCaps((prev) => {
      let updated;
      if (side === 'both') {
        updated = {
          ...prev,
          [type]: { ...prev[type], [field]: value },
          [type.toLowerCase()]: { ...prev[type.toLowerCase()], [field]: value },
        };
      } else {
        // Asymmetric: side === 'white' → uppercase keys, 'black' → lowercase keys
        const key = side === 'white' ? type : type.toLowerCase();
        updated = { ...prev, [key]: { ...prev[key], [field]: value } };
      }
      emitUpdate(updated);
      return updated;
    });
    setMeReady(false);
  }

  function applyPreset(name) {
    const newCaps = buildCaps(PRESETS[name].apply());
    setCaps(newCaps);
    setPieceCapabilities(newCaps);
    emitUpdate(newCaps);
    setPreset(name);
    setMeReady(false);
  }

  function handleReadyUp() {
    const next = !meReady;
    setMeReady(next);
    if (next) socket.emit('settingsReadyUp', { userId: playerName, gameId });
  }

  function handleReset() {
    socket.emit('settingsReset', { userId: playerName, gameId, path: 'pieceCapabilities' });
    setPreset('default');
    setMeReady(false);
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const myMark  = playerColor ? marks.pieceCapabilities[playerColor]      ?? 'neutral' : 'neutral';
  const opMark  = playerColor ? marks.pieceCapabilities[playerColor === 'white' ? 'black' : 'white'] ?? 'neutral' : 'neutral';
  const bothReady = meReady && opReady;
  const opName  = opponentName || 'Opponent';
  const row = caps[selected] ?? DEFAULT_CAPS[selected];

  // Determine what the "display" caps are for the right panel
  // For 'both' or 'white' targeting, use uppercase key (white's side)
  const displayRow = side === 'black'
    ? (caps[selected.toLowerCase()] ?? DEFAULT_CAPS[selected])
    : row;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* ── Header ── */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.eyebrow}>Match settings · piece loadout</span>
            <h2 className={styles.title}>
              Configure your <em className={styles.titleAccent}>army's senses</em>
            </h2>
          </div>

          <div className={styles.chips}>
            {/* My player chip */}
            <div className={`${styles.playerChip} ${meReady ? styles['playerChip--ready'] : ''}`}>
              <div className={`${styles.avatar} ${playerColor === 'black' ? styles['avatar--black'] : styles['avatar--white']}`}>
                {playerColor === 'black' ? '♚' : '♔'}
              </div>
              <div className={styles.chipInfo}>
                <span className={styles.chipName}>{playerName ?? 'You'} <span className={styles.chipYou}>· you</span></span>
                <span className={styles.chipStatus}>{meReady ? 'ready' : 'reviewing'}</span>
              </div>
              <button type="button" onClick={handleReadyUp} className={`${styles.readyBtn} ${meReady ? styles['readyBtn--active'] : ''}`}>
                {meReady ? '✓ Ready' : 'Ready up'}
              </button>
            </div>

            <span className={styles.vs}>vs</span>

            {/* Opponent chip */}
            <div className={`${styles.playerChip} ${opReady ? styles['playerChip--ready'] : ''}`}>
              <div className={`${styles.avatar} ${playerColor === 'white' ? styles['avatar--black'] : styles['avatar--white']}`}>
                {playerColor === 'white' ? '♚' : '♔'}
              </div>
              <div className={styles.chipInfo}>
                <span className={styles.chipName}>{opName}</span>
                <span className={styles.chipStatus}>{opReady ? 'ready' : 'reviewing'}</span>
              </div>
              <span className={`${styles.opReadyBadge} ${opReady ? styles['opReadyBadge--ready'] : ''}`}>
                {opReady ? '✓ ready' : 'reviewing'}
              </span>
            </div>
          </div>

          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>
        </div>

        {/* ── Body ── */}
        <div className={styles.body}>
          {/* Asymmetry + preset row */}
          <div className={styles.controlRow}>
            <div className={styles.sideToggle}>
              {[{ k: 'both', l: 'Both armies' }, { k: 'white', l: 'White' }, { k: 'black', l: 'Black' }].map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setSide(t.k)}
                  className={`${styles.sidePill} ${side === t.k ? styles['sidePill--active'] : ''}`}
                >
                  {t.l}
                </button>
              ))}
            </div>

            <div className={styles.presetRow}>
              <span className={styles.presetLabel}>Preset</span>
              {Object.entries(PRESETS).map(([k, p]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => applyPreset(k)}
                  className={`${styles.presetPill} ${preset === k ? styles['presetPill--active'] : ''}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Two-pane: roster + settings */}
          <div className={styles.panes}>
            {/* Left: roster */}
            <div className={styles.roster}>
              <span className={styles.rosterEyebrow}>Roster · agreement</span>
              {PIECE_ORDER.map((p) => {
                const r = caps[p] ?? DEFAULT_CAPS[p];
                const active = selected === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSelected(p)}
                    className={`${styles.rosterRow} ${active ? styles['rosterRow--active'] : ''}`}
                  >
                    <span className={styles.rosterGlyph}>{PIECE_GLYPHS[p]}</span>
                    <div className={styles.rosterInfo}>
                      <span className={`${styles.rosterName} ${active ? styles['rosterName--active'] : ''}`}>{PIECE_NAMES[p]}</span>
                      <span className={styles.rosterStat}>sight {r.viewRange} · {r.value}pt</span>
                    </div>
                    <MarkPair meState={myMark} opState={opMark} />
                  </button>
                );
              })}
            </div>

            {/* Right: per-field settings */}
            <div className={styles.settings}>
              <div className={styles.pieceHeader}>
                <em className={styles.pieceName}>{PIECE_NAMES[selected]}</em>
                <p className={styles.pieceRole}>{PIECE_ROLES[selected]}</p>
              </div>

              <div className={styles.fieldGroup}>
                {/* Slider fields */}
                {Object.entries(FIELD_HELP).map(([key, meta]) => (
                  <div key={key} className={styles.fieldRow}>
                    <div className={styles.fieldLabelRow}>
                      <span className={styles.fieldLabel}>{meta.label}</span>
                      <div className={styles.fieldValueRow}>
                        <span className={styles.fieldValue}>{displayRow[key]}</span>
                        <MarkPair meState={myMark} opState={opMark} />
                      </div>
                    </div>
                    <RangeSlider
                      value={displayRow[key]}
                      onChange={(v) => updateCap(selected, key, v)}
                      max={meta.max}
                    />
                  </div>
                ))}

                {/* Boolean toggles */}
                <div className={styles.boolGroup}>
                  {BOOLEAN_FIELDS.map(({ key, label }) => (
                    <div key={key} className={styles.boolRow}>
                      <div className={styles.boolMeta}>
                        <span className={styles.fieldLabel}>{label}</span>
                      </div>
                      <Switch
                        checked={!!displayRow[key]}
                        onChange={(v) => updateCap(selected, key, v)}
                      />
                    </div>
                  ))}
                </div>

                {/* Point value */}
                <div className={styles.fieldRow}>
                  <div className={styles.fieldLabelRow}>
                    <span className={styles.fieldLabel}>Point cost</span>
                    <span className={styles.fieldValueCream}>{displayRow.value}</span>
                  </div>
                  <RangeSlider
                    value={displayRow.value}
                    onChange={(v) => updateCap(selected, 'value', v)}
                    min={1}
                    max={9}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className={styles.footer}>
          <div className={styles.footerLeft}>
            <span className={styles.footerHint}>editing anything clears both ready flags</span>
          </div>
          <div className={styles.footerRight}>
            <button type="button" onClick={handleReset} className={styles.ghostBtn}>
              Use Standard
            </button>
            <button type="button" onClick={onClose} className={styles.cancelBtn}>
              Close
            </button>
            <button
              type="button"
              disabled={!bothReady}
              className={`${styles.primaryBtn} ${bothReady ? styles['primaryBtn--ready'] : ''}`}
            >
              {bothReady ? 'Start match →' : 'Awaiting both ready'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
