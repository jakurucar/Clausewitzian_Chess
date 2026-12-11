import { useState, useEffect, useCallback } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './GameSettingsModal.module.css';

// ─── Constants ────────────────────────────────────────────────────────────────

const CLOCK_PRESETS = [
  { k: 'untimed', label: 'Untimed', desc: '' },
  { k: 'bullet', label: 'Bullet', desc: '3 min' },
  { k: 'blitz', label: 'Blitz', desc: '5 min' },
  { k: 'rapid', label: 'Rapid', desc: '10 min' },
  { k: 'classical', label: 'Classical', desc: '15 min +10s' },
];

const MATCH_PRESETS = [
  {
    k: 'lightning',
    icon: '⚡',
    label: 'Lightning',
    turns: 10,
    budget: 20,
    desc: 'Blink and you lose. Maximum pressure, zero margin for error.',
  },
  {
    k: 'standard',
    icon: '⚔',
    label: 'Standard',
    turns: 20,
    budget: 42,
    desc: 'The balanced default — enough turns to run a full fog campaign.',
  },
  {
    k: 'marathon',
    icon: '🏔',
    label: 'Marathon',
    turns: 40,
    budget: 80,
    desc: 'War of attrition. Information asymmetry compounds over time.',
  },
];

const PIECE_ORDER = ['K', 'Q', 'R', 'B', 'N', 'P'];
const PIECE_GLYPHS = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
const PIECE_NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };

const PIECE_ROLES = {
  K: 'The crown. Lose it and lose the war — but it sees only what stands beside it.',
  Q: 'Long reach, every direction. Devastating in the open; vulnerable in fog.',
  R: 'Files and ranks. The siege engine — straight lines, heavy footprint.',
  B: 'Diagonals only, but at distance. Watches what others miss.',
  N: 'Leaps over terrain. Short sight, but unblockable movement.',
  P: 'The eyes of the army. Numerous, expendable, the deepest scouts.',
};

const FIELD_HELP = {
  viewRange: { label: 'Sight range', desc: 'How many squares this piece can see.', max: 8 },
  sightStrength: {
    label: 'Sight strength',
    desc: 'How well this piece sees through enemy jamming.',
    max: 2,
  },
  jammingValue: {
    label: 'Jamming',
    desc: 'Reduces enemy view range when this piece is nearby.',
    max: 2,
  },
};

const BOOLEAN_FIELDS = [
  {
    key: 'showThreatening',
    label: 'Reveals attackers',
    desc: 'When under attack from fog, the attacker is revealed.',
  },
  {
    key: 'showThreatened',
    label: 'Reveals targets',
    desc: 'When this piece can attack a hidden enemy, it is revealed.',
  },
  {
    key: 'friction',
    label: 'Friction',
    desc: "Subject to the random 'one piece type frozen' rule.",
  },
];

const DEFAULT_CAPS = {
  P: {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 1,
  },
  N: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  B: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  R: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 5,
  },
  Q: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 9,
  },
  K: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 2,
  },
};

const PIECE_PRESETS = {
  default: { label: 'Default', apply: () => deepCopy(DEFAULT_CAPS) },
  longRange: {
    label: 'Long-range',
    apply: () => {
      const c = deepCopy(DEFAULT_CAPS);
      c.B.viewRange = 4;
      c.Q.viewRange = 5;
      c.R.viewRange = 3;
      return c;
    },
  },
  blind: {
    label: 'Blind',
    apply: () => {
      const c = deepCopy(DEFAULT_CAPS);
      PIECE_ORDER.forEach((k) => {
        c[k].viewRange = 1;
      });
      return c;
    },
  },
  scouting: {
    label: 'Scouting',
    apply: () => {
      const c = deepCopy(DEFAULT_CAPS);
      c.N.viewRange = 3;
      c.P.viewRange = 3;
      return c;
    },
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function buildCaps(stored) {
  const caps = {};
  PIECE_ORDER.forEach((t) => {
    caps[t] = stored?.[t] != null ? { ...stored[t] } : { ...DEFAULT_CAPS[t] };
    caps[t.toLowerCase()] =
      stored?.[t.toLowerCase()] != null ? { ...stored[t.toLowerCase()] } : { ...DEFAULT_CAPS[t] };
  });
  return caps;
}

function detectMatchPreset(t, b) {
  return MATCH_PRESETS.find((p) => p.turns === t && p.budget === b)?.k ?? null;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MarkPair({ myMark, opMark }) {
  return (
    <span className={styles.markPair}>
      <span
        className={`${styles.markDot} ${styles[`mark--${myMark}`]} ${styles['mark--me']}`}
        title="Your mark"
      >
        {myMark === 'ok' ? '✓' : myMark === 'contested' ? '!' : ''}
      </span>
      <span
        className={`${styles.markDot} ${styles[`mark--${opMark}`]} ${styles['mark--op']}`}
        title="Opponent's mark"
      >
        {opMark === 'ok' ? '✓' : opMark === 'contested' ? '!' : ''}
      </span>
    </span>
  );
}

function RangeSlider({ value, onChange, min = 0, max = 9, accentColor = 'var(--violet)' }) {
  return (
    <div className={styles.rangeRow}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.rangeInput}
        style={{ accentColor }}
      />
      <span className={styles.rangeValue}>{value}</span>
    </div>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`${styles.toggle} ${checked ? styles.toggleOn : ''}`}
    >
      <span className={styles.toggleThumb} />
    </button>
  );
}

// Simple 7×7 sight preview grid — shows which squares a piece centered in the grid can see
function MiniBoard({ piece, viewRange, fullFog }) {
  const effectiveRange = fullFog ? 1 : viewRange;
  const SIZE = 7;
  const CENTER = 3;
  const cells = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const dist = Math.max(Math.abs(r - CENTER), Math.abs(c - CENTER));
      const isCenter = r === CENTER && c === CENTER;
      const visible = dist <= effectiveRange;
      cells.push(
        <div
          key={`${r}-${c}`}
          className={`${styles.miniCell} ${isCenter ? styles.miniCellCenter : ''} ${visible ? styles.miniCellVisible : styles.miniCellFog}`}
        >
          {isCenter && <span className={styles.miniPiece}>{PIECE_GLYPHS[piece]}</span>}
        </div>
      );
    }
  }
  return (
    <div className={styles.miniBoard}>
      <div className={styles.miniGrid}>{cells}</div>
      <p className={styles.miniLabel}>
        {fullFog ? 'Full fog — range overridden to 1' : `Sight range: ${viewRange} sq`}
      </p>
    </div>
  );
}

function ContestedCallout({
  path,
  opName,
  opValue,
  onUseTheirs,
  onSplit,
  onUseStandard,
  showSplit,
}) {
  return (
    <div className={styles.contestedRow}>
      <span className={styles.contestedText}>
        <span className={styles.contestedBadge}>!</span>
        {opName} wants {opValue}
      </span>
      <div className={styles.contestedActions}>
        <button className={styles.resolveBtn} onClick={() => onUseTheirs(path)}>
          use theirs
        </button>
        {showSplit && (
          <button className={styles.resolveBtn} onClick={() => onSplit(path)}>
            split
          </button>
        )}
        <button className={styles.resolveBtn} onClick={() => onUseStandard(path)}>
          use standard
        </button>
      </div>
    </div>
  );
}

// ─── Match Tab ────────────────────────────────────────────────────────────────

function MatchTab({
  turns,
  budget,
  fullFog,
  activePreset,
  maxVCs,
  clockPreset,
  myMark,
  opMark,
  opName,
  markValues,
  myColor,
  opColor,
  onTurnsChange,
  onBudgetChange,
  onPresetPick,
  _onFullFogChange,
  onMaxVCsChange,
  onClockPresetChange,
  onResolve,
}) {
  const opMatchValues = markValues?.matchSettings?.[opColor];
  const myMatchValues = markValues?.matchSettings?.[myColor];

  const turnsContested =
    myMark === 'ok' &&
    opMark === 'ok' &&
    opMatchValues?.maxTurns != null &&
    opMatchValues.maxTurns !== (myMatchValues?.maxTurns ?? turns);
  const budgetContested =
    myMark === 'ok' &&
    opMark === 'ok' &&
    opMatchValues?.maxBudget != null &&
    opMatchValues.maxBudget !== (myMatchValues?.maxBudget ?? budget);
  const maxVCsContested =
    myMark === 'ok' &&
    opMark === 'ok' &&
    opMatchValues?.maxVCs != null &&
    opMatchValues.maxVCs !== (myMatchValues?.maxVCs ?? maxVCs);
  const clockContested =
    myMark === 'ok' &&
    opMark === 'ok' &&
    opMatchValues?.clockPreset != null &&
    opMatchValues.clockPreset !== (myMatchValues?.clockPreset ?? clockPreset);

  const estMin = Math.round((turns * 1.5 + budget / 30) * 0.7);

  return (
    <div className={styles.matchTab}>
      {/* Preset cards */}
      <div className={styles.presetGrid}>
        {MATCH_PRESETS.map((p) => {
          const sel = activePreset === p.k;
          return (
            <button
              key={p.k}
              className={`${styles.presetCard} ${sel ? styles.presetCardSelected : ''}`}
              onClick={() => onPresetPick(p)}
            >
              <div className={styles.cardTop}>
                <div className={`${styles.cardIcon} ${sel ? styles.cardIconSel : ''}`}>
                  {p.icon}
                </div>
                <div className={styles.cardSpacer} />
                <MarkPair myMark={sel ? myMark : 'neutral'} opMark={sel ? opMark : 'neutral'} />
              </div>
              <div className={styles.cardLabel}>{p.label}</div>
              <div className={styles.cardStats}>
                <span className={styles.statViolet}>
                  {p.turns}
                  <span className={styles.statUnit}> t</span>
                </span>
                <span className={styles.statCream}>
                  {p.budget}
                  <span className={styles.statUnit}> pt</span>
                </span>
              </div>
              <p className={styles.cardDesc}>{p.desc}</p>
              {sel && <span className={styles.checkBadge}>✓</span>}
            </button>
          );
        })}
      </div>

      {/* Fine-tune */}
      <div className={styles.fineTune}>
        <div className={styles.fieldBlock}>
          <div className={styles.fieldHeader}>
            <span className={styles.fieldLabel}>Turn limit</span>
            <div className={styles.fieldRight}>
              <span className={styles.fieldValViolet}>{turns}</span>
              <MarkPair myMark={myMark} opMark={opMark} />
            </div>
          </div>
          <RangeSlider
            value={turns}
            onChange={onTurnsChange}
            min={4}
            max={60}
            accentColor="var(--violet)"
          />
          {turnsContested && (
            <ContestedCallout
              path="matchSettings"
              opName={opName}
              opValue={`${opMatchValues.maxTurns} turns`}
              onUseTheirs={onResolve.bind(null, 'matchSettings', 'useTheirs')}
              onSplit={onResolve.bind(null, 'matchSettings', 'split')}
              onUseStandard={onResolve.bind(null, 'matchSettings', 'useStandard')}
              showSplit
            />
          )}
        </div>

        <div className={styles.fieldBlock}>
          <div className={styles.fieldHeader}>
            <span className={styles.fieldLabel}>Point budget</span>
            <div className={styles.fieldRight}>
              <span className={styles.fieldValCream}>{budget}</span>
              <MarkPair myMark={myMark} opMark={opMark} />
            </div>
          </div>
          <RangeSlider
            value={budget}
            onChange={onBudgetChange}
            min={10}
            max={200}
            accentColor="var(--cream)"
          />
          {budgetContested && (
            <ContestedCallout
              path="matchSettings"
              opName={opName}
              opValue={`${opMatchValues.maxBudget} pts`}
              onUseTheirs={onResolve.bind(null, 'matchSettings', 'useTheirs')}
              onSplit={onResolve.bind(null, 'matchSettings', 'split')}
              onUseStandard={onResolve.bind(null, 'matchSettings', 'useStandard')}
              showSplit
            />
          )}
        </div>
      </div>

      {/* Victory conditions per player */}
      <div className={styles.fieldBlock}>
        <div className={styles.fieldHeader}>
          <span className={styles.fieldLabel}>Victory conditions per player</span>
          <div className={styles.fieldRight}>
            <span className={styles.fieldValViolet}>{maxVCs}</span>
            <MarkPair myMark={myMark} opMark={opMark} />
          </div>
        </div>
        <RangeSlider
          value={maxVCs}
          onChange={onMaxVCsChange}
          min={1}
          max={4}
          accentColor="var(--violet)"
        />
        {maxVCsContested && (
          <ContestedCallout
            path="matchSettings"
            opName={opName}
            opValue={`${opMatchValues.maxVCs} VC${opMatchValues.maxVCs > 1 ? 's' : ''}`}
            onUseTheirs={onResolve.bind(null, 'matchSettings', 'useTheirs')}
            onSplit={onResolve.bind(null, 'matchSettings', 'split')}
            onUseStandard={onResolve.bind(null, 'matchSettings', 'useStandard')}
            showSplit={false}
          />
        )}
      </div>

      {/* Clock */}
      <div className={styles.fieldBlock}>
        <div className={styles.fieldHeader}>
          <span className={styles.fieldLabel}>Clock</span>
          <MarkPair myMark={myMark} opMark={opMark} />
        </div>
        <div className={styles.clockPills}>
          {CLOCK_PRESETS.map((p) => (
            <button
              key={p.k}
              className={`${styles.presetPill} ${clockPreset === p.k ? styles.presetPillActive : ''}`}
              onClick={() => onClockPresetChange(p.k)}
            >
              {p.label}
              {p.desc && <span className={styles.statUnit}> · {p.desc}</span>}
            </button>
          ))}
        </div>
        {clockContested && (
          <ContestedCallout
            path="matchSettings"
            opName={opName}
            opValue={opMatchValues.clockPreset}
            onUseTheirs={onResolve.bind(null, 'matchSettings', 'useTheirs')}
            onSplit={() => {}}
            onUseStandard={onResolve.bind(null, 'matchSettings', 'useStandard')}
            showSplit={false}
          />
        )}
      </div>

      {/* Match summary */}
      <div className={styles.matchSummary}>
        <span className={styles.eyebrow}>Match summary</span>
        <div className={styles.summaryBody}>
          <div className={styles.summaryBig}>
            <span className={styles.summaryNum}>{turns}</span>
            <span className={styles.summaryUnit}> turns</span>
          </div>
          <div className={styles.summaryRows}>
            <div className={styles.summaryRow}>
              <span>Est. length</span>
              <span>~{estMin} min</span>
            </div>
            <div className={styles.summaryRow}>
              <span>Budget</span>
              <span className={styles.summaryValCream}>{budget} pts</span>
            </div>
            <div className={styles.summaryRow}>
              <span>Fog mode</span>
              <span>{fullFog ? 'Full fog' : 'Custom'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Pieces Tab ───────────────────────────────────────────────────────────────

function PiecesTab({
  caps,
  selectedPiece,
  side,
  piecePreset,
  fullFog,
  myMark,
  opMark,
  opName,
  markValues,
  _myColor,
  opColor,
  onSelectPiece,
  onSideChange,
  onPiecePresetApply,
  onCapChange,
  onFullFogChange,
  onResolve,
}) {
  const displayKey = side === 'black' ? selectedPiece.toLowerCase() : selectedPiece;
  const displayRow = caps[displayKey] ?? DEFAULT_CAPS[selectedPiece];
  const opPieceValues = markValues?.pieceCapabilities?.[opColor];

  return (
    <div className={styles.piecesTab}>
      {/* Controls row: side toggle + piece presets */}
      <div className={styles.controlRow}>
        <div className={styles.sidePills}>
          {[
            { k: 'both', l: 'Both armies' },
            { k: 'white', l: 'White' },
            { k: 'black', l: 'Black' },
          ].map((t) => (
            <button
              key={t.k}
              className={`${styles.sidePill} ${side === t.k ? styles.sidePillActive : ''}`}
              onClick={() => onSideChange(t.k)}
            >
              {t.l}
            </button>
          ))}
        </div>

        <div className={styles.piecePresets}>
          <span className={styles.presetLabel}>Preset</span>
          {Object.entries(PIECE_PRESETS).map(([k, p]) => (
            <button
              key={k}
              className={`${styles.presetPill} ${piecePreset === k ? styles.presetPillActive : ''}`}
              onClick={() => onPiecePresetApply(k)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Full fog toggle — prominent */}
      <div className={`${styles.fogToggleRow} ${fullFog ? styles.fogToggleRowOn : ''}`}>
        <div className={styles.fogToggleLeft}>
          <span className={styles.fogToggleLabel}>Full fog mode</span>
          <span className={styles.fogToggleDesc}>
            All pieces see 1 square — overrides individual sight range settings during play.
          </span>
        </div>
        <Toggle checked={fullFog} onChange={onFullFogChange} />
      </div>

      {/* Three-pane layout: roster | MiniBoard | settings */}
      <div className={styles.panes}>
        {/* Roster */}
        <div className={styles.roster}>
          <span className={styles.rosterEyebrow}>Roster · agreement</span>
          {PIECE_ORDER.map((p) => {
            const r = caps[p] ?? DEFAULT_CAPS[p];
            const active = selectedPiece === p;
            return (
              <button
                key={p}
                className={`${styles.rosterRow} ${active ? styles.rosterRowActive : ''}`}
                onClick={() => onSelectPiece(p)}
              >
                <span className={styles.rosterGlyph}>{PIECE_GLYPHS[p]}</span>
                <div className={styles.rosterInfo}>
                  <span className={`${styles.rosterName} ${active ? styles.rosterNameActive : ''}`}>
                    {PIECE_NAMES[p]}
                  </span>
                  <span className={styles.rosterStat}>
                    sight {r.viewRange} · {r.value}pt
                  </span>
                </div>
                <MarkPair myMark={myMark} opMark={opMark} />
              </button>
            );
          })}
        </div>

        {/* MiniBoard */}
        <div className={styles.miniPane}>
          <span className={styles.eyebrow}>{PIECE_NAMES[selectedPiece]} sight preview</span>
          <MiniBoard piece={selectedPiece} viewRange={displayRow.viewRange} fullFog={fullFog} />
        </div>

        {/* Settings panel */}
        <div className={styles.settings}>
          <div className={styles.pieceHeader}>
            <em className={styles.pieceName}>{PIECE_NAMES[selectedPiece]}</em>
            <p className={styles.pieceRole}>{PIECE_ROLES[selectedPiece]}</p>
          </div>

          {/* Contested callout for pieces */}
          {myMark === 'ok' && opMark === 'ok' && opPieceValues && (
            <ContestedCallout
              path="pieceCapabilities"
              opName={opName}
              opValue="different piece settings"
              onUseTheirs={onResolve.bind(null, 'pieceCapabilities', 'useTheirs')}
              onSplit={() => {}}
              onUseStandard={onResolve.bind(null, 'pieceCapabilities', 'useStandard')}
              showSplit={false}
            />
          )}

          <div className={styles.fieldGroup}>
            {/* Numeric sliders */}
            {Object.entries(FIELD_HELP).map(([key, meta]) => (
              <div key={key} className={styles.fieldRow}>
                <div className={styles.fieldLabelRow}>
                  <span className={styles.fieldLabel}>
                    {meta.label}
                    {key === 'viewRange' && fullFog && (
                      <span className={styles.fogOverride}> · overridden to 1</span>
                    )}
                  </span>
                  <div className={styles.fieldRight}>
                    <span className={styles.fieldValViolet}>{displayRow[key]}</span>
                    <MarkPair myMark={myMark} opMark={opMark} />
                  </div>
                </div>
                <RangeSlider
                  value={displayRow[key]}
                  onChange={(v) => onCapChange(selectedPiece, key, v)}
                  max={meta.max}
                />
              </div>
            ))}

            {/* Boolean toggles */}
            <div className={styles.boolGroup}>
              {BOOLEAN_FIELDS.map(({ key, label }) => (
                <div key={key} className={styles.boolRow}>
                  <span className={styles.fieldLabel}>{label}</span>
                  <Toggle
                    checked={!!displayRow[key]}
                    onChange={(v) => onCapChange(selectedPiece, key, v)}
                  />
                </div>
              ))}
            </div>

            {/* Point cost */}
            <div className={styles.fieldRow}>
              <div className={styles.fieldLabelRow}>
                <span className={styles.fieldLabel}>Point cost</span>
                <span className={styles.fieldValCream}>{displayRow.value}</span>
              </div>
              <RangeSlider
                value={displayRow.value}
                onChange={(v) => onCapChange(selectedPiece, 'value', v)}
                min={1}
                max={9}
                accentColor="var(--cream)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function GameSettingsModal({ onClose }) {
  const { playerName, gameId, playerColor, opponentName } = useConnectionStore();
  const {
    maxTurns,
    maxBudget,
    setMaxTurns,
    setMaxBudget,
    maxVCs: storeMaxVCs,
    setMaxVCs,
    clockPreset: storeClockPreset,
    setClockPreset,
    pieceCapabilities,
    setPieceCapabilities,
  } = useGameStore();

  const [tab, setTab] = useState('match');

  // Match settings
  const [turns, setTurns] = useState(maxTurns ?? 20);
  const [budget, setBudget] = useState(maxBudget ?? 42);
  const [activePreset, setActivePreset] = useState(
    () => detectMatchPreset(maxTurns ?? 20, maxBudget ?? 42) ?? 'standard'
  );
  const [fullFog, setFullFog] = useState(false);
  const [preFogCaps, setPreFogCaps] = useState(null);
  const [localMaxVCs, setLocalMaxVCs] = useState(storeMaxVCs ?? 1);
  const [localClockPreset, setLocalClockPreset] = useState(storeClockPreset ?? 'untimed');

  // Piece capabilities
  const [caps, setCaps] = useState(() => buildCaps(pieceCapabilities));
  const [selectedPiece, setSelectedPiece] = useState('Q');
  const [side, setSide] = useState('both');
  const [piecePreset, setPiecePreset] = useState('default');

  // Consensus state
  const [marks, setMarks] = useState({});
  const [readyFlags, setReadyFlags] = useState({ white: false, black: false });
  const [markValues, setMarkValues] = useState({});

  const myColor = playerColor ?? 'white';
  const opColor = myColor === 'white' ? 'black' : 'white';
  const opName = opponentName ?? (opColor === 'white' ? 'White' : 'Black');

  const matchMarks = marks.matchSettings ?? { white: 'neutral', black: 'neutral' };
  const pieceMarks = marks.pieceCapabilities ?? { white: 'neutral', black: 'neutral' };
  const myMatchMark = matchMarks[myColor] ?? 'neutral';
  const opMatchMark = matchMarks[opColor] ?? 'neutral';
  const myPieceMark = pieceMarks[myColor] ?? 'neutral';
  const opPieceMark = pieceMarks[opColor] ?? 'neutral';
  const myReady = readyFlags[myColor] ?? false;
  const opReady = readyFlags[opColor] ?? false;
  const bothReady = myReady && opReady;

  // settingsState subscription — single listener at top level.
  // Fallbacks use static defaults, not component state, to avoid stale closures.
  useEffect(() => {
    function onSettingsState(payload) {
      const {
        matchSettings,
        pieceCapabilities: pc,
        proposed,
        marks: m,
        readyFlags: rf,
        markValues: mv,
      } = payload;
      // Use proposed values for display during negotiation, just like useSetupEvents.
      // Without this, the server's settingsState response (which carries live=default
      // settings) overwrites the optimistic store update made in emitMatchUpdate.
      const displayMs = proposed?.matchSettings || matchSettings;
      const displayPc = proposed?.pieceCapabilities ?? pc;
      if (displayMs) {
        const t = displayMs.maxTurns ?? 20;
        const b = displayMs.maxBudget ?? 42;
        const ff = displayMs.fullFog ?? false;
        const mvc = displayMs.maxVCs ?? 1;
        const cp = displayMs.clockPreset ?? 'untimed';
        setTurns(t);
        setBudget(b);
        setFullFog(ff);
        setLocalMaxVCs(mvc);
        setLocalClockPreset(cp);
        setActivePreset(detectMatchPreset(t, b));
        setMaxTurns(t);
        setMaxBudget(b);
        setMaxVCs(mvc);
        setClockPreset(cp);
      }
      if (displayPc) {
        setCaps(buildCaps(displayPc));
        setPieceCapabilities(displayPc);
      }
      if (m) setMarks(m);
      if (rf) setReadyFlags(rf);
      if (mv) setMarkValues(mv);
    }
    socket.on('settingsState', onSettingsState);
    return () => socket.off('settingsState', onSettingsState);
  }, [setMaxTurns, setMaxBudget, setMaxVCs, setClockPreset, setPieceCapabilities]);

  // Auto-close for both players when both agree
  useEffect(() => {
    if (bothReady) onClose();
  }, [bothReady, onClose]);

  // Escape to close
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // ── Emit helpers ────────────────────────────────────────────────────────────

  const emitMatchUpdate = useCallback(
    (t, b, ff, mvc, cp) => {
      socket.emit('settingsUpdate', {
        userId: playerName,
        gameId,
        path: 'matchSettings',
        value: { maxTurns: t, maxBudget: b, fullFog: ff, maxVCs: mvc, clockPreset: cp },
      });
      setMaxTurns(t);
      setMaxBudget(b);
      setMaxVCs(mvc);
      setClockPreset(cp);
    },
    [playerName, gameId, setMaxTurns, setMaxBudget, setMaxVCs, setClockPreset]
  );

  const emitPieceUpdate = useCallback(
    (newCaps) => {
      socket.emit('settingsUpdate', {
        userId: playerName,
        gameId,
        path: 'pieceCapabilities',
        value: newCaps,
      });
    },
    [playerName, gameId]
  );

  function handleReadyUp() {
    socket.emit('settingsReadyUp', { userId: playerName, gameId });
  }

  function handleReset() {
    socket.emit('settingsReset', { userId: playerName, gameId });
  }

  function handleResolve(path, action) {
    socket.emit('settingsResolve', { userId: playerName, gameId, path, action });
  }

  // ── Match tab handlers ───────────────────────────────────────────────────────

  function handleTurnsChange(v) {
    setTurns(v);
    setActivePreset(detectMatchPreset(v, budget));
    emitMatchUpdate(v, budget, fullFog, localMaxVCs, localClockPreset);
  }

  function handleBudgetChange(v) {
    setBudget(v);
    setActivePreset(detectMatchPreset(turns, v));
    emitMatchUpdate(turns, v, fullFog, localMaxVCs, localClockPreset);
  }

  function handlePresetPick(p) {
    setActivePreset(p.k);
    setTurns(p.turns);
    setBudget(p.budget);
    emitMatchUpdate(p.turns, p.budget, fullFog, localMaxVCs, localClockPreset);
  }

  function handleFullFogChange(ff) {
    setFullFog(ff);
    emitMatchUpdate(turns, budget, ff, localMaxVCs, localClockPreset);
    if (ff) {
      // Save current caps and override all viewRange to 1
      setPreFogCaps(deepCopy(caps));
      const fogCaps = deepCopy(caps);
      Object.keys(fogCaps).forEach((k) => {
        fogCaps[k].viewRange = 1;
      });
      setCaps(fogCaps);
      setPieceCapabilities(fogCaps);
      emitPieceUpdate(fogCaps);
    } else if (preFogCaps) {
      // Restore caps from before fullFog was applied
      setCaps(preFogCaps);
      setPieceCapabilities(preFogCaps);
      emitPieceUpdate(preFogCaps);
      setPreFogCaps(null);
    }
  }

  function handleMaxVCsChange(v) {
    setLocalMaxVCs(v);
    emitMatchUpdate(turns, budget, fullFog, v, localClockPreset);
  }

  function handleClockPresetChange(cp) {
    setLocalClockPreset(cp);
    emitMatchUpdate(turns, budget, fullFog, localMaxVCs, cp);
  }

  // ── Pieces tab handlers ──────────────────────────────────────────────────────

  function handleCapChange(type, field, value) {
    setCaps((prev) => {
      let updated;
      if (side === 'both') {
        updated = {
          ...prev,
          [type]: { ...prev[type], [field]: value },
          [type.toLowerCase()]: { ...prev[type.toLowerCase()], [field]: value },
        };
      } else {
        const key = side === 'white' ? type : type.toLowerCase();
        updated = { ...prev, [key]: { ...prev[key], [field]: value } };
      }
      emitPieceUpdate(updated);
      return updated;
    });
  }

  function handlePiecePresetApply(name) {
    const newCaps = buildCaps(PIECE_PRESETS[name].apply());
    setCaps(newCaps);
    setPieceCapabilities(newCaps);
    emitPieceUpdate(newCaps);
    setPiecePreset(name);
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  const TABS = [
    { k: 'match', l: 'Match', icon: '⛶' },
    { k: 'pieces', l: 'Pieces', icon: '♞' },
  ];

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.eyebrow}>Game settings</span>
            <h2 className={styles.title}>
              Configure the <em className={styles.titleAccent}>match</em>
            </h2>
          </div>

          <div className={styles.chips}>
            <div className={`${styles.playerChip} ${myReady ? styles.chipReady : ''}`}>
              <div
                className={`${styles.avatar} ${myColor === 'black' ? styles.avatarBlack : styles.avatarWhite}`}
              >
                {myColor === 'black' ? '♚' : '♔'}
              </div>
              <div className={styles.chipInfo}>
                <span className={styles.chipName}>
                  {playerName ?? 'You'}
                  <span className={styles.chipYou}> · you</span>
                </span>
                <span className={styles.chipStatus}>{myReady ? 'ready' : 'reviewing'}</span>
              </div>
            </div>

            <span className={styles.vs}>vs</span>

            <div className={`${styles.playerChip} ${opReady ? styles.chipReady : ''}`}>
              <div
                className={`${styles.avatar} ${opColor === 'black' ? styles.avatarBlack : styles.avatarWhite}`}
              >
                {opColor === 'black' ? '♚' : '♔'}
              </div>
              <div className={styles.chipInfo}>
                <span className={styles.chipName}>{opName}</span>
                <span className={styles.chipStatus}>{opReady ? 'ready' : 'reviewing'}</span>
              </div>
            </div>
          </div>

          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {/* Tab strip */}
        <div className={styles.tabStrip}>
          {TABS.map((t) => (
            <button
              key={t.k}
              className={`${styles.tab} ${tab === t.k ? styles.tabActive : ''}`}
              onClick={() => setTab(t.k)}
            >
              <span>{t.icon}</span> {t.l}
            </button>
          ))}
          <div className={styles.tabFiller} />
        </div>

        {/* Body */}
        <div className={styles.body}>
          {tab === 'match' && (
            <MatchTab
              turns={turns}
              budget={budget}
              fullFog={fullFog}
              activePreset={activePreset}
              maxVCs={localMaxVCs}
              clockPreset={localClockPreset}
              myMark={myMatchMark}
              opMark={opMatchMark}
              opName={opName}
              markValues={markValues}
              myColor={myColor}
              opColor={opColor}
              onTurnsChange={handleTurnsChange}
              onBudgetChange={handleBudgetChange}
              onPresetPick={handlePresetPick}
              onFullFogChange={handleFullFogChange}
              onMaxVCsChange={handleMaxVCsChange}
              onClockPresetChange={handleClockPresetChange}
              onResolve={handleResolve}
            />
          )}
          {tab === 'pieces' && (
            <PiecesTab
              caps={caps}
              selectedPiece={selectedPiece}
              side={side}
              piecePreset={piecePreset}
              fullFog={fullFog}
              myMark={myPieceMark}
              opMark={opPieceMark}
              opName={opName}
              markValues={markValues}
              myColor={myColor}
              opColor={opColor}
              onSelectPiece={setSelectedPiece}
              onSideChange={setSide}
              onPiecePresetApply={handlePiecePresetApply}
              onCapChange={handleCapChange}
              onFullFogChange={handleFullFogChange}
              onResolve={handleResolve}
            />
          )}
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <span className={styles.footerHint}>editing anything clears both ready flags</span>
          <div className={styles.footerActions}>
            <button className={styles.ghostBtn} onClick={handleReset}>
              Use Standard
            </button>
            <button
              className={`${styles.readyBtn} ${myReady ? styles.readyBtnActive : ''}`}
              onClick={handleReadyUp}
            >
              {myReady ? '✓ Ready' : 'Ready up'}
            </button>
            <button
              className={`${styles.primaryBtn} ${!bothReady ? styles.primaryBtnDisabled : ''}`}
              disabled={!bothReady}
            >
              {bothReady ? 'Start match →' : 'Awaiting both ready'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
