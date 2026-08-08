import socket from '../socket';
import { useLobbyStore } from '../store/lobbyStore';

const EMOJI_PALETTE = ['👍', '👎', '🤝', '😮', '♟', '⏳'];

export default function MatchmakingHub({ onClose, players, sentInviteTo, onInvite, onRescind }) {
  const { pendingInviters, inviteState } = useLobbyStore();

  function accept(inviter) {
    socket.emit('inviteaccepted', inviter);
    onClose();
  }

  function decline(inviter) {
    socket.emit('invitedenied', inviter);
    // Optimistically clear — server echoes inviterescinded but client shouldn't wait
    const {
      pendingInviters: current,
      setPendingInviters,
      setInviteState,
    } = useLobbyStore.getState();
    const remaining = current.filter((id) => id !== inviter);
    setPendingInviters(remaining);
    if (remaining.length === 0) setInviteState('none');
  }

  function sendEmoji(emoji) {
    socket.emit('lobbychat', emoji);
  }

  return (
    <div className="mo-backdrop" onClick={onClose}>
      <div className="mo-card mo-hub" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <h2 className="mo-card__title" style={{ margin: 0 }}>
            Matchmaking
          </h2>
          <button
            className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Incoming invites */}
        {pendingInviters.length > 0 && (
          <section className="mo-hub__section">
            <span className="cw-eyebrow" style={{ color: 'var(--brass)' }}>
              Incoming invites
            </span>
            {pendingInviters.map((inviter) => (
              <div key={inviter} className="mo-hub__row">
                <div className="cw-avatar cw-avatar--sm">{inviter.slice(0, 2).toUpperCase()}</div>
                <span className="mo-hub__name">{inviter}</span>
                <button
                  className="cw-btn cw-btn--ghost cw-btn--sm"
                  onClick={() => decline(inviter)}
                >
                  Decline
                </button>
                <button
                  className="cw-btn cw-btn--primary cw-btn--sm"
                  onClick={() => accept(inviter)}
                >
                  Accept
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Outgoing invite */}
        {sentInviteTo && (
          <section className="mo-hub__section">
            <span className="cw-eyebrow" style={{ color: 'var(--fg-3)' }}>
              Outgoing invite
            </span>
            <div className="mo-hub__row">
              <div className="cw-avatar cw-avatar--sm">
                {sentInviteTo.slice(0, 2).toUpperCase()}
              </div>
              <span className="mo-hub__name">
                Waiting on <strong>{sentInviteTo}</strong>…
              </span>
              <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={onRescind}>
                Rescind
              </button>
            </div>
          </section>
        )}

        {/* Available players */}
        <section className="mo-hub__section">
          <span className="cw-eyebrow" style={{ color: 'var(--fg-3)' }}>
            Challenge a player
          </span>
          {players.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--fg-3)', margin: '8px 0 0' }}>
              Nobody else is here yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {players.map((id) => (
                <div key={id} className="mo-hub__row">
                  <div className="cw-avatar cw-avatar--sm">{id.slice(0, 2).toUpperCase()}</div>
                  <span className="mo-hub__name">{id}</span>
                  {sentInviteTo === id ? (
                    <button className="cw-btn cw-btn--ghost cw-btn--sm" onClick={onRescind}>
                      Cancel
                    </button>
                  ) : (
                    <button
                      className="cw-btn cw-btn--brass cw-btn--sm"
                      disabled={inviteState !== 'none'}
                      onClick={() => {
                        onInvite(id);
                        onClose();
                      }}
                    >
                      Invite
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Lobby emoji chat */}
        <section className="mo-hub__section mo-hub__emoji">
          <span className="cw-eyebrow" style={{ color: 'var(--fg-3)' }}>
            Lobby chat
          </span>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            {EMOJI_PALETTE.map((em) => (
              <button
                key={em}
                className="cw-btn cw-btn--ghost mo-hub__emoji-btn"
                onClick={() => sendEmoji(em)}
                title={`Send ${em}`}
                aria-label={`Send ${em}`}
              >
                {em}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
