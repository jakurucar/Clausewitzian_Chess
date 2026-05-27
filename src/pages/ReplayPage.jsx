import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import ReplayViewer from '../components/ReplayViewer';

function normalizeMove(m) {
  if (typeof m === 'string') return m;
  if (m && typeof m.san === 'string') return m.san;
  return String(m);
}

export default function ReplayPage() {
  const { gameId } = useParams();
  const [status, setStatus] = useState('loading'); // 'loading' | 'ok' | 'notfound' | 'error'
  const [game, setGame] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/game/' + gameId)
      .then((res) => {
        if (res.status === 404) return Promise.reject({ code: 'notfound' });
        if (!res.ok) return Promise.reject({ code: 'error', status: res.status });
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setGame(data);
        setStatus('ok');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus(err?.code === 'notfound' ? 'notfound' : 'error');
      });

    return () => { cancelled = true; };
  }, [gameId]);

  return (
    <div className="cw-page rp-page">
      <div className="cw-page__aurora" />
      <div className="cw-page__grid" />

      <div className="rp-wrap">
        {status === 'loading' && (
          <div className="rp-state">
            <span className="rp-state__spinner" aria-label="Loading" />
            <span className="rp-state__text">Loading replay…</span>
          </div>
        )}

        {status === 'notfound' && (
          <div className="rp-state rp-state--notfound">
            <div className="rp-state__code">404</div>
            <div className="rp-state__text">Game not found.</div>
            <div className="rp-state__sub">
              Game ID <code className="cw-mono">{gameId}</code> doesn't exist or hasn't been recorded.
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="rp-state rp-state--error">
            <div className="rp-state__text">Failed to load game.</div>
            <div className="rp-state__sub">Check your connection and try refreshing.</div>
          </div>
        )}

        {status === 'ok' && game && (
          <>
            <header className="rp-header">
              <span className="cw-eyebrow">Replay</span>
              <h1 className="rp-header__title">
                {game.players?.white ?? 'White'}{' '}
                <em>vs</em>{' '}
                {game.players?.black ?? 'Black'}
              </h1>
              <span className="rp-header__id cw-mono cw-fg-3">{gameId}</span>
            </header>

            <ReplayViewer
              moves={(game.moves ?? []).map(normalizeMove)}
              initialFEN={game.initialFEN ?? undefined}
              pieceCapabilities={game.settings?.pieceCapabilities ?? null}
              playerColor={null}
              showFogToggle={true}
            />
          </>
        )}
      </div>
    </div>
  );
}
