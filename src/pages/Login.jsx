import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLoginFlow } from '../hooks/useLoginFlow';

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}

export default function Login() {
  const [username, setUsername] = useState('');
  const [joining, setJoining] = useState(false);

  const { loginError, setLoginError, setPlayerName } = useConnectionStore();

  useLoginFlow();

  useEffect(() => {
    socket.connect();
    return () => {};
  }, []);

  useEffect(() => {
    function onDisconnect() { setJoining(false); }
    socket.on('disconnect', onDisconnect);
    return () => socket.off('disconnect', onDisconnect);
  }, []);

  useEffect(() => {
    if (loginError) setJoining(false);
  }, [loginError]);

  function handleSubmit(e) {
    e.preventDefault();
    const name = username.trim();
    if (!name || joining) return;
    setJoining(true);
    setLoginError(null);
    setPlayerName(name);
    socket.emit('login', name);
  }

  return (
    <div className="cw-page lg-page">
      <div className="cw-page__aurora" />
      <div className="cw-page__grid" />

      <header className="lg-header">
        <span className="cw-mark">
          <span className="cw-mark__glyph">♞</span>
          Clausewitzian
        </span>
        <nav className="lg-nav">
          <span className="cw-pill cw-pill--success">
            <span className="cw-pill__dot" /> Server live
          </span>
          <button className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon" title="Toggle theme" onClick={toggleTheme}>☾</button>
        </nav>
      </header>

      <main className="lg-main">
        <div className="lg-hero">
          <span className="cw-eyebrow">A chess variant for the patient mind</span>
          <h1 className="lg-hero__h1">
            Chess with <em>fog,</em><br />
            and a goal known<br />
            only to <em>you.</em>
          </h1>
          <p className="lg-hero__sub">
            Three rules bend chess into something new. The board hides what you cannot
            see. One piece-class refuses to move. Your win condition is yours alone.
          </p>
          <div className="lg-rules">
            <div className="lg-rule">
              <span className="lg-rule__num">i.</span>
              <span><strong>Fog.</strong> You see only the squares your pieces can see.</span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">ii.</span>
              <span><strong>Friction.</strong> Each turn, one class of piece refuses to move.</span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">iii.</span>
              <span><strong>Fates.</strong> Your victory condition is drawn at random. So is theirs.</span>
            </div>
          </div>
        </div>

        <div className="cw-card lg-card">
          <div>
            <h2 className="lg-card__title">Take a seat</h2>
            <p className="lg-card__sub">Choose a name. We'll pair you with another player.</p>
          </div>

          {loginError && (
            <div className="lg-error">
              {loginError}
              <button
                onClick={() => setLoginError(null)}
                style={{ marginLeft: 8, background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
              >×</button>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="cw-label">Your handle</label>
              <input
                className={`cw-input${loginError ? ' cw-input--error' : ''}`}
                type="text"
                placeholder="callsign"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={30}
                disabled={joining}
                autoFocus
              />
            </div>
            <button
              className="cw-btn cw-btn--primary cw-btn--lg"
              type="submit"
              disabled={!username.trim() || joining}
            >
              {joining ? 'Joining…' : 'Enter the lobby →'}
            </button>
          </form>

          <div className="lg-foot">
            <span>Fog · Friction · Fates</span>
            <span>MIT / DARPA research variant</span>
          </div>
        </div>
      </main>
    </div>
  );
}
