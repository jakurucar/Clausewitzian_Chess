import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

export function useLobbyEvents() {
  const navigate = useNavigate();
  const { setOpponentName, setGameId, setPlayerColor, setPhase } = useConnectionStore();
  const {
    addPlayer, removePlayer, setPlayers,
    setInviteState, setPendingInvite, setSentInviteTo,
  } = useLobbyStore();

  useEffect(() => {
    function onLogin(msg) {
      setPlayers(msg.users || []);
    }

    function onJoinLobby(userId) {
      addPlayer(userId);
    }

    function onLeaveLobby(userId) {
      removePlayer(userId);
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
      setGameId(game.id);
      setPlayerColor(color);
      setOpponentName(opponentId);
      setPhase('setup');
      navigate('/setup');
    }

    socket.on('login', onLogin);
    socket.on('joinlobby', onJoinLobby);
    socket.on('leavelobby', onLeaveLobby);
    socket.on('logout', onLeaveLobby);
    socket.on('invitereceived', onInviteReceived);
    socket.on('inviteaccepted', onInviteAccepted);
    socket.on('invitedenied', onInviteDenied);
    socket.on('inviterescinded', onInviteRescinded);
    socket.on('joingame', onJoinGame);

    return () => {
      socket.off('login', onLogin);
      socket.off('joinlobby', onJoinLobby);
      socket.off('leavelobby', onLeaveLobby);
      socket.off('logout', onLeaveLobby);
      socket.off('invitereceived', onInviteReceived);
      socket.off('inviteaccepted', onInviteAccepted);
      socket.off('invitedenied', onInviteDenied);
      socket.off('inviterescinded', onInviteRescinded);
      socket.off('joingame', onJoinGame);
    };
  }, [
    addPlayer, removePlayer, setPlayers,
    setInviteState, setPendingInvite, setSentInviteTo,
    setOpponentName, setGameId, setPlayerColor, setPhase,
    navigate,
  ]);
}
