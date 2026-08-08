import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';

function formatDuration(ms) {
  if (ms == null) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}

function WinnerBadge({ winner }) {
  if (winner === 'white') return <span className="ldr-badge ldr-badge--w">W</span>;
  if (winner === 'black') return <span className="ldr-badge ldr-badge--b">B</span>;
  return <span className="ldr-badge ldr-badge--draw">Draw</span>;
}

function Skeleton() {
  return (
    <div className="ldr-page" aria-busy="true">
      <div className="ldr-section ldr-skeleton" style={{ height: 180 }} />
      <div className="ldr-section ldr-skeleton" style={{ height: 120 }} />
      <div className="ldr-section ldr-skeleton" style={{ height: 100 }} />
    </div>
  );
}

export default function Leaderboard() {
  const navigate = useNavigate();

  const [status, setStatus] = useState('loading'); // loading | ok | error
  const [data, setData] = useState(null);

  const [gameIdInput, setGameIdInput] = useState('');
  const [searchError, setSearchError] = useState(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/leaderboard')
      .then((res) => {
        if (!res.ok) return Promise.reject(new Error(`HTTP ${res.status}`));
        return res.json();
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setStatus('ok');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleGameSearch(e) {
    e.preventDefault();
    const id = gameIdInput.trim();
    if (!id) return;

    setSearching(true);
    setSearchError(null);

    try {
      const res = await fetch(`/api/leaderboard?gameId=${encodeURIComponent(id)}`);
      if (res.status === 404) {
        setSearchError('Game not found.');
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      navigate(`/replay/${encodeURIComponent(id)}`);
    } catch {
      setSearchError('Game not found.');
    } finally {
      setSearching(false);
    }
  }

  if (status === 'loading') return <Skeleton />;

  if (status === 'error') {
    return (
      <div className="cw-page ldr-page">
        <div className="cw-page__aurora" />
        <div className="ldr-wrap">
          <p style={{ color: 'var(--claret)', fontSize: 14 }}>
            Failed to load leaderboard. Check your connection and refresh.
          </p>
          <Link className="cw-btn cw-btn--ghost cw-btn--sm" to="/lobby">
            Back to lobby
          </Link>
        </div>
      </div>
    );
  }

  const {
    topPlayers = [],
    vcDistribution = [],
    humanVsAi = {},
    fastestWins = [],
    recentGames = [],
  } = data;

  const maxVc = vcDistribution.reduce((m, d) => Math.max(m, d.count), 0) || 1;

  return (
    <div className="cw-page ldr-page">
      <div className="cw-page__aurora" />

      <div className="ldr-wrap">
        <header className="ldr-header">
          <span className="cw-mark">
            <span className="cw-mark__glyph">♞</span>
            Clausewitzian Chess
          </span>
          <nav className="ldr-nav">
            <Link className="cw-btn cw-btn--ghost cw-btn--sm" to="/lobby">
              Back to lobby
            </Link>
            <TutorialButton page="leaderboard" />
          </nav>
        </header>

        <h1 className="ldr-title">Leaderboard</h1>

        {/* Game ID search */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Find a game</h2>
          <form className="ldr-search" onSubmit={handleGameSearch}>
            <input
              className="cw-input"
              type="text"
              placeholder="Paste a game ID…"
              value={gameIdInput}
              onChange={(e) => {
                setGameIdInput(e.target.value);
                setSearchError(null);
              }}
              aria-label="Game ID"
            />
            <button
              className="cw-btn cw-btn--primary cw-btn--sm"
              type="submit"
              disabled={searching || !gameIdInput.trim()}
            >
              {searching ? 'Searching…' : 'Go to replay'}
            </button>
          </form>
          {searchError && <p className="ldr-search__error">{searchError}</p>}
        </section>

        {/* Top Players */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Top players</h2>
          {topPlayers.length === 0 ? (
            <p className="ldr-empty">No games recorded yet.</p>
          ) : (
            <table className="ldr-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Wins</th>
                  <th>Losses</th>
                  <th>Win%</th>
                </tr>
              </thead>
              <tbody>
                {topPlayers.map((row, i) => {
                  const pct = row.total > 0 ? Math.round((row.wins / row.total) * 100) : 0;
                  return (
                    <tr key={row.player}>
                      <td className="ldr-table__rank">{i + 1}</td>
                      <td className="ldr-table__name">{row.player}</td>
                      <td>{row.wins}</td>
                      <td>{row.losses}</td>
                      <td className="ldr-table__pct">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {/* VC Distribution */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Victory condition distribution</h2>
          {vcDistribution.length === 0 ? (
            <p className="ldr-empty">No data yet.</p>
          ) : (
            <div className="ldr-bars">
              {vcDistribution.map((d) => (
                <div key={d.condition} className="ldr-bar-row">
                  <span className="ldr-bar-row__label">{d.condition}</span>
                  <div className="ldr-bar-track">
                    <div
                      className="ldr-bar-fill"
                      style={{ width: `${Math.round((d.count / maxVc) * 100)}%` }}
                    />
                  </div>
                  <span className="ldr-bar-row__count">{d.count}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Human vs AI */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Human vs. AI</h2>
          <div className="ldr-stat-block">
            <div className="ldr-stat">
              <span className="ldr-stat__value">{humanVsAi.humanWins ?? 0}</span>
              <span className="ldr-stat__label">Human wins</span>
            </div>
            <div className="ldr-stat ldr-stat--divider" aria-hidden="true" />
            <div className="ldr-stat">
              <span className="ldr-stat__value">{humanVsAi.aiWins ?? 0}</span>
              <span className="ldr-stat__label">AI wins</span>
            </div>
            <div className="ldr-stat ldr-stat--divider" aria-hidden="true" />
            <div className="ldr-stat">
              <span className="ldr-stat__value">{humanVsAi.draws ?? 0}</span>
              <span className="ldr-stat__label">Draws</span>
            </div>
          </div>
        </section>

        {/* Fastest Wins */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Fastest wins</h2>
          {fastestWins.length === 0 ? (
            <p className="ldr-empty">No data yet.</p>
          ) : (
            <ol className="ldr-fastest">
              {fastestWins.slice(0, 5).map((g) => (
                <li key={g.gameId} className="ldr-fastest__item">
                  <span className="ldr-fastest__winner">{g.winner}</span>
                  <span className="ldr-fastest__time">{formatDuration(g.duration)}</span>
                  <Link className="cw-btn cw-btn--ghost cw-btn--sm" to={`/replay/${g.gameId}`}>
                    Replay
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Recent Games */}
        <section className="ldr-section">
          <h2 className="ldr-section__h">Recent games</h2>
          {recentGames.length === 0 ? (
            <p className="ldr-empty">No games recorded yet.</p>
          ) : (
            <table className="ldr-table">
              <thead>
                <tr>
                  <th>White</th>
                  <th>Black</th>
                  <th>Result</th>
                  <th>Duration</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recentGames.map((g) => (
                  <tr key={g.gameId}>
                    <td>{g.white}</td>
                    <td>{g.black}</td>
                    <td>
                      <WinnerBadge winner={g.winner} />
                    </td>
                    <td className="ldr-table__dur">{formatDuration(g.duration)}</td>
                    <td>
                      <Link className="cw-btn cw-btn--ghost cw-btn--sm" to={`/replay/${g.gameId}`}>
                        Replay
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <TutorialBanner page="leaderboard" />
      <TutorialTooltip page="leaderboard" />
    </div>
  );
}
