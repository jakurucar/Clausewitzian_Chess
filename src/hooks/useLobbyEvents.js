import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useLobbyStore } from '../store/lobbyStore';

export function useLobbyEvents() {
  const navigate = useNavigate();
  const { playerName, setOpponentName, setGameId, setPlayerColor, setPhase, setIsBot } =
    useConnectionStore();
  const {
    addPlayer,
    removePlayer,
    setPlayers,
    setInviteState,
    setPendingInviters,
    setSentInviteTo,
    addActiveGame,
    updateActiveGame,
    removeActiveGame,
    setSearching,
    setPlayerStatuses,
    addChatMessage,
  } = useLobbyStore();

  useEffect(() => {
    function onLoginUpdate(msg) {
      setPlayers(msg.users || []);
    }

    function onJoinLobby(userId) {
      addPlayer(userId);
    }

    function onLeaveLobby(msg) {
      const userId = typeof msg === 'string' ? msg : msg?.userId;
      if (!userId) return;
      removePlayer(userId);
      // L-11: clear invite state if the departing player is involved
      const { pendingInviters, sentInviteTo } = useLobbyStore.getState();
      if (pendingInviters.includes(userId) || sentInviteTo === userId) {
        if (pendingInviters.includes(userId)) {
          setPendingInviters(pendingInviters.filter((id) => id !== userId));
          const remaining = useLobbyStore.getState().pendingInviters;
          if (remaining.length === 0) setInviteState('none');
        }
        if (sentInviteTo === userId) {
          setInviteState('none');
          setSentInviteTo(null);
        }
      }
    }

    function onQuickMatchQueued() {
      setSearching(true);
    }

    function onInviteReceived(payload) {
      // payload: { inviters: string[], source: 'manual' | 'quickmatch' }
      setSearching(false);
      const inviters = Array.isArray(payload?.inviters) ? payload.inviters : [payload];
      setPendingInviters(inviters);
      setInviteState('received');
      // Auto-open hub for quickmatch (time-sensitive); manual stays as badge
      if (payload?.source === 'quickmatch') {
        useLobbyStore.getState()._setHubOpen(true);
      }
    }

    function onInviteAccepted(opponentId) {
      setInviteState('none');
      setSentInviteTo(null);
      socket.emit('invite', opponentId);
    }

    function onInviteDenied() {
      // Server sends invitee userId but we only care that one invite was denied
      const { sentInviteTo: current } = useLobbyStore.getState();
      if (current) {
        setInviteState('none');
        setSentInviteTo(null);
      }
    }

    function onInviteRescinded(payload) {
      // payload: { from: string, remaining: string[] }
      const remaining = Array.isArray(payload?.remaining) ? payload.remaining : [];
      setPendingInviters(remaining);
      if (remaining.length === 0) setInviteState('none');
    }

    function onJoinGame(msg) {
      const { game, color, isBot: botFlag } = msg;
      const opponentKey = color === 'white' ? 'black' : 'white';
      const opponentId = game.users[opponentKey];
      setInviteState('none');
      setPendingInviters([]);
      setSentInviteTo(null);
      setGameId(game.id);
      setPlayerColor(color);
      setOpponentName(opponentId);
      setIsBot(botFlag === true);
      setPhase('setup');
      navigate('/setup');
    }

    function onGameAdd({ gameState }) {
      if (gameState) addActiveGame(gameState);
    }

    function onGameUpdate({ gameId, moveCount, maxTurns }) {
      updateActiveGame(gameId, { moveCount, maxTurns });
    }

    function onPlayerStatus(statuses) {
      setPlayerStatuses(statuses);
    }

    function onLobbyChat(msg) {
      addChatMessage(msg);
    }

    socket.on('login', onLoginUpdate);
    socket.on('joinlobby', onJoinLobby);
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
    socket.on('playerstatus', onPlayerStatus);
    socket.on('lobbychat', onLobbyChat);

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
      socket.off('playerstatus', onPlayerStatus);
      socket.off('lobbychat', onLobbyChat);
    };
  }, [
    addPlayer,
    removePlayer,
    setPlayers,
    setInviteState,
    setPendingInviters,
    setSentInviteTo,
    setSearching,
    setPlayerStatuses,
    addChatMessage,
    playerName,
    setOpponentName,
    setGameId,
    setPlayerColor,
    setPhase,
    setIsBot,
    addActiveGame,
    updateActiveGame,
    removeActiveGame,
    navigate,
  ]);
}
