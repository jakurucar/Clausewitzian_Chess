import { useNavigate } from 'react-router-dom';
import { useConnectionStore } from '../store/connectionStore';

export default function NotFound() {
  const navigate = useNavigate();
  const playerName = useConnectionStore((s) => s.playerName);

  return (
    <div
      className="cw-page lg-page"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <div className="cw-card" style={{ maxWidth: 420, textAlign: 'center', padding: '48px 40px' }}>
        <div style={{ fontSize: 48, lineHeight: 1, marginBottom: 20 }}>♟︎</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>You've moved into fog</h1>
        <p style={{ fontSize: 14, color: 'var(--fg-2)', marginBottom: 4 }}>
          No pieces visible here.
        </p>
        <p style={{ fontSize: 12, color: 'var(--fg-3)', fontStyle: 'italic', marginBottom: 32 }}>
          "Intelligence regarding enemy forces is often false or uncertain."
        </p>
        <button
          className="cw-btn cw-btn--primary"
          onClick={() => navigate(playerName ? '/lobby' : '/login', { replace: true })}
        >
          {playerName ? 'Back to known territory' : 'Back to login'}
        </button>
      </div>
    </div>
  );
}
