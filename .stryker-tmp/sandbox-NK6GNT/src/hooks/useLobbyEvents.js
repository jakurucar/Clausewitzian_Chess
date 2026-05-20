// @ts-nocheck
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

export function useLobbyEvents() {
  const navigate = useNavigate();
  const { playerName, setOpponentName, setGameId, setPlayerColor, setPhase } = useConnectionStore();
  const {
    addPlayer, removePlayer, setPlayers,
    setInviteState, setPendingInvite, setSentInviteTo,
    addActiveGame, updateActiveGame, removeActiveGame,
    setSearching,
  } = useLobbyStore();

  useEffect(() => {
    // Handle player-list updates while in the Lobby. Two scenarios:
    // (1) Another player logs in — server broadcasts 'login' to all lobby users.
    // (2) This player returns to lobby from a game — server emits 'login' via
    //     doLobbyRejoin, but useLoginFlow is unmounted (Login page is gone).
    // Neither case navigates — Login unmounts before Lobby mounts so there
    // is no double-navigate risk from the Login page's own 'login' handler.
    function onLoginUpdate(msg) {
      setPlayers(msg.users || []);
    }

    function onJoinLobby(userId) {
      addPlayer(userId);
    }

    function onLeaveLobby(msg) {
      // 'leavelobby' sends a plain string; 'logout' sends { userId, gameId }
      const userId = typeof msg === 'string' ? msg : msg?.userId;
      if (!userId) return;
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

    function onQuickMatchQueued() {
      // Server confirmed we're in the queue — Lobby.jsx already set searching=true on click,
      // but this ack is the authoritative signal (handles cases where the emit was lost).
      setSearching(true);
    }

    function onInviteReceived(fromUser) {
      // A match was found (quick-match or manual) — clear queue state before showing modal.
      setSearching(false);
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
    // Server sends { gameId, gameState } — unwrap gameState as the canonical game object
    function onGameAdd({ gameState }) {
      if (gameState) addActiveGame(gameState);
    }

    // Live move-count updates from the server — patch the matching game in the store
    function onGameUpdate({ gameId, moveCount, maxTurns }) {
      updateActiveGame(gameId, { moveCount, maxTurns });
    }

    socket.on('login', onLoginUpdate);
    socket.on('joinlobby', onJoinLobby);
    // Request current lobby state on mount — handles the race where the server's
    // tolobby response arrives before this useEffect runs and the listener is ready.
    if (playerName) socket.emit('lobby', playerName);
    socket.on('leavelobby', onLeaveLobby);
    socket.on('logout', onLeaveLobby);
    socket.on('quickmatchQueued', onQuickMatchQueued);
    socket.on('invitereceived', onInviteReceived);
    socket.on('inviteaccepted', onInviteAccepted);
    socket.on('invitedenied', onInviteDenied);
    socket.on('inviterescinded', onInviteRescinded);
    socket.on('joingame', onJoinGame);
    socket.on('gameadd', onGameAdd);
    socket.on('gameupdate', onGameUpdate);

    return () => {
      socket.off('login', onLoginUpdate);
      socket.off('joinlobby', onJoinLobby);
      socket.off('leavelobby', onLeaveLobby);
      socket.off('logout', onLeaveLobby);
      socket.off('quickmatchQueued', onQuickMatchQueued);
      socket.off('invitereceived', onInviteReceived);
      socket.off('inviteaccepted', onInviteAccepted);
      socket.off('invitedenied', onInviteDenied);
      socket.off('inviterescinded', onInviteRescinded);
      socket.off('joingame', onJoinGame);
      socket.off('gameadd', onGameAdd);
      socket.off('gameupdate', onGameUpdate);
    };
  }, [
    addPlayer, removePlayer, setPlayers,
    setInviteState, setPendingInvite, setSentInviteTo,
    setSearching,
    playerName, setOpponentName, setGameId, setPlayerColor, setPhase,
    addActiveGame, updateActiveGame, removeActiveGame,
    navigate,
  ]);
}
