// @ts-nocheck
import { create } from 'zustand';

export const useLobbyStore = create((set) => ({
  players: [],            // string[] — userIds currently in lobby (from login + joinlobby)
  activeGames: [],        // game summary objects — populated in Session 7
  inviteState: 'none',    // 'none' | 'sent' | 'received'
  pendingInvite: null,    // { from: string } when inviteState === 'received'
  sentInviteTo: null,     // userId we invited when inviteState === 'sent'
  searching: false,       // true while in quick-match queue, waiting for a match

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
  setPendingInvite: (invite) => set({ pendingInvite: invite }),
  setSentInviteTo: (userId) => set({ sentInviteTo: userId }),
  setSearching: (val) => set({ searching: val }),
}));
