import { create } from 'zustand';

export const useLastGameStore = create((set) => ({
  lastGame: null,

  saveLastGame: (snapshot) => set({ lastGame: snapshot }),
  clearLastGame: () => set({ lastGame: null }),
}));
