import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLoginFlow } from '../hooks/useLoginFlow';
import { randomUsername } from '../lib/usernames.js';
import GamePreviewLoop from '../components/GamePreviewLoop.jsx';
import { recordedGames } from '../data/recordedGames.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function Login() {
  const [loginState, setLoginState] = useState(() => ({
    options: [randomUsername(), randomUsername()],
    selectedIdx: 0,
  }));
  const { options, selectedIdx } = loginState;
  const username = options[selectedIdx];

  const [joining, setJoining] = useState(false);

  const { loginError, setLoginError, setPlayerName } = useConnectionStore();

  useLoginFlow();

  useEffect(() => {
    socket.connect();
    return () => {};
  }, []);

  useEffect(() => {
    function onDisconnect() {
      setJoining(false);
    }
    socket.on('disconnect', onDisconnect);
    return () => socket.off('disconnect', onDisconnect);
  }, []);

  useEffect(() => {
    if (loginError) setJoining(false);
  }, [loginError]);

  useEffect(() => {
    if (!import.meta.env.VITE_TEST_MODE) return;
    // Sets option 0 to `name` and forces selection to index 0 — atomic single update.
    window.__setTestUsername = (name) => {
      setLoginState((prev) => ({ options: [name, prev.options[1]], selectedIdx: 0 }));
    };
    return () => {
      delete window.__setTestUsername;
    };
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

      <GamePreviewLoop games={recordedGames} />

      <header className="lg-header">
        <span className="cw-mark">
          <span className="cw-mark__glyph">♞</span>
          <a
            href="https://en.wikipedia.org/wiki/Carl_von_Clausewitz"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'inherit', textDecoration: 'none' }}
          >
            Clausewitzian Chess
          </a>
        </span>
        <nav className="lg-nav">
          <span className="cw-pill cw-pill--success">
            <span className="cw-pill__dot" /> Server live
          </span>
          <ThemeToggle />
        </nav>
      </header>

      <main className="lg-main">
        <div className="lg-hero">
          <span className="cw-eyebrow">Chess played with imperfect and uncertain information.</span>
          <h1 className="lg-hero__h1">
            You chose your pieces <em>before the fog fell.</em>
            <br />
            Your pieces don't always cooperate.
            <br />
            Only you know what winning looks like.
          </h1>
          <p className="lg-hero__sub">
            Before play begins, you compose your force within a point budget. Once the game starts,
            the board conceals what your pieces can't see, a random class of pieces refuses to move
            each turn, and each player is working toward a secret victory condition their opponent
            will never know.
          </p>
          <div className="lg-rules">
            <div className="lg-rule">
              <span className="lg-rule__num">i.</span>
              <span>
                <strong>Fog.</strong> You see only the squares your pieces can see. The rest of the
                board is dark.
              </span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">ii.</span>
              <span>
                <strong>Friction.</strong> Each turn, one class of piece refuses to move. Your
                bishops might be grounded, your knights frozen — you can't always act where you
                planned.
              </span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">iii.</span>
              <span>
                <strong>Victory conditions.</strong> Each player draws a secret objective at game
                start. You don't know theirs. They don't know yours. You can both win, or neither of
                you can.
              </span>
            </div>
            <div className="lg-rule">
              <span className="lg-rule__num">iv.</span>
              <span>
                <strong>Force composition.</strong> Before the fog descends, you build your army
                within a point budget. The pieces you choose shape what you can see, what you can
                threaten, and what friction can take from you.
              </span>
            </div>
          </div>
        </div>

        <div className="cw-card lg-card">
          <div>
            <h2 className="lg-card__title">Take a seat</h2>
            <p className="lg-card__sub">Pick a name. Re-roll for a new pair.</p>
          </div>

          {loginError && (
            <div className="lg-error">
              {loginError}
              <button
                onClick={() => setLoginError(null)}
                style={{
                  marginLeft: 8,
                  background: 'none',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                ×
              </button>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="cw-label">Your name</label>
              <div className="lg-username-options">
                {options.map((name, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`lg-username-option${selectedIdx === idx ? ' lg-username-option--selected' : ''}${loginError && selectedIdx === idx ? ' lg-username-option--error' : ''}`}
                    disabled={joining}
                    onClick={() => setLoginState((prev) => ({ ...prev, selectedIdx: idx }))}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  className="cw-btn cw-btn--ghost cw-btn--sm"
                  type="button"
                  disabled={joining}
                  onClick={() =>
                    setLoginState({ options: [randomUsername(), randomUsername()], selectedIdx: 0 })
                  }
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
            <a
              href="https://github.com/jakurucar/Clausewitzian_Chess"
              target="_blank"
              rel="noopener noreferrer"
              className="lg-github-link"
            >
              <svg
                height="16"
                width="16"
                viewBox="0 0 16 16"
                aria-hidden="true"
                fill="currentColor"
              >
                <path
                  d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38
                  0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13
                  -.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87
                  2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95
                  0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82
                  .64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82
                  2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15
                  0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48
                  0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
                />
              </svg>
              View on GitHub
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
