import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

// Login.jsx sets playerName + emits 'login' before this hook fires.
// This hook only handles the server's response.
export function useLoginFlow() {
  const navigate = useNavigate();
  const { setPhase, setLoginError, setPlayerName } = useConnectionStore();
  const { setPlayers } = useLobbyStore();

  useEffect(() => {
    function onLogin(msg) {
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
