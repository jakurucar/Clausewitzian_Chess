import { create } from 'zustand';

export const useConnectionStore = create((set) => ({
  connected: false,
  playerName: null,
  opponentName: null,
  isBot: false, // true when the current opponent is a bot
  phase: 'login', // 'login' | 'lobby' | 'setup' | 'play'
  gameId: null, // set from joingame; Session 7 reads this
  playerColor: null, // 'white' | 'black'; set from joingame
  loginError: null, // shown on login page, cleared on dismiss

  setConnected: (v) => set({ connected: v }),
  setPlayerName: (name) => {
    // L-08: persist so F5 reload can re-authenticate.
    // sessionStorage (not localStorage) keeps each browser tab isolated —
    // two players on the same machine won't overwrite each other (B-10).
    if (name) {
      sessionStorage.setItem('playerName', name);
    } else {
      sessionStorage.removeItem('playerName');
      sessionStorage.removeItem('reconnectToken');
    }
    set({ playerName: name });
  },
  setOpponentName: (name) => set({ opponentName: name }),
  setIsBot: (v) => set({ isBot: v }),
  setPhase: (phase) => {
    // L-08: clear stored name when returning to login so stale credentials don't linger
    if (phase === 'login') {
      sessionStorage.removeItem('playerName');
      sessionStorage.removeItem('reconnectToken');
    }
    set({ phase });
  },
  setGameId: (id) => set({ gameId: id }),
  setPlayerColor: (color) => set({ playerColor: color }),
  setLoginError: (msg) => set({ loginError: msg }),
}));

// Expose for E2E test control — see comment in gameStore.js. Gated to test builds.
if (typeof window !== 'undefined' && import.meta.env.VITE_TEST_MODE) {
  window.__connectionStore = useConnectionStore;
}
