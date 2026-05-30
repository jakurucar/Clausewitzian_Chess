import { create } from 'zustand';
import { TUTORIAL_STEPS } from '../tutorial/steps';

const STORAGE_KEY = 'tut_seen';

function loadSeen() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function persistSeen(seen) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch (_) {
    // localStorage unavailable (private browsing, quota exceeded) — ignore
  }
}

export const useTutorialStore = create((set, get) => ({
  active: false,
  page: null,
  step: 0,
  seen: loadSeen(),

  start(page) {
    if (get().active) return;
    const seen = { ...get().seen, [page]: true };
    persistSeen(seen);
    set({ active: true, page, step: 0, seen });
  },

  next() {
    set((state) => {
      const steps = TUTORIAL_STEPS[state.page] ?? [];
      if (state.step + 1 >= steps.length) return { active: false, page: null, step: 0 };
      return { step: state.step + 1 };
    });
  },

  prev() {
    const { step } = get();
    set({ step: Math.max(0, step - 1) });
  },

  end() {
    set({ active: false, page: null, step: 0 });
  },

  markSeen(page) {
    const seen = { ...get().seen, [page]: true };
    persistSeen(seen);
    set({ seen });
  },
}));
