import { useState } from 'react';
import socket from '../socket';

const DIFFICULTIES = [
  {
    id: 'random',
    label: 'Beginner',
    description: 'Picks moves at random.',
    badge: null,
    disabled: false,
  },
  {
    id: 'minimax',
    label: 'Intermediate',
    description: 'Thinks 3 moves ahead.',
    badge: null,
    disabled: false,
  },
  {
    id: 'stockfish',
    label: 'Hard',
    description: 'Engine-powered. Fog-blind.',
    badge: 'Fog-blind',
    disabled: false,
  },
  {
    id: 'expert',
    label: 'Expert',
    description: 'Fog-aware engine. Not yet available.',
    badge: 'Coming soon',
    disabled: true,
  },
];

export default function BotPickerModal({ onClose }) {
  const [selected, setSelected] = useState('random');

  function handleConfirm() {
    socket.emit('playvsbot', { difficulty: selected });
    onClose();
  }

  return (
    <div className="mo-backdrop" onClick={onClose}>
      <div className="mo-card bpm-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="mo-card__icon" style={{ marginBottom: 12 }}>
              ♟
            </div>
            <h2 className="mo-card__title">Play vs. Computer</h2>
          </div>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <p className="mo-card__body">
          Choose a difficulty level to start a game against the computer.
        </p>

        <div className="bpm-grid">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              className={`bpm-card-btn${selected === d.id && !d.disabled ? ' bpm-card-btn--selected' : ''}${d.disabled ? ' bpm-card-btn--disabled' : ''}`}
              onClick={() => {
                if (!d.disabled) setSelected(d.id);
              }}
              disabled={d.disabled}
              aria-pressed={selected === d.id && !d.disabled}
            >
              <span className="bpm-card-btn__label">{d.label}</span>
              {d.badge && (
                <span className={`bpm-badge${d.disabled ? ' bpm-badge--muted' : ''}`}>
                  {d.badge}
                </span>
              )}
              <span className="bpm-card-btn__desc">{d.description}</span>
            </button>
          ))}
        </div>

        <div className="mo-card__actions">
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={onClose}>
            Cancel
          </button>
          <button className="cw-btn cw-btn--primary" onClick={handleConfirm}>
            Play →
          </button>
        </div>
      </div>
    </div>
  );
}
