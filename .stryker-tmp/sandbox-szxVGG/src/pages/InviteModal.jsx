// @ts-nocheck
import socket from '../socket';
import { useLobbyStore } from '../store/lobbyStore';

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
    <div className="mo-backdrop">
      <div className="mo-card">
        <div className="cw-row" style={{ gap: 14, alignItems: 'flex-start' }}>
          <div className="mo-card__icon">✦</div>
          <div style={{ flex: 1 }}>
            <span className="cw-eyebrow" style={{ color: 'var(--brass)' }}>Invitation</span>
            <h2 className="mo-card__title">
              <em>{pendingInvite.from}</em><br />has invited you to play
            </h2>
          </div>
        </div>
        <p className="mo-card__body">
          Standard rules. Twenty turns, random victory conditions, full fog.
          You can propose rule changes during setup before the game begins.
        </p>
        <div className="mo-card__actions">
          <button className="cw-btn cw-btn--ghost" onClick={decline}>Decline</button>
          <button className="cw-btn cw-btn--primary" onClick={accept}>Accept</button>
        </div>
      </div>
    </div>
  );
}
