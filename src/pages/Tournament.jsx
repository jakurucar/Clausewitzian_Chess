import { useEffect, useState } from 'react';
import ReplayViewer from '../components/ReplayViewer';
import TutorialButton from '../components/TutorialButton';
import TutorialBanner from '../components/TutorialBanner';
import TutorialTooltip from '../components/TutorialTooltip';

function normalizeMove(m) {
  if (typeof m === 'string') return m;
  if (m && typeof m.san === 'string') return m.san;
  return String(m);
}

function WinnerBadge({ winner }) {
  if (!winner || winner === 'draw') {
    return <span className="tn-badge tn-badge--draw">Draw</span>;
  }
  if (winner === 'white') {
    return <span className="tn-badge tn-badge--white">White</span>;
  }
  return <span className="tn-badge tn-badge--black">Black</span>;
}

function formatDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString();
}

function winPct(wins, losses, draws) {
  const total = wins + losses + draws;
  if (total === 0) return '—';
  return ((wins / total) * 100).toFixed(1) + '%';
}

export default function Tournament() {
  const [status, setStatus] = useState('loading'); // 'loading' | 'ok' | 'error'
  const [tournaments, setTournaments] = useState([]);
  const [selected, setSelected] = useState(null); // { tournamentId, results, standings }
  const [detailStatus, setDetailStatus] = useState('idle'); // 'idle' | 'loading' | 'error'
  const [openGameId, setOpenGameId] = useState(null);
  const [openGameData, setOpenGameData] = useState({}); // gameId -> game data (for ReplayViewer)

  // Fetch tournament list on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/tournament')
      .then((res) => {
        if (!res.ok) return Promise.reject(res.status);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setTournaments(Array.isArray(data) ? data : []);
        setStatus('ok');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-load most recent tournament detail when list arrives
  useEffect(() => {
    if (status !== 'ok' || tournaments.length === 0) return;
    loadTournamentDetail(tournaments[0].tournamentId);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  function loadTournamentDetail(id) {
    setDetailStatus('loading');
    setOpenGameId(null);
    fetch(`/api/tournament/${id}`)
      .then((res) => {
        if (!res.ok) return Promise.reject(res.status);
        return res.json();
      })
      .then((data) => {
        setSelected(data);
        setDetailStatus('ok');
      })
      .catch(() => setDetailStatus('error'));
  }

  function toggleGame(gameId) {
    if (openGameId === gameId) {
      setOpenGameId(null);
      return;
    }
    setOpenGameId(gameId);

    // Fetch game detail if not already loaded
    if (openGameData[gameId]) return;
    fetch(`/api/game/${gameId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setOpenGameData((prev) => ({ ...prev, [gameId]: data })))
      .catch(() => {
        /* silently fail — ReplayViewer won't render */
      });
  }

  const standings = selected?.standings ?? null;

  const standingRows = standings
    ? Object.entries(standings)
        .map(([bot, s]) => ({
          bot,
          wins: s.wins ?? 0,
          losses: s.losses ?? 0,
          draws: s.draws ?? 0,
        }))
        .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
    : [];

  return (
    <div className="cw-page tn-page-chrome">
      <div className="cw-page__aurora" />
      <div className="cw-page__grid" />

      <div className="tn-page">
        <header
          className="tn-header"
          style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}
        >
          <div>
            <span className="cw-eyebrow">Clausewitzian Chess</span>
            <h1 className="tn-header__title">AI Tournament</h1>
            {selected && (
              <p className="tn-header__sub">
                {formatDate(
                  tournaments.find((t) => t.tournamentId === selected.tournamentId)?.startedAt
                )}
              </p>
            )}
          </div>
          <TutorialButton page="tournament" />
        </header>

        {status === 'loading' && (
          <div className="tn-state">
            <span className="tn-state__spinner" aria-label="Loading" />
            <span>Loading tournaments…</span>
          </div>
        )}

        {status === 'error' && (
          <div className="tn-state tn-state--error">
            Failed to load tournament data. Check your connection and refresh.
          </div>
        )}

        {status === 'ok' && tournaments.length === 0 && (
          <div className="tn-empty">
            No tournaments have been run yet. Use the admin API to run one.
          </div>
        )}

        {status === 'ok' && tournaments.length > 0 && (
          <>
            {/* Tournament selector (if more than one) */}
            {tournaments.length > 1 && (
              <div className="tn-selector">
                <span className="cw-label">Tournament</span>
                <div className="tn-selector__list">
                  {tournaments.map((t, i) => (
                    <button
                      key={t.tournamentId}
                      className={`cw-btn cw-btn--sm${selected?.tournamentId === t.tournamentId ? ' cw-btn--primary' : ' cw-btn--ghost'}`}
                      onClick={() => loadTournamentDetail(t.tournamentId)}
                    >
                      {i === 0 ? 'Latest' : formatDate(t.startedAt)}
                      <span className="cw-pill" style={{ fontSize: 10, padding: '2px 7px' }}>
                        {t.gameCount} games
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {detailStatus === 'loading' && (
              <div className="tn-state">
                <span className="tn-state__spinner" aria-label="Loading" />
                <span>Loading results…</span>
              </div>
            )}

            {detailStatus === 'error' && (
              <div className="tn-state tn-state--error">Failed to load tournament results.</div>
            )}

            {detailStatus === 'ok' && selected && (
              <>
                {/* Standings */}
                <section className="tn-section">
                  <h2 className="tn-section__h">Standings</h2>
                  <table className="tn-standings">
                    <thead>
                      <tr>
                        <th>Bot</th>
                        <th>W</th>
                        <th>L</th>
                        <th>D</th>
                        <th>Win%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standingRows.map(({ bot, wins, losses, draws }) => (
                        <tr key={bot}>
                          <td className="tn-bot-name">{bot}</td>
                          <td className="tn-num tn-num--win">{wins}</td>
                          <td className="tn-num tn-num--loss">{losses}</td>
                          <td className="tn-num">{draws}</td>
                          <td className="tn-num">{winPct(wins, losses, draws)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                {/* Game list */}
                <section className="tn-section">
                  <h2 className="tn-section__h">Games</h2>
                  <div className="tn-game-list">
                    {(selected.results ?? []).map((result, i) => {
                      const isOpen = openGameId === result.gameId;
                      const gameData = openGameData[result.gameId];
                      const durationSec =
                        result.duration != null ? (result.duration / 1000).toFixed(1) + 's' : '—';
                      return (
                        <div key={result.gameId ?? i} className="tn-game-block">
                          <div
                            className={`tn-game-row${isOpen ? ' tn-game-row--open' : ''}`}
                            onClick={() => toggleGame(result.gameId)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) =>
                              (e.key === 'Enter' || e.key === ' ') && toggleGame(result.gameId)
                            }
                          >
                            <span className="tn-game-row__bots">
                              <span className="tn-game-row__side tn-game-row__side--white">
                                ♔ {result.white}
                              </span>
                              <span className="tn-game-row__vs">vs</span>
                              <span className="tn-game-row__side tn-game-row__side--black">
                                ♚ {result.black}
                              </span>
                            </span>
                            <span className="tn-game-row__meta">
                              <WinnerBadge winner={result.winner} />
                              <span className="tn-game-row__duration">{durationSec}</span>
                              {result.endReason && (
                                <span className="tn-game-row__reason">{result.endReason}</span>
                              )}
                              <span className="tn-game-row__chevron">{isOpen ? '▲' : '▼'}</span>
                            </span>
                          </div>

                          {isOpen && (
                            <div className="tn-replay-wrap">
                              {!gameData ? (
                                <div className="tn-state" style={{ padding: '20px 0' }}>
                                  <span className="tn-state__spinner" aria-label="Loading" />
                                  <span>Loading replay…</span>
                                </div>
                              ) : (
                                <ReplayViewer
                                  moves={(gameData.moves ?? []).map(normalizeMove)}
                                  initialFEN={gameData.initialFEN ?? undefined}
                                  pieceCapabilities={gameData.settings?.pieceCapabilities ?? null}
                                  playerColor={null}
                                  showFogToggle={true}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
      <TutorialBanner page="tournament" />
      <TutorialTooltip page="tournament" />
    </div>
  );
}
