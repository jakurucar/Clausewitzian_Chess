export default function VCDrawerModal({ victoryConditions, scores, onClose }) {
  const vcs = victoryConditions ?? [];
  const vcRows = [
    {
      id: 'VC1',
      title: 'King Capture',
      desc: "Capture your opponent's king.",
      done: scores?.vcKing,
      value: scores?.vcKing ? '✓' : '—',
      active: vcs.includes('King Capture'),
    },
    {
      id: 'VC2',
      title: 'Three Check',
      desc: 'Put your opponent in check three times.',
      done: scores?.vcChecks >= 3,
      value: `${scores?.vcChecks ?? 0} / 3`,
      active: vcs.includes('Three Check'),
    },
    {
      id: 'VC3',
      title: 'Most Material',
      desc: 'End with more total piece value than your opponent.',
      done: false,
      value: `${scores?.vcMaterial ?? 0} pts`,
      active: vcs.includes('Most Material'),
    },
    {
      id: 'VC4',
      title: 'Most Pieces',
      desc: 'End with more pieces on the board than your opponent.',
      done: false,
      value: `${scores?.vcPieces ?? 0}`,
      active: vcs.includes('Most Pieces'),
    },
  ];

  return (
    <div className="mo-backdrop">
      <div className="mo-card" style={{ maxWidth: 460 }}>
        <div className="cw-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className="cw-eyebrow">Victory conditions · secret</span>
            <h2 className="mo-card__title" style={{ marginTop: 4, fontSize: 22 }}>
              Four paths.{' '}
              {vcs.length > 1 ? `Yours are ${vcs.length} of them.` : 'Yours is one of them.'}
            </h2>
          </div>
          <button className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon" onClick={onClose}>
            ×
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {vcRows.map((vc) => (
            <div
              key={vc.id}
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr auto',
                gap: 14,
                alignItems: 'center',
                padding: vc.active ? '16px 18px' : '12px 14px',
                borderRadius: 'var(--r-md)',
                background: vc.done
                  ? 'rgba(127,208,149,0.08)'
                  : vc.active
                    ? 'var(--violet-soft)'
                    : 'rgba(255,255,255,0.02)',
                border:
                  '1px solid ' +
                  (vc.done
                    ? 'rgba(127,208,149,0.25)'
                    : vc.active
                      ? 'rgba(167,139,250,0.5)'
                      : 'var(--line)'),
                opacity: !vc.active && !vc.done ? 0.7 : 1,
              }}
            >
              <div
                style={{
                  width: vc.active ? 36 : 32,
                  height: vc.active ? 36 : 32,
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  background: vc.done
                    ? 'var(--sage)'
                    : vc.active
                      ? 'var(--violet)'
                      : 'var(--violet-soft)',
                  color: vc.done || vc.active ? '#0e0a1c' : 'var(--violet)',
                }}
              >
                {vc.done ? '✓' : vc.id.replace('VC', '')}
              </div>
              <div>
                <div
                  style={{
                    fontSize: vc.active ? 14 : 13,
                    fontWeight: 600,
                    color: vc.active ? 'var(--violet)' : 'var(--fg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {vc.title}
                  {vc.active && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        background: 'var(--violet-soft)',
                        color: 'var(--violet)',
                        borderRadius: 4,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                      }}
                    >
                      required
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 2 }}>{vc.desc}</div>
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: vc.done ? 'var(--sage)' : 'var(--fg-2)',
                }}
              >
                {vc.value}
              </div>
            </div>
          ))}
        </div>

        <p style={{ fontSize: 11, color: 'var(--fg-3)', margin: 0, textAlign: 'center' }}>
          Your {vcs.length > 1 ? 'VCs are' : 'VC is'} secret — your opponent cannot see which
          condition{vcs.length > 1 ? 's' : ''} you're pursuing.
        </p>
      </div>
    </div>
  );
}
