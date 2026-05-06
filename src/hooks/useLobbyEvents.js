import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

export function useLobbyEvents() {
  const navigate = useNavigate();
  const { setOpponentName, setGameId, setPlayerColor, setPhase } = useConnectionStore();
  const {
    addPlayer, removePlayer,
    setInviteState, setPendingInvite, setSentInviteTo,
    addActiveGame,
  } = useLobbyStore();

  useEffect(() => {
    // L-06: 'login' listener lives only in useLoginFlow.js (Login page).
    // useLobbyEvents must not register a second listener — Login unmounts before
    // Lobby mounts so there is no gap, and a duplicate handler would fire twice
    // on reconnect-reauth. Do not move the login listener here.

    function onJoinLobby(userId) {
      addPlayer(userId);
    }

    function onLeaveLobby(userId) {
      removePlayer(userId);
      // L-11: if the departing player had sent us an invite or we had invited them,
      // clear those fields so the invite banner/modal doesn't stick.
      const { pendingInvite, sentInviteTo } = useLobbyStore.getState();
      if (pendingInvite?.from === userId || sentInviteTo === userId) {
        setInviteState('none');
        setPendingInvite(null);
        setSentInviteTo(null);
      }
    }

    function onInviteReceived(fromUser) {
      setInviteState('received');
      setPendingInvite({ from: fromUser });
    }

    function onInviteAccepted(opponentId) {
      // Our invite was accepted — we are the inviter, so we send 'invite' to kick off game start
      setInviteState('none');
      setSentInviteTo(null);
      socket.emit('invite', opponentId);
    }

    function onInviteDenied() {
      setInviteState('none');
      setSentInviteTo(null);
    }

    function onInviteRescinded() {
      setInviteState('none');
      setPendingInvite(null);
    }

    function onJoinGame(msg) {
      const { game, color } = msg;
      const opponentKey = color === 'white' ? 'black' : 'white';
      const opponentId = game.users[opponentKey];
      // L-05: reset all invite state before leaving lobby
      setInviteState('none');
      setPendingInvite(null);
      setSentInviteTo(null);
      setGameId(game.id);
      setPlayerColor(color);
      setOpponentName(opponentId);
      setPhase('setup');
      navigate('/setup');
    }

    // L-14: track games that start so the Active Games column stays current
    function onGameAdd(game) {
      addActiveGame(game);
    }

    socket.on('joinlobby', onJoinLobby);
    socket.on('leavelobby', onLeaveLobby);
    socket.on('logout', onLeaveLobby);
    socket.on('invitereceived', onInviteReceived);
    socket.on('inviteaccepted', onInviteAccepted);
    socket.on('invitedenied', onInviteDenied);
    socket.on('inviterescinded', onInviteRescinded);
    socket.on('joingame', onJoinGame);
    socket.on('gameadd', onGameAdd);

    return () => {
      socket.off('joinlobby', onJoinLobby);
      socket.off('leavelobby', onLeaveLobby);
      socket.off('logout', onLeaveLobby);
      socket.off('invitereceived', onInviteReceived);
      socket.off('inviteaccepted', onInviteAccepted);
      socket.off('invitedenied', onInviteDenied);
      socket.off('inviterescinded', onInviteRescinded);
      socket.off('joingame', onJoinGame);
      socket.off('gameadd', onGameAdd);
    };
  }, [
    addPlayer, removePlayer,
    setInviteState, setPendingInvite, setSentInviteTo,
    setOpponentName, setGameId, setPlayerColor, setPhase,
    addActiveGame,
    navigate,
  ]);
}
