import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './AdminConfigModal.module.css';

const PRESETS = [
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

// Inline mark indicators — two small dots (my color / opponent color)
function MarkDots({ myMark, opMark }) {
  return (
    <span className={styles.markDots}>
      <span
        className={`${styles.dot} ${myMark === 'ok' ? styles.dotOkMe : styles.dotNeutral}`}
        title="Your mark"
      >
        {myMark === 'ok' ? '✓' : ''}
      </span>
      <span
        className={`${styles.dot} ${opMark === 'ok' ? styles.dotOkOp : styles.dotNeutral}`}
        title="Opponent's mark"
      >
        {opMark === 'ok' ? '✓' : ''}
      </span>
    </span>
  );
}

export default function AdminConfigModal({ onClose }) {
  const { playerName, gameId, playerColor, opponentName } = useConnectionStore();
  const { setMaxTurns, setMaxBudget } = useGameStore();

  // Local UI state — initialised from store defaults, overwritten by first settingsState
  const [activePreset, setActivePreset] = useState('standard');
  const [turns, setTurns] = useState(20);
  const [budget, setBudget] = useState(42);

  // Consensus marks received from server — keyed 'matchSettings'
  const [marks, setMarks] = useState({ white: 'neutral', black: 'neutral' });
  const [readyFlags, setReadyFlags] = useState({ white: false, black: false });

  const myColor = playerColor ?? 'white';
  const opColor = myColor === 'white' ? 'black' : 'white';
  const opDisplayName = opponentName ?? (opColor === 'white' ? 'White' : 'Black');

  const myMark = marks[myColor] ?? 'neutral';
  const opMark = marks[opColor] ?? 'neutral';
  const myReady = readyFlags[myColor] ?? false;
  const opReady = readyFlags[opColor] ?? false;
  const bothReady = myReady && opReady;

  // Determine if current values match a preset
  function detectPreset(t, b) {
    const match = PRESETS.find((p) => p.turns === t && p.budget === b);
    return match ? match.k : null;
  }

  useEffect(() => {
    function onSettingsState(payload) {
      const { matchSettings, marks: m, readyFlags: rf } = payload;
      if (matchSettings) {
        const t = matchSettings.maxTurns ?? turns;
        const b = matchSettings.maxBudget ?? budget;
        setTurns(t);
        setBudget(b);
        setActivePreset(detectPreset(t, b));
      }
      if (m?.matchSettings) setMarks(m.matchSettings);
      if (rf) setReadyFlags(rf);
    }

    socket.on('settingsState', onSettingsState);
    return () => socket.off('settingsState', onSettingsState);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function emitUpdate(t, b) {
    socket.emit('settingsUpdate', {
      userId: playerName,
      gameId,
      path: 'matchSettings',
      value: { maxTurns: t, maxBudget: b },
    });
    // Update local store so in-game UI reflects the new values immediately
    setMaxTurns(t);
    setMaxBudget(b);
  }

  function pickPreset(p) {
    setActivePreset(p.k);
    setTurns(p.turns);
    setBudget(p.budget);
    emitUpdate(p.turns, p.budget);
  }

  function handleTurnsChange(e) {
    const v = Number(e.target.value);
    setTurns(v);
    setActivePreset(detectPreset(v, budget));
    emitUpdate(v, budget);
  }

  function handleBudgetChange(e) {
    const v = Number(e.target.value);
    setBudget(v);
    setActivePreset(detectPreset(turns, v));
    emitUpdate(turns, v);
  }

  function handleReadyUp() {
    socket.emit('settingsReadyUp', { userId: playerName, gameId });
  }

  function handleReset() {
    socket.emit('settingsReset', { userId: playerName, gameId });
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.frame} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <span className={styles.eyebrow}>Match settings</span>
            <h2 className={styles.title}>
              Choose your <em className={styles.titleAccent}>tempo</em>
            </h2>
          </div>

          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>

          {/* My chip */}
          <div className={`${styles.playerChip} ${myReady ? styles.chipReady : ''}`}>
            <div className={`${styles.avatar} ${myColor === 'white' ? styles.avatarWhite : styles.avatarBlack}`}>
              {myColor === 'white' ? '♔' : '♚'}
            </div>
            <div className={styles.chipInfo}>
              <span className={styles.chipName}>{playerName}<span className={styles.chipYou}> · you</span></span>
              <span className={styles.chipStatus}>{myReady ? 'ready' : 'reviewing'}</span>
            </div>
            <button
              className={`${styles.readyBtn} ${myReady ? styles.readyBtnActive : ''}`}
              onClick={handleReadyUp}
            >
              {myReady ? '✓ Ready' : 'Ready up'}
            </button>
          </div>

          <span className={styles.vs}>vs</span>

          {/* Opponent chip */}
          <div className={`${styles.playerChip} ${opReady ? styles.chipReady : ''}`}>
            <div className={`${styles.avatar} ${opColor === 'white' ? styles.avatarWhite : styles.avatarBlack}`}>
              {opColor === 'white' ? '♔' : '♚'}
            </div>
            <div className={styles.chipInfo}>
              <span className={styles.chipName}>{opDisplayName}</span>
              <span className={styles.chipStatus}>{opReady ? 'ready' : 'reviewing'}</span>
            </div>
            <span className={`${styles.opStatus} ${opReady ? styles.opStatusReady : ''}`}>
              {opReady ? '✓ ready' : 'reviewing'}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className={styles.body}>
          <div className={styles.presetHint}>
            <span className={styles.eyebrow}>Pick a tempo · or fine-tune below</span>
            <span className={styles.hintNote}>tap a preset to propose · both players must ready</span>
          </div>

          {/* Preset cards */}
          <div className={styles.presetGrid}>
            {PRESETS.map((p, i) => {
              const sel = activePreset === p.k;
              return (
                <button
                  key={p.k}
                  className={`${styles.presetCard} ${sel ? styles.presetCardSelected : ''}`}
                  onClick={() => pickPreset(p)}
                >
                  {/* Icon + marks row */}
                  <div className={styles.cardTop}>
                    <div className={`${styles.cardIcon} ${sel ? styles.cardIconSelected : ''}`}>
                      {p.icon}
                    </div>
                    <div className={styles.cardSpacer} />
                    <MarkDots
                      myMark={sel ? myMark : 'neutral'}
                      opMark={i === 2 && opMark === 'ok' ? 'ok' : 'neutral'}
                    />
                  </div>

                  <div className={styles.cardLabel}>{p.label}</div>

                  {/* Stats row */}
                  <div className={styles.cardStats}>
                    <div className={styles.statCell}>
                      <div className={styles.statKey}>Turns</div>
                      <div className={styles.statValWhite}>{p.turns}</div>
                    </div>
                    <div className={styles.statCell}>
                      <div className={styles.statKey}>Budget</div>
                      <div className={styles.statValCream}>{p.budget}</div>
                    </div>
                  </div>

                  <p className={styles.cardDesc}>{p.desc}</p>

                  {sel && <span className={styles.checkBadge}>✓</span>}
                </button>
              );
            })}
          </div>

          {/* Fine-tune section */}
          <div className={styles.fineTune}>
            {/* Turns slider */}
            <div className={styles.fieldBlock}>
              <div className={styles.fieldHeader}>
                <span className={styles.fieldLabel}>Turn limit</span>
                <div className={styles.fieldRight}>
                  <span className={styles.fieldValViolet}>{turns}</span>
                  <MarkDots myMark={myMark} opMark={opMark} />
                </div>
              </div>
              <input
                type="range"
                min={4}
                max={60}
                step={1}
                value={turns}
                onChange={handleTurnsChange}
                className={styles.slider}
                style={{ accentColor: 'var(--violet)' }}
              />
            </div>

            {/* Budget slider */}
            <div className={styles.fieldBlock}>
              <div className={styles.fieldHeader}>
                <span className={styles.fieldLabel}>Point budget</span>
                <div className={styles.fieldRight}>
                  <span className={styles.fieldValCream}>{budget}</span>
                  <MarkDots myMark={myMark} opMark={opMark} />
                </div>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={1}
                value={budget}
                onChange={handleBudgetChange}
                className={styles.slider}
                style={{ accentColor: 'var(--cream)' }}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <span className={styles.footerNote}>editing anything clears both ready flags</span>
          <div className={styles.footerSpacer} />
          <button className={styles.btnGhost} onClick={handleReset}>Use Standard</button>
          <button
            className={`${styles.btnPrimary} ${!bothReady ? styles.btnDisabled : ''}`}
            disabled={!bothReady}
            onClick={bothReady ? onClose : undefined}
          >
            {bothReady ? 'Start match →' : 'Awaiting both ready'}
          </button>
        </div>
      </div>
    </div>
  );
}
