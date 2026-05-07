import { Navigate, useNavigate } from 'react-router-dom';

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
  localStorage.setItem('cw-theme', next);
}
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';
import { useLobbyEvents } from '../hooks/useLobbyEvents';
import InviteModal from './InviteModal';

export default function Lobby() {
  const navigate = useNavigate();
  const { playerName, setPlayerName, setPhase } = useConnectionStore();
  const { players, activeGames, inviteState, sentInviteTo, setSentInviteTo, setInviteState } = useLobbyStore();

  useLobbyEvents();

  if (!playerName) return <Navigate to="/login" replace />;

  const others = players.filter((p) => p !== playerName);

  function sendInvite(targetId) {
    socket.emit('sendinvite', targetId);
    setInviteState('sent');
    setSentInviteTo(targetId);
  }

  function rescind() {
    socket.emit('inviterescinded', sentInviteTo);
    setInviteState('none');
    setSentInviteTo(null);
  }

  function logout() {
    socket.disconnect();
    setPlayerName(null);
    setPhase('login');
    navigate('/login', { replace: true });
  }

  function initials(name) {
    return name.slice(0, 2).toUpperCase();
  }

  return (
    <div className="cw-page lb-page">
      <div className="cw-page__aurora" />

      <header className="lb-header">
        <span className="cw-mark">
          <span className="cw-mark__glyph">♞</span>
          Clausewitzian
          <span className="cw-pill" style={{ marginLeft: 8, fontSize: 11 }}>Lobby</span>
        </span>
        <div className="lb-user">
          Signed in as <strong style={{ color: 'var(--violet)' }}>{playerName}</strong>
          <button className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon" title="Toggle theme" onClick={toggleTheme}>☾</button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={logout}>Logout</button>
        </div>
      </header>

      <main className="lb-main">
        <section className="lb-hero">
          {/* Quick-match card — TODO: emit 'quickmatch' when backend supports it */}
          <div className="lb-quick">
            <span className="cw-eyebrow">Quick match</span>
            <h2 className="lb-quick__h">Find an opponent <em>now.</em></h2>
            <p className="lb-quick__sub">
              We'll pair you with the next player who joins. Standard rules: 20 turns,
              random victory conditions, fog of war.
            </p>
            <div className="lb-quick__row">
              <button
                className="cw-btn cw-btn--primary cw-btn--lg"
                disabled
                title="Quick match coming soon"
              >
                Find a match
              </button>
              <span className="lb-quick__count">
                {others.length} {others.length === 1 ? 'other' : 'others'} online
              </span>
            </div>
          </div>

          {/* Invite banner when we sent an invite */}
          {inviteState === 'sent' && (
            <div className="lb-quick" style={{ background: 'rgba(212,177,103,0.08)', borderColor: 'rgba(212,177,103,0.25)' }}>
              <span className="cw-eyebrow" style={{ color: 'var(--brass)' }}>Awaiting response</span>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-2)' }}>
                Invite sent to <strong style={{ color: 'var(--fg)' }}>{sentInviteTo}</strong>…
              </p>
              <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={rescind} style={{ alignSelf: 'flex-start' }}>
                Rescind
              </button>
            </div>
          )}

          {/* Player list */}
          <div>
            <div className="lb-section-h">
              <h3>Or challenge a player</h3>
              {others.length > 0 && (
                <span className="cw-pill" style={{ fontSize: 11, padding: '4px 10px' }}>
                  {others.length} online
                </span>
              )}
            </div>

            {others.length === 0 ? (
              <p className="lb-empty">No other players online. Share the link to invite someone.</p>
            ) : (
              <div className="lb-players">
                {others.map((id) => (
                  <div key={id} className={`lb-player${sentInviteTo === id ? ' lb-player--invited' : ''}`}>
                    <div className="cw-avatar cw-avatar--sm">{initials(id)}</div>
                    <div>
                      <div className="lb-player__name">{id}</div>
                    </div>
                    <span className="cw-pill cw-pill--success" style={{ fontSize: 10, padding: '3px 8px' }}>
                      <span className="cw-pill__dot" /> online
                    </span>
                    {sentInviteTo === id ? (
                      <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={rescind}>Rescind</button>
                    ) : (
                      <button
                        className="cw-btn cw-btn--brass cw-btn--sm"
                        disabled={inviteState !== 'none'}
                        onClick={() => sendInvite(id)}
                      >
                        Invite
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Live games sidebar */}
        <aside className="lb-side">
          <div className="lb-section-h" style={{ margin: 0 }}>
            <h3>Live games</h3>
            {activeGames.length > 0 && (
              <span className="cw-pill cw-pill--brass" style={{ fontSize: 11, padding: '4px 10px' }}>
                {activeGames.length} in progress
              </span>
            )}
          </div>

          {activeGames.length === 0 ? (
            <p className="lb-empty">No games in progress.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeGames.map((g) => (
                <div key={g.id} className="lb-game">
                  <div className="lb-game__row">
                    <span className="lb-game__pair">
                      {g.users?.white} <span style={{ color: 'var(--fg-3)' }}>vs</span> {g.users?.black}
                    </span>
                  </div>
                  <div className="lb-progress">
                    <div className="lb-progress__fill" style={{ width: '50%' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </main>

      {inviteState === 'received' && <InviteModal />}
    </div>
  );
}
