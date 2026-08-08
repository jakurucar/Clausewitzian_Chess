import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';

function Stat({ label, value }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <span
        style={{
          fontSize: 9,
          color: 'var(--fg-3)',
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          fontFamily: 'var(--font-body)',
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 18,
          color: 'var(--fg)',
          fontFamily: 'var(--font-mono)',
          fontWeight: 600,
        }}
      >
        {value}
      </span>
    </div>
  );
}

function BoardPanel({ fen, label, sublabel, accentColor, boardWidth = '100%' }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        padding: 10,
        borderRadius: 10,
        background: 'rgba(8,4,16,0.4)',
        border: `1px solid ${accentColor === 'var(--violet)' ? 'rgba(167,139,250,0.3)' : 'var(--line)'}`,
      }}
    >
      {/* Label row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
        <span
          style={{ width: 6, height: 6, borderRadius: 3, background: accentColor, flexShrink: 0 }}
        />
        <span
          style={{
            fontSize: 10,
            color: 'var(--fg-2)',
            fontFamily: 'var(--font-mono)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontWeight: 600,
          }}
        >
          {label}
        </span>
      </div>

      {/* Board */}
      {fen ? (
        <div style={{ width: boardWidth, maxWidth: '100%' }}>
          <Chessboard
            options={{
              position: fen,
              allowDragging: false,
              boardStyle: { width: '100%', height: 'auto' },
            }}
          />
        </div>
      ) : (
        <div
          style={{
            width: boardWidth,
            aspectRatio: '1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(167,139,250,0.05)',
            border: '1px dashed var(--line)',
            borderRadius: 4,
            fontSize: 11,
            color: 'var(--fg-3)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          waiting…
        </div>
      )}

      {/* Sublabel */}
      <span
        style={{
          fontSize: 9,
          color: 'var(--fg-3)',
          fontFamily: 'var(--font-mono)',
          alignSelf: 'flex-start',
        }}
      >
        {sublabel}
      </span>
    </div>
  );
}

const SPECTATOR_EMOJI = ['😮', '👏', '🔥', '😬', '♟', '🤯'];

function FeaturedCard({ game, spectatorState, gameEnded, reactionFeed = [], onReact }) {
  // gameEnded check must come before the !game early-return: when a game ends, it is
  // removed from activeGames (game becomes null) at the same time gameEnded is set.
  // Without this ordering, the empty-state branch fires and "This match has ended." is
  // never rendered.
  if (gameEnded) {
    return (
      <div
        style={{
          background: 'var(--panel)',
          backdropFilter: 'blur(20px)',
          borderRadius: 18,
          padding: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 400,
          fontSize: 14,
          color: 'var(--fg-3)',
          fontFamily: 'var(--font-body)',
          border: '1px dashed var(--line)',
        }}
      >
        This match has ended.
      </div>
    );
  }

  if (!game) {
    return (
      <div
        style={{
          background: 'var(--panel)',
          backdropFilter: 'blur(20px)',
          border: '1px solid var(--line)',
          borderRadius: 18,
          padding: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 400,
          fontSize: 14,
          color: 'var(--fg-3)',
          fontFamily: 'var(--font-body)',
        }}
      >
        Select a match from the right rail to spectate.
      </div>
    );
  }

  const maxTurns = game.maxTurns ?? 20;
  const moveCount = spectatorState?.moveCount ?? game.moveCount ?? 0;

  return (
    <div
      className="sp-featured"
      style={{
        background: 'var(--panel)',
        backdropFilter: 'blur(20px)',
        border: '1px solid var(--line)',
        borderRadius: 18,
        padding: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: 'var(--shadow-3)',
      }}
    >
      {/* Header: white — turn — black */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 16,
        }}
      >
        {/* White player */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(254,243,199,0.18)',
              color: 'var(--cream)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontFamily: 'var(--font-body)',
              border: '2px solid var(--cream)',
            }}
          >
            {(game.users?.white ?? '?')[0].toUpperCase()}
          </div>
          <div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--fg)',
                fontWeight: 500,
                fontFamily: 'var(--font-body)',
              }}
            >
              {game.users?.white ?? 'White'}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--fg-3)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                fontFamily: 'var(--font-body)',
              }}
            >
              White
            </div>
          </div>
        </div>

        {/* Turn counter */}
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: 9,
              color: 'var(--fg-3)',
              textTransform: 'uppercase',
              letterSpacing: '0.16em',
              fontFamily: 'var(--font-body)',
            }}
          >
            Turn
          </div>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontStyle: 'italic',
              fontSize: 32,
              color: 'var(--fg)',
              lineHeight: 1,
            }}
          >
            {moveCount}
            <span style={{ color: 'var(--fg-3)' }}> / {maxTurns}</span>
          </div>
          {/* Progress bar */}
          <div
            style={{
              height: 3,
              background: 'var(--line)',
              borderRadius: 2,
              overflow: 'hidden',
              marginTop: 6,
              width: 80,
            }}
          >
            <div
              style={{
                width: `${Math.min((moveCount / maxTurns) * 100, 100)}%`,
                height: '100%',
                background: 'linear-gradient(90deg, var(--violet), var(--violet-deep))',
              }}
            />
          </div>
        </div>

        {/* Black player */}
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 12, flexDirection: 'row-reverse' }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(220,38,38,0.18)',
              color: 'var(--claret)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontFamily: 'var(--font-body)',
              border: '2px solid var(--claret)',
            }}
          >
            {(game.users?.black ?? '?')[0].toUpperCase()}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                fontSize: 12,
                color: 'var(--fg)',
                fontWeight: 500,
                fontFamily: 'var(--font-body)',
              }}
            >
              {game.users?.black ?? 'Black'}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--fg-3)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                fontFamily: 'var(--font-body)',
              }}
            >
              Black
            </div>
          </div>
        </div>
      </div>

      {/* Boards */}
      {
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Truth board — capped so the card fits the viewport */}
          <BoardPanel
            fen={spectatorState?.truth ?? null}
            label="Ground truth"
            sublabel="all pieces visible"
            accentColor="var(--violet)"
            boardWidth="min(320px, 100%)"
          />
          {/* Player fog views — side by side, smaller */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <BoardPanel
              fen={spectatorState?.whiteView ?? null}
              label="White's view"
              sublabel="fogged"
              accentColor="var(--cream)"
              boardWidth="min(160px, 100%)"
            />
            <BoardPanel
              fen={spectatorState?.blackView ?? null}
              label="Black's view"
              sublabel="fogged"
              accentColor="var(--claret)"
              boardWidth="min(160px, 100%)"
            />
          </div>
        </div>
      }

      {/* Reaction feed — absolute overlay, top-right of card */}
      {reactionFeed.length > 0 && (
        <div className="sp-react-feed">
          {reactionFeed.map((r) => (
            <div key={r.id} className="sp-react-item">
              {r.from} {r.emoji}
            </div>
          ))}
        </div>
      )}

      {/* Reaction palette — only for logged-in spectators */}
      {onReact && (
        <div className="sp-react-palette">
          {SPECTATOR_EMOJI.map((emoji) => (
            <button key={emoji} className="sp-react-btn" onClick={() => onReact(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MatchRow({ game, isFeatured, onClick }) {
  const moveCount = game.moveCount ?? 0;
  const maxTurns = game.maxTurns ?? 20;
  return (
    <button
      onClick={onClick}
      style={{
        appearance: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
        display: 'grid',
        gridTemplateColumns: '1fr auto',
        gap: 12,
        alignItems: 'center',
        padding: 12,
        borderRadius: 10,
        background: isFeatured ? 'var(--violet-soft)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${isFeatured ? 'rgba(167,139,250,0.4)' : 'var(--line)'}`,
        color: 'inherit',
        transition: 'background var(--t-fast)',
      }}
    >
      <div>
        <div
          style={{
            fontSize: 12,
            color: 'var(--fg)',
            fontWeight: 500,
            fontFamily: 'var(--font-body)',
          }}
        >
          {game.users?.white ?? '?'} <span style={{ color: 'var(--fg-3)' }}>vs</span>{' '}
          {game.users?.black ?? '?'}
        </div>
        <div
          style={{
            fontSize: 10,
            color: 'var(--fg-3)',
            fontFamily: 'var(--font-mono)',
            marginTop: 2,
          }}
        >
          turn {moveCount}/{maxTurns}
        </div>
      </div>
      {isFeatured && (
        <span
          style={{
            fontSize: 9,
            color: 'var(--violet)',
            fontFamily: 'var(--font-mono)',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
          }}
        >
          Live
        </span>
      )}
    </button>
  );
}

export default function Spectator() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeGames, setActiveGames] = useState([]);
  const [featuredGameId, setFeaturedGameId] = useState(searchParams.get('gameId') ?? null);
  const [spectatorState, setSpectatorState] = useState(null);
  const [gameEnded, setGameEnded] = useState(false);
  const [reactionFeed, setReactionFeed] = useState([]);
  const featuredGameIdRef = useRef(featuredGameId);
  const reactTimeoutsRef = useRef([]);
  const { playerName } = useConnectionStore();

  const featuredGame = activeGames.find((g) => g.id === featuredGameId) ?? null;

  // Keep ref in sync so socket handlers don't close over stale state.
  useEffect(() => {
    featuredGameIdRef.current = featuredGameId;
    if (import.meta.env.VITE_TEST_MODE) window.__featuredGameId = featuredGameId;
  }, [featuredGameId]);

  // Deep-link: keep URL in sync with featured game.
  useEffect(() => {
    if (featuredGameId) {
      setSearchParams({ gameId: featuredGameId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [featuredGameId, setSearchParams]);

  // Subscribe to spectator events.
  useEffect(() => {
    if (!socket.connected) socket.connect();

    function onActiveGamesList(games) {
      setActiveGames(games);
      // Auto-feature the first game if none selected.
      if (!featuredGameIdRef.current && games.length > 0) {
        setFeaturedGameId(games[0].id);
        // spectatorJoin for the auto-featured game is handled by the
        // featuredGameId effect below — setFeaturedGameId triggers it.
      }
    }

    function onSpectatorState(state) {
      if (state.gameId === featuredGameIdRef.current) {
        setSpectatorState(state);
        if (import.meta.env.VITE_TEST_MODE) window.__spectatorState = state;
      }
    }

    function onGameUpdate(patch) {
      setActiveGames((prev) => prev.map((g) => (g.id === patch.gameId ? { ...g, ...patch } : g)));
    }

    function onGameAdd(msg) {
      const g = msg.gameState ?? msg;
      setActiveGames((prev) => {
        if (prev.some((x) => x.id === g.id)) return prev;
        return [
          ...prev,
          {
            id: g.id,
            users: g.users,
            moveCount: g.moveCount ?? 0,
            maxTurns: g.settings?.matchSettings?.maxTurns ?? 20,
            startedAt: g.startedAt,
          },
        ];
      });
    }

    function onGameOver(msg) {
      setActiveGames((prev) => prev.filter((g) => g.id !== msg.gameId));
      if (featuredGameIdRef.current === msg.gameId) {
        setSpectatorState(null);
        setGameEnded(true);
      }
    }

    function onSpectatorReact(msg) {
      if (msg.gameId !== featuredGameIdRef.current) return;
      const id = `${msg.from}-${msg.ts}`;
      setReactionFeed((prev) => [...prev.slice(-4), { id, from: msg.from, emoji: msg.emoji }]);
      const t = setTimeout(() => setReactionFeed((prev) => prev.filter((r) => r.id !== id)), 3000);
      reactTimeoutsRef.current.push(t);
    }

    socket.on('activeGamesList', onActiveGamesList);
    socket.on('spectatorState', onSpectatorState);
    socket.on('gameupdate', onGameUpdate);
    socket.on('gameadd', onGameAdd);
    socket.on('gameover', onGameOver);
    socket.on('spectatorreact', onSpectatorReact);

    // Initial join: subscribe to the featured game (if deep-linked) and
    // request the active games list. If gameId is null the server just
    // returns the list without joining a specific room.
    socket.emit('spectatorJoin', { gameId: featuredGameIdRef.current });

    return () => {
      socket.off('activeGamesList', onActiveGamesList);
      socket.off('spectatorState', onSpectatorState);
      socket.off('gameupdate', onGameUpdate);
      socket.off('gameadd', onGameAdd);
      socket.off('gameover', onGameOver);
      socket.off('spectatorreact', onSpectatorReact);
      reactTimeoutsRef.current.forEach(clearTimeout);
      reactTimeoutsRef.current = [];
      if (featuredGameIdRef.current) {
        socket.emit('spectatorLeave', { gameId: featuredGameIdRef.current });
      }
    };
  }, []);

  // Whenever featuredGameId changes (auto-feature, user click, or deep-link),
  // join the corresponding spectator room on the server so gameover / gameupdate
  // events are delivered to this socket.
  useEffect(() => {
    if (!featuredGameId) return;
    socket.emit('spectatorJoin', { gameId: featuredGameId });
    // No cleanup: spectatorLeave is handled either by selectGame (switching
    // games) or by the mount-effect cleanup (page unmount).
  }, [featuredGameId]);

  const refresh = useCallback(() => {
    socket.emit('spectatorJoin', { gameId: null });
  }, []);

  const handleReact = useCallback((emoji) => {
    if (!featuredGameIdRef.current) return;
    socket.emit('spectatorreact', { gameId: featuredGameIdRef.current, emoji });
  }, []);

  const selectGame = useCallback((gameId) => {
    if (gameId === featuredGameIdRef.current) return;

    // Leave old room, join new one.
    if (featuredGameIdRef.current)
      socket.emit('spectatorLeave', { gameId: featuredGameIdRef.current });
    setFeaturedGameId(gameId);
    setSpectatorState(null);
    setGameEnded(false);
    // spectatorJoin is handled by the featuredGameId effect above.
  }, []);

  const others = activeGames.filter((g) => g.id !== featuredGameId);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        color: 'var(--fg)',
        fontFamily: 'var(--font-body)',
        padding: '28px 28px 40px',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {/* Aurora background */}
      <div className="cw-page__aurora" />

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          position: 'relative',
        }}
      >
        <div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: 'var(--violet)',
              fontFamily: 'var(--font-body)',
            }}
          >
            Live spectator
          </span>
          <h1
            style={{
              margin: '4px 0 0',
              fontFamily: 'var(--font-display)',
              fontWeight: 500,
              fontSize: 36,
              letterSpacing: '-0.025em',
              lineHeight: 1.1,
            }}
          >
            The <em style={{ color: 'var(--violet)' }}>headline</em> match
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', position: 'relative' }}>
          <Stat label="Live games" value={activeGames.length} />
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            onClick={refresh}
            title="Refresh game list"
            aria-label="Refresh game list"
            style={{ marginLeft: 8 }}
          >
            ↻
          </button>
          <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={() => navigate('/lobby')}>
            ← Lobby
          </button>
          <TutorialButton page="spectator" />
        </div>
      </div>

      {/* Body: featured ⅔ + match list ⅓ */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.4fr 1fr',
          gap: 18,
          flex: 1,
          minHeight: 0,
          position: 'relative',
        }}
      >
        {/* Featured */}
        <FeaturedCard
          game={featuredGame}
          spectatorState={spectatorState}
          gameEnded={gameEnded}
          reactionFeed={reactionFeed}
          onReact={playerName ? handleReact : null}
        />

        {/* Right column: match list */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: 'var(--violet)',
              }}
            >
              Other games
            </span>
            <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--fg-3)' }}>
              tap to feature
            </span>
          </div>

          {featuredGame && <MatchRow game={featuredGame} isFeatured={true} onClick={() => {}} />}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              overflow: 'auto',
              minHeight: 0,
            }}
          >
            {others.length === 0 ? (
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--fg-3)',
                  fontFamily: 'var(--font-mono)',
                  padding: '16px 12px',
                }}
              >
                No other live games.
              </div>
            ) : (
              others.map((g) => (
                <MatchRow key={g.id} game={g} isFeatured={false} onClick={() => selectGame(g.id)} />
              ))
            )}
          </div>
        </div>
      </div>
      <TutorialBanner page="spectator" />
      <TutorialTooltip page="spectator" />
    </div>
  );
}
