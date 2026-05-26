import { create } from 'zustand';

export const useLobbyStore = create((set) => ({
  players: [],            // string[] — userIds currently in lobby
  activeGames: [],        // game summary objects
  inviteState: 'none',    // 'none' | 'sent' | 'received'
  pendingInviters: [],    // string[] — userIds who have invited us (C4 multi-invite)
  sentInviteTo: null,     // userId we invited when inviteState === 'sent'
  searching: false,       // true while in quick-match queue
  playerStatuses: {},     // { [userId]: 'available' | 'searching' | 'in-setup' | 'in-game' }
  chatMessages: [],       // { from, emoji, ts }[] — lobby emoji chat
  hubOpen: false,         // C24: matchmaking hub modal open state

  setPlayers: (players) => set({ players }),
  addPlayer: (userId) => set((s) => ({
    players: s.players.includes(userId) ? s.players : [...s.players, userId],
  })),
  removePlayer: (userId) => set((s) => ({
    players: s.players.filter((p) => p !== userId),
  })),
  setActiveGames: (games) => set({ activeGames: games }),
  addActiveGame: (game) => set((s) => ({
    activeGames: s.activeGames.some((g) => g.id === game.id)
      ? s.activeGames
      : [...s.activeGames, game],
  })),
  updateActiveGame: (gameId, patch) => set((s) => ({
    activeGames: s.activeGames.map((g) =>
      g.id === gameId ? { ...g, ...patch } : g
    ),
  })),
  removeActiveGame: (gameId) => set((s) => ({
    activeGames: s.activeGames.filter((g) => g.id !== gameId),
  })),
  setInviteState: (state) => set({ inviteState: state }),
  setPendingInviters: (inviters) => set({ pendingInviters: inviters ?? [] }),
  setSentInviteTo: (userId) => set({ sentInviteTo: userId }),
  setSearching: (val) => set({ searching: val }),
  setPlayerStatuses: (statuses) => set({ playerStatuses: statuses }),
  addChatMessage: (msg) => set((s) => ({
    chatMessages: [...s.chatMessages.slice(-49), msg],  // keep last 50
  })),
  _setHubOpen: (open) => set({ hubOpen: open }),
}));
