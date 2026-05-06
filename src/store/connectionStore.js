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
  setPlayerName: (name) => {
    // L-08: persist so F5 reload can re-authenticate
    if (name) {
      localStorage.setItem('playerName', name);
    } else {
      localStorage.removeItem('playerName');
    }
    set({ playerName: name });
  },
  setOpponentName: (name) => set({ opponentName: name }),
  setPhase: (phase) => {
    // L-08: clear stored name when returning to login so stale credentials don't linger
    if (phase === 'login') localStorage.removeItem('playerName');
    set({ phase });
  },
  setGameId: (id) => set({ gameId: id }),
  setPlayerColor: (color) => set({ playerColor: color }),
  setLoginError: (msg) => set({ loginError: msg }),
}));
