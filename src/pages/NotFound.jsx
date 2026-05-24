import { useNavigate } from 'react-router-dom';
import { useConnectionStore } from '../store/connectionStore';

export default function NotFound() {
  const navigate = useNavigate();
  const playerName = useConnectionStore((s) => s.playerName);

  return (
    <div className="cw-page lg-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="cw-card" style={{ maxWidth: 420, textAlign: 'center', padding: '48px 40px' }}>
        <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 16, opacity: 0.5 }}>404</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Page not found</h1>
        <p style={{ fontSize: 14, color: 'var(--fg-2)', marginBottom: 32 }}>
          That URL doesn't exist. Head back and try again.
        </p>
        <button
          className="cw-btn cw-btn--primary"
          onClick={() => navigate(playerName ? '/lobby' : '/login', { replace: true })}
        >
          {playerName ? 'Back to lobby' : 'Back to login'}
        </button>
      </div>
    </div>
  );
}
