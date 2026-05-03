import { create } from 'zustand';

export const useConnectionStore = create(() => ({
  connected: false,
  playerName: null,         // set after successful login event
  opponentName: null,       // set when game starts
  phase: 'login',           // 'login' | 'lobby' | 'setup' | 'play'
}));
