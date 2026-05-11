import { useState } from 'react';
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
  const { players, activeGames, inviteState, sentInviteTo, setSentInviteTo, setInviteState, searching, setSearching } = useLobbyStore();

  useLobbyEvents();

  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');

  if (!playerName) return <Navigate to="/login" replace />;

  const others = players.filter((p) => p !== playerName);
  const filtered = others.filter((p) => p.toLowerCase().includes(search.toLowerCase()));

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

  function startQuickMatch() {
    socket.emit('quickmatch');
    // Optimistically mark as searching — server will confirm with 'quickmatchQueued'
    // or immediately match us (in which case 'invitereceived' fires and clears this).
    setSearching(true);
  }

  function cancelQuickMatch() {
    // No server-side cancel handler yet — just clear local state.
    // The server will remove us from the queue on disconnect or 'tolobby'.
    // Known limitation: if another player matches us between cancel and disconnect,
    // we'll receive 'invitereceived' — the modal will appear and the player can deny it.
    setSearching(false);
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
          <a href="https://en.wikipedia.org/wiki/Carl_von_Clausewitz" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>Clausewitzian Chess</a>
          <span className="cw-pill" style={{ marginLeft: 8, fontSize: 11 }}>Lobby</span>
        </span>
        <div className="lb-user">
          Playing as <strong style={{ color: 'var(--violet)' }}>{playerName}</strong>
          <button className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon" title="Toggle theme" onClick={toggleTheme}>☾</button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="lb-main">
        <section className="lb-hero">
          {/* Quick-match card */}
          <div className="lb-quick">
            <span className="cw-eyebrow">Quick match</span>
            <h2 className="lb-quick__h">Find an opponent.</h2>
            <p className="lb-quick__sub">
              We'll pair you with another player looking for a quick match. Standard rules: 20 turns,
              random victory conditions, full fog.
            </p>
            <div className="lb-quick__row">
              {searching ? (
                <>
                  <button
                    className="cw-btn cw-btn--primary cw-btn--lg"
                    disabled
                  >
                    Searching…
                  </button>
                  <button
                    className="cw-btn cw-btn--ghost cw-btn--sm"
                    onClick={cancelQuickMatch}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  className="cw-btn cw-btn--primary cw-btn--lg"
                  disabled={inviteState !== 'none'}
                  onClick={startQuickMatch}
                >
                  Find a match
                </button>
              )}
              <span className="lb-quick__count">
                {others.length} {others.length === 1 ? 'other' : 'others'} online
              </span>
            </div>
          </div>

          {/* Invite banner when we sent an invite */}
          {inviteState === 'sent' && (
            <div className="lb-quick" style={{ background: 'rgba(212,177,103,0.08)', borderColor: 'rgba(212,177,103,0.25)' }}>
              <span className="cw-eyebrow" style={{ color: 'var(--brass)' }}>Waiting on {sentInviteTo}</span>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-2)' }}>
                You've challenged <strong style={{ color: 'var(--fg)' }}>{sentInviteTo}</strong>. Waiting for them to respond.
              </p>
              <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={rescind} style={{ alignSelf: 'flex-start' }}>
                Cancel invite
              </button>
            </div>
          )}

          {/* Player list */}
          <div>
            <div className="lb-section-h">
              <h3>Challenge a player</h3>
              {others.length > 0 && (
                <span className="cw-pill" style={{ fontSize: 11, padding: '4px 10px' }}>
                  {others.length} online
                </span>
              )}
            </div>

            {others.length > 0 && (
              <input
                className="cw-input"
                type="text"
                placeholder="Search players…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ marginBottom: 10, width: '100%' }}
              />
            )}

            {others.length === 0 ? (
              <p className="lb-empty">Nobody else is here yet. Share the link to get a game going.</p>
            ) : search && filtered.length === 0 ? (
              <p className="lb-empty">No players matching "{search}"</p>
            ) : (
              <div className="lb-players" role="list">
                {filtered.map((id) => (
                  <div key={id} role="listitem" className={`lb-player${sentInviteTo === id ? ' lb-player--invited' : ''}`}>
                    <div className="cw-avatar cw-avatar--sm">{initials(id)}</div>
                    <div>
                      <div className="lb-player__name">{id}</div>
                    </div>
                    <span className="cw-pill cw-pill--success" style={{ fontSize: 10, padding: '3px 8px' }}>
                      <span className="cw-pill__dot" /> online
                    </span>
                    {sentInviteTo === id ? (
                      <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={rescind}>Cancel invite</button>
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
            <h3>Games in progress</h3>
            {activeGames.length > 0 && (
              <span className="cw-pill cw-pill--brass" style={{ fontSize: 11, padding: '4px 10px' }}>
                {activeGames.length} in progress
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, margin: '10px 0' }}>
            <button
              className={`cw-btn cw-btn--sm${gameFilter === 'all' ? ' cw-btn--primary' : ' cw-btn--ghost'}`}
              onClick={() => setGameFilter('all')}
            >
              All
            </button>
            <button
              className={`cw-btn cw-btn--sm${gameFilter === 'spectatable' ? ' cw-btn--primary' : ' cw-btn--ghost'}`}
              onClick={() => { setGameFilter('spectatable'); navigate('/spectator'); }}
            >
              Spectatable
            </button>
          </div>

          {activeGames.length === 0 ? (
            <p className="lb-empty">No games in progress.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeGames.map((g) => {
                const maxTurns = g.settings?.matchSettings?.maxTurns ?? g.maxTurns ?? 20;
                const moveCount = g.moveCount ?? 0;
                const progress = Math.min(moveCount / maxTurns, 1);
                const ageMs = g.startedAt ? Date.now() - g.startedAt : null;
                const ageMins = ageMs != null ? Math.floor(ageMs / 60000) : null;
                return (
                  <div
                    key={g.id}
                    className="lb-game"
                    onClick={() => navigate(`/spectator?gameId=${g.id}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="lb-game__row">
                      <span className="lb-game__pair">
                        ♔ {g.users?.white} <span style={{ color: 'var(--fg-3)' }}>vs</span> ♚ {g.users?.black}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--fg-3)', marginTop: 4 }}>
                      <span>Turn {moveCount} / {maxTurns}</span>
                      {ageMins != null && <span>{ageMins === 0 ? '< 1 min ago' : `${ageMins} min`}</span>}
                    </div>
                    <div className="lb-progress" style={{ marginTop: 6 }}>
                      <div className="lb-progress__fill" style={{ width: `${progress * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </main>

      {inviteState === 'received' && <InviteModal />}
    </div>
  );
}
