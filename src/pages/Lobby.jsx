import { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';
import { useLastGameStore } from '../store/lastGameStore';
import { useLobbyEvents } from '../hooks/useLobbyEvents';
import MatchmakingHub from './MatchmakingHub';
import ReplayViewer from '../components/ReplayViewer';
import BotPickerModal from './BotPickerModal';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';
import ThemeToggle from '../components/ThemeToggle.jsx';

const STATUS_LABEL = {
  available: 'Available',
  searching: 'In queue',
  'in-setup': 'Setting up',
  'in-game': 'In game',
};
const STATUS_COLOR = {
  available: 'var(--sage)',
  searching: 'var(--violet)',
  'in-setup': 'var(--brass)',
  'in-game': 'var(--fg-3)',
};

export default function Lobby() {
  const navigate = useNavigate();
  const {
    playerName,
    setPlayerName,
    setPhase,
    setGameId,
    setPlayerColor,
    setOpponentName,
    setIsBot,
  } = useConnectionStore();
  const {
    players,
    activeGames,
    inviteState,
    pendingInviters,
    sentInviteTo,
    setSentInviteTo,
    setInviteState,
    searching,
    setSearching,
    playerStatuses,
    chatMessages,
    hubOpen,
    _setHubOpen,
  } = useLobbyStore();
  const { lastGame, clearLastGame } = useLastGameStore();

  useLobbyEvents();

  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const [chatTicker, setChatTicker] = useState(null);
  const [showBotPicker, setShowBotPicker] = useState(false);

  // Show brief chat ticker when new message arrives — must be before early return
  const lastMsg = chatMessages[chatMessages.length - 1];
  useEffect(() => {
    if (!lastMsg) return;
    setChatTicker(lastMsg);
    const t = setTimeout(() => setChatTicker(null), 3000);
    return () => clearTimeout(t);
  }, [lastMsg]);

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
    setSearching(true);
  }

  function cancelQuickMatch() {
    setSearching(false);
  }

  function logout() {
    clearLastGame();
    socket.disconnect();
    // Clear all stores
    setPlayerName(null);
    setPhase('login');
    setGameId(null);
    setPlayerColor(null);
    setOpponentName(null);
    setIsBot(false);
    useLobbyStore.setState({
      players: [],
      activeGames: [],
      inviteState: 'none',
      pendingInviters: [],
      sentInviteTo: null,
      searching: false,
      playerStatuses: {},
      chatMessages: [],
      hubOpen: false,
    });
    navigate('/login', { replace: true });
  }

  function initials(name) {
    return name.slice(0, 2).toUpperCase();
  }

  const pendingCount = pendingInviters.length + (sentInviteTo ? 1 : 0);

  return (
    <div className="cw-page lb-page">
      <div className="cw-page__aurora" />

      {/* Chat ticker */}
      {chatTicker && (
        <div className="lb-chat-ticker">
          <span className="lb-chat-ticker__from">{chatTicker.from}</span>
          <span className="lb-chat-ticker__emoji">{chatTicker.emoji}</span>
        </div>
      )}

      <header className="lb-header">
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
          <span className="cw-pill" style={{ marginLeft: 8, fontSize: 11 }}>
            Lobby
          </span>
        </span>
        <div className="lb-user">
          Playing as <strong style={{ color: 'var(--violet)' }}>{playerName}</strong>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm lb-hub-btn"
            onClick={() => _setHubOpen(true)}
            aria-label={`Matchmaking${pendingCount > 0 ? ` (${pendingCount} pending)` : ''}`}
          >
            Matchmaking
            {pendingCount > 0 && <span className="lb-hub-badge">{pendingCount}</span>}
          </button>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm"
            onClick={() => navigate('/tournament')}
          >
            AI Tournament
          </button>
          <Link className="cw-btn cw-btn--ghost cw-btn--sm" to="/leaderboard">
            Leaderboard
          </Link>
          <ThemeToggle />
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={logout}>
            Sign out
          </button>
          <TutorialButton page="lobby" />
        </div>
      </header>

      <main className="lb-main">
        <section className="lb-hero">
          {/* Quick-match card */}
          <div className="lb-quick">
            <span className="cw-eyebrow">Quick match</span>
            <h2 className="lb-quick__h">Find an opponent.</h2>
            <p className="lb-quick__sub">
              We'll pair you with another player looking for a quick match. Standard rules: 20
              turns, random victory conditions, full fog.
            </p>
            <div className="lb-quick__row">
              {searching ? (
                <>
                  <button className="cw-btn cw-btn--primary cw-btn--lg" disabled>
                    Searching…
                  </button>
                  <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={cancelQuickMatch}>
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
              <button
                className="cw-btn cw-btn--ghost cw-btn--sm"
                disabled={inviteState !== 'none' || searching}
                onClick={() => setShowBotPicker(true)}
              >
                vs. computer
              </button>
              <span className="lb-quick__count">
                {others.length} {others.length === 1 ? 'other' : 'others'} online
              </span>
            </div>
          </div>

          {/* Outgoing invite banner */}
          {inviteState === 'sent' && (
            <div
              className="lb-quick"
              style={{
                background: 'rgba(212,177,103,0.08)',
                borderColor: 'rgba(212,177,103,0.25)',
              }}
            >
              <span className="cw-eyebrow" style={{ color: 'var(--brass)' }}>
                Waiting on {sentInviteTo}
              </span>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-2)' }}>
                You've challenged <strong style={{ color: 'var(--fg)' }}>{sentInviteTo}</strong>.
                Waiting for them to respond.
              </p>
              <button
                className="cw-btn cw-btn--ghost cw-btn--sm"
                onClick={rescind}
                style={{ alignSelf: 'flex-start' }}
              >
                Cancel invite
              </button>
            </div>
          )}

          {/* Incoming invite banner (non-auto-pop) */}
          {inviteState === 'received' && pendingInviters.length > 0 && (
            <div
              className="lb-quick"
              style={{
                background: 'rgba(167,139,250,0.08)',
                borderColor: 'rgba(167,139,250,0.25)',
              }}
            >
              <span className="cw-eyebrow" style={{ color: 'var(--violet)' }}>
                {pendingInviters.length === 1
                  ? `${pendingInviters[0]} challenged you`
                  : `${pendingInviters.length} players challenged you`}
              </span>
              <button
                className="cw-btn cw-btn--primary cw-btn--sm"
                onClick={() => _setHubOpen(true)}
                style={{ alignSelf: 'flex-start' }}
              >
                Open Matchmaking
              </button>
            </div>
          )}

          {/* Last game panel */}
          {lastGame && (
            <section className="lb-last-game">
              <div className="lb-last-game__header">
                <span className="cw-label">Last game</span>
                <span className="lb-last-game__summary">
                  vs {lastGame.opponentName} —{' '}
                  {lastGame.result?.myOutcome ?? lastGame.gameEndReason ?? 'Game ended'} —{' '}
                  {lastGame.moveNumber ?? '?'} moves
                </span>
                <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={clearLastGame}>
                  Clear
                </button>
              </div>
              <details className="lb-last-game__replay">
                <summary>View replay</summary>
                <ReplayViewer
                  moves={lastGame.moves ?? []}
                  initialFEN={lastGame.initialFEN}
                  pieceCapabilities={lastGame.pieceCapabilities}
                  playerColor={lastGame.playerColor}
                  showFogToggle={true}
                />
              </details>
            </section>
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
              <p className="lb-empty">
                Nobody else is here yet. Share the link to get a game going.
              </p>
            ) : search && filtered.length === 0 ? (
              <p className="lb-empty">No players matching "{search}"</p>
            ) : (
              <div className="lb-players" role="list">
                {filtered.map((id) => {
                  const status = playerStatuses[id];
                  const isBusy = status === 'in-game' || status === 'in-setup';
                  return (
                    <div
                      key={id}
                      role="listitem"
                      className={`lb-player${sentInviteTo === id ? ' lb-player--invited' : ''}${isBusy ? ' lb-player--busy' : ''}`}
                    >
                      <div className="cw-avatar cw-avatar--sm">{initials(id)}</div>
                      <div>
                        <div className="lb-player__name">{id}</div>
                        {status && (
                          <div className="lb-player__meta" style={{ color: STATUS_COLOR[status] }}>
                            {STATUS_LABEL[status] ?? status}
                          </div>
                        )}
                      </div>
                      <span
                        className="cw-pill cw-pill--success"
                        style={{ fontSize: 10, padding: '3px 8px' }}
                      >
                        <span className="cw-pill__dot" /> online
                      </span>
                      {sentInviteTo === id ? (
                        <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={rescind}>
                          Cancel invite
                        </button>
                      ) : (
                        <button
                          className="cw-btn cw-btn--brass cw-btn--sm"
                          disabled={inviteState !== 'none' || isBusy}
                          onClick={() => sendInvite(id)}
                        >
                          Invite
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Live games sidebar */}
        <aside className="lb-side">
          <div className="lb-section-h" style={{ margin: 0 }}>
            <h3>Games in progress</h3>
            {activeGames.length > 0 && (
              <span
                className="cw-pill cw-pill--brass"
                style={{ fontSize: 11, padding: '4px 10px' }}
              >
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
              onClick={() => {
                setGameFilter('spectatable');
                navigate('/spectator');
              }}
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
                return (
                  <div
                    key={g.id}
                    className="lb-game"
                    onClick={() => navigate(`/spectator?gameId=${g.id}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="lb-game__row">
                      <span className="lb-game__pair">
                        ♔ {g.users?.white} <span style={{ color: 'var(--fg-3)' }}>vs</span> ♚{' '}
                        {g.users?.black}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 4 }}>
                      Turn {moveCount} / {maxTurns}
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

      {showBotPicker && <BotPickerModal onClose={() => setShowBotPicker(false)} />}

      {hubOpen && (
        <MatchmakingHub
          onClose={() => _setHubOpen(false)}
          players={others}
          sentInviteTo={sentInviteTo}
          onInvite={sendInvite}
          onRescind={rescind}
        />
      )}
      <TutorialBanner page="lobby" />
      <TutorialTooltip page="lobby" />
    </div>
  );
}
