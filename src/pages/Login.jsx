import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLoginFlow } from '../hooks/useLoginFlow';
import styles from './Login.module.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [joining, setJoining] = useState(false);

  const { loginError, setLoginError, setPlayerName } = useConnectionStore();

  useLoginFlow();

  useEffect(() => {
    socket.connect();
    return () => {};  // keep socket alive — disconnect handled on explicit logout
  }, []);

  // L-13: if socket drops before the server responds, unblock the submit button
  useEffect(() => {
    function onDisconnect() {
      setJoining(false);
    }
    socket.on('disconnect', onDisconnect);
    return () => socket.off('disconnect', onDisconnect);
  }, []);

  // Reset joining state when server responds (success navigates away; failure fires setLoginError)
  useEffect(() => {
    if (loginError) setJoining(false);
  }, [loginError]);

  function handleSubmit(e) {
    e.preventDefault();
    const name = username.trim();
    if (!name || joining) return;
    setJoining(true);
    setLoginError(null);
    setPlayerName(name);       // optimistic; rolled back on loginfailure
    socket.emit('login', name);
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Clausewitzian Chess</h1>
        <p className={styles.sub}>Enter your callsign</p>

        {loginError && (
          <div className={styles.error}>
            {loginError}
            <button className={styles.dismiss} onClick={() => setLoginError(null)}>×</button>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <input
            className={styles.input}
            type="text"
            placeholder="callsign"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={30}
            disabled={joining}
            autoFocus
          />
          <button
            className={styles.btn}
            type="submit"
            disabled={!username.trim() || joining}
          >
            {joining ? 'Joining…' : 'Join'}
          </button>
        </form>
      </div>
    </div>
  );
}
