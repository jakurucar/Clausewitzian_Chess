import { Navigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';
import { useLobbyEvents } from '../hooks/useLobbyEvents';
import InviteModal from './InviteModal';
import styles from './Lobby.module.css';

export default function Lobby() {
  const { playerName } = useConnectionStore();
  const { players, activeGames, inviteState, sentInviteTo, setSentInviteTo, setInviteState } = useLobbyStore();

  useLobbyEvents();

  // L-18: playerName is null on F5 before SessionRestore rehydrates the store.
  // Redirect to login rather than rendering "Signed in as null".
  if (!playerName) return <Navigate to="/login" replace />;

  const others = players.filter((p) => p !== playerName);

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

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={styles.headerUser}>
          Signed in as <strong>{playerName}</strong>
        </span>
      </header>

      {inviteState === 'sent' && (
        <div className={styles.banner}>
          Awaiting response from <strong>{sentInviteTo}</strong>…
          <button className={styles.rescind} onClick={rescind}>Rescind</button>
        </div>
      )}

      <div className={styles.columns}>
        <section className={styles.column}>
          <h2 className={styles.colHeading}>
            Players
            {others.length > 0 && (
              <span className={styles.badge}>{others.length}</span>
            )}
          </h2>

          {others.length === 0 ? (
            <p className={styles.empty}>No other players online.</p>
          ) : (
            <ul className={styles.list}>
              {others.map((id) => (
                <li key={id} className={styles.playerRow}>
                  <span className={styles.playerName}>{id}</span>
                  {sentInviteTo === id ? (
                    <span className={styles.tag}>invited</span>
                  ) : (
                    <button
                      className={styles.inviteBtn}
                      disabled={inviteState !== 'none'}
                      onClick={() => sendInvite(id)}
                    >
                      Invite
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.column}>
          <h2 className={styles.colHeading}>
            Active Games
            {activeGames.length > 0 && (
              <span className={styles.badge}>{activeGames.length}</span>
            )}
          </h2>

          {activeGames.length === 0 ? (
            <p className={styles.empty}>No games in progress.</p>
          ) : (
            <ul className={styles.list}>
              {activeGames.map((g) => (
                <li key={g.id} className={styles.gameRow}>
                  <span>{g.users?.white} vs {g.users?.black}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {inviteState === 'received' && <InviteModal />}
    </div>
  );
}
