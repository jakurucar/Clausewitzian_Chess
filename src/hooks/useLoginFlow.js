import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

// Login.jsx sets playerName + emits 'login' before this hook fires.
// This hook only handles the server's response.
// L-17: This is the sole 'login' socket listener in the app. Do not add a
// second listener in useLobbyEvents or any layout component — Login unmounts
// before Lobby mounts so there is no coverage gap.
export function useLoginFlow() {
  const navigate = useNavigate();
  const { setPhase, setLoginError, setPlayerName } = useConnectionStore();
  const { setPlayers } = useLobbyStore();

  useEffect(() => {
    function onLogin(msg) {
      if (msg.reconnectToken) sessionStorage.setItem('reconnectToken', msg.reconnectToken);
      setPhase('lobby');
      setPlayers(msg.users || []);
      navigate('/lobby');
    }

    function onLoginFailure() {
      // Server rejected — undo the optimistic playerName set in Login.jsx
      setPlayerName(null);
      setLoginError('Username already taken');
    }

    socket.on('login', onLogin);
    socket.on('loginfailure', onLoginFailure);
    return () => {
      socket.off('login', onLogin);
      socket.off('loginfailure', onLoginFailure);
    };
  }, [setPhase, setLoginError, setPlayerName, setPlayers, navigate]);
}
