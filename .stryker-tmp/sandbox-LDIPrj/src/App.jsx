// @ts-nocheck
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Lobby from './pages/Lobby';
import Setup from './pages/Setup';
import Play from './pages/Play';
import Spectator from './pages/Spectator';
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
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/lobby" element={<Lobby />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/play" element={<Play />} />
        <Route path="/spectator" element={<Spectator />} />
        <Route path="/" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
