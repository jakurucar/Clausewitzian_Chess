import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLoginFlow } from '../hooks/useLoginFlow';
import { randomUsername } from '../lib/usernames.js';

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}

export default function Login() {
  const [username, setUsername] = useState(() => randomUsername());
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

  useEffect(() => {
    if (!import.meta.env.VITE_TEST_MODE) return;
    window.__setTestUsername = (name) => setUsername(name);
    return () => { delete window.__setTestUsername; };
  }, []);

  function handleConnect() {
    if (joining) return;
    setJoining(true);
    setLoginError(null);
    setPlayerName(username);
    const token = sessionStorage.getItem('sessionToken');
    socket.emit('login', { username, token });
  }

  return (
    <div className="cw-page lg-page">
      <div className="cw-page__aurora" />
      <div className="cw-page__grid" />

      <header className="lg-header">
        <span className="cw-mark">
          <span className="cw-mark__glyph">♞</span>
          <a href="https://en.wikipedia.org/wiki/Carl_von_Clausewitz" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>Clausewitzian Chess</a>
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
          <span className="cw-eyebrow">Chess played with imperfect and uncertain information.</span>
          <h1 className="lg-hero__h1">
            You chose your pieces <em>before the fog fell.</em><br />
            Your pieces don't always cooperate.<br />
            Only you know what winning looks like.
          </h1>
          <p className="lg-hero__sub">
            Before play begins, you compose your force within a point budget. Once the game
            starts, the board conceals what your pieces can't see, a random class of pieces
            refuses to move each turn, and each player is working toward a secret victory
            condition their opponent will never know.
          </p>
          <div className="lg-rules">
            <div className="lg-rule">
              <span className="lg-rule__num">i.</span>
              <span><strong>Fog.</strong> You see only the squares your pieces can see. The rest of the board is dark.</span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">ii.</span>
              <span><strong>Friction.</strong> Each turn, one class of piece refuses to move. Your bishops might be grounded, your knights frozen — you can't always act where you planned.</span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">iii.</span>
              <span><strong>Victory conditions.</strong> Each player draws a secret objective at game start. You don't know theirs. They don't know yours. You can both win, or neither of you can.</span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">iv.</span>
              <span><strong>Force composition.</strong> Before the fog descends, you build your army within a point budget. The pieces you choose shape what you can see, what you can threaten, and what friction can take from you.</span>
            </div>
          </div>
        </div>

        <div className="cw-card lg-card">
          <div>
            <h2 className="lg-card__title">Take a seat</h2>
            <p className="lg-card__sub">You've been assigned a name. Re-roll if you hate it.</p>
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="cw-label">Your name</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  className={`cw-input${loginError ? ' cw-input--error' : ''}`}
                  style={{ flex: 1, display: 'flex', alignItems: 'center' }}
                >
                  {username}
                </span>
                <button
                  className="cw-btn cw-btn--ghost cw-btn--sm"
                  type="button"
                  disabled={joining}
                  onClick={() => setUsername(randomUsername())}
                >
                  Re-roll
                </button>
              </div>
            </div>
            <button
              className="cw-btn cw-btn--primary cw-btn--lg"
              type="button"
              disabled={joining}
              onClick={handleConnect}
            >
              {joining ? 'Joining…' : 'Connect →'}
            </button>
          </div>

          <div className="lg-foot">
            <span>MIT LL / DARPA research variant</span>
            <a href="https://github.com/jakurucar/Clausewitzian_Chess" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--fg-3)', marginLeft: 8 }}>GitHub</a>
          </div>
        </div>
      </main>
    </div>
  );
}
