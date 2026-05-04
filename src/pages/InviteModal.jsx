import socket from '../socket';
import { useLobbyStore } from '../store/lobbyStore';
import styles from './InviteModal.module.css';

export default function InviteModal() {
  const { pendingInvite, setInviteState, setPendingInvite } = useLobbyStore();

  if (!pendingInvite) return null;

  function accept() {
    socket.emit('inviteaccepted', pendingInvite.from);
    setInviteState('none');
    setPendingInvite(null);
    // joingame event from server will navigate to /setup
  }

  function decline() {
    socket.emit('invitedenied', pendingInvite.from);
    setInviteState('none');
    setPendingInvite(null);
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <p className={styles.title}>
          <strong>{pendingInvite.from}</strong> challenged you
        </p>
        <p className={styles.sub}>Do you accept?</p>
        <div className={styles.actions}>
          <button className={styles.decline} onClick={decline}>Decline</button>
          <button className={styles.accept} onClick={accept}>Accept</button>
        </div>
      </div>
    </div>
  );
}
