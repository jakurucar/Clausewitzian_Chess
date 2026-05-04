import { create } from 'zustand';

export const useConnectionStore = create((set) => ({
  connected: false,
  playerName: null,
  opponentName: null,
  phase: 'login',         // 'login' | 'lobby' | 'setup' | 'play'
  gameId: null,           // set from joingame; Session 7 reads this
  playerColor: null,      // 'white' | 'black'; set from joingame
  loginError: null,       // shown on login page, cleared on dismiss

  setConnected: (v) => set({ connected: v }),
  setPlayerName: (name) => set({ playerName: name }),
  setOpponentName: (name) => set({ opponentName: name }),
  setPhase: (phase) => set({ phase }),
  setGameId: (id) => set({ gameId: id }),
  setPlayerColor: (color) => set({ playerColor: color }),
  setLoginError: (msg) => set({ loginError: msg }),
}));
