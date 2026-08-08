import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Lobby from './pages/Lobby';
import Setup from './pages/Setup';
import Play from './pages/Play';
import Spectator from './pages/Spectator';
import ReplayPage from './pages/ReplayPage';
import Leaderboard from './pages/Leaderboard';
import Tournament from './pages/Tournament';
import NotFound from './pages/NotFound';
import RequireAuth from './components/RequireAuth';
import ErrorBoundary from './components/ErrorBoundary';
import { useConnectionStore } from './store/connectionStore';
import socket from './socket';

// L-08: restore playerName from sessionStorage before first render so pages like
// Lobby don't see null during the same frame. Zustand stores are usable outside
// React components, so this runs synchronously at module load time.
// sessionStorage is tab-scoped — two players on the same browser won't clobber
// each other when one hits the back button (B-10).
(function restoreSession() {
  const stored = sessionStorage.getItem('playerName');
  if (!stored) return;

  const { setPlayerName, setPhase } = useConnectionStore.getState();
  setPlayerName(stored);

  const path = window.location.pathname;
  if (path === '/lobby') setPhase('lobby');
  else if (path === '/setup') setPhase('setup');
  else if (path === '/play') setPhase('play');

  // Connect socket so the reconnect handler in socket.js can re-authenticate.
  if (!socket.connected) socket.connect();
})();

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/lobby"
            element={
              <RequireAuth>
                <Lobby />
              </RequireAuth>
            }
          />
          <Route
            path="/setup"
            element={
              <RequireAuth>
                <Setup />
              </RequireAuth>
            }
          />
          <Route
            path="/play"
            element={
              <RequireAuth>
                <Play />
              </RequireAuth>
            }
          />
          <Route path="/spectator" element={<Spectator />} />
          <Route path="/replay/:gameId" element={<ReplayPage />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/tournament" element={<Tournament />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
