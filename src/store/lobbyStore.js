import { create } from 'zustand';

export const useLobbyStore = create(() => ({
  players: [],              // array of { id, name } from lobby event
  activeGames: [],          // array of game summaries from lobby event
  inviteState: 'none',      // 'none' | 'sent' | 'received'
  pendingInvite: null,      // { from: name, gameId } when inviteState === 'received'
  sentInviteTo: null,       // name of player we invited when inviteState === 'sent'
}));
