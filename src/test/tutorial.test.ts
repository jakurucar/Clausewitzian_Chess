/**
 * Unit tests for the tutorial overlay system.
 * Covers: tutorialStore actions, TUTORIAL_STEPS shape invariants,
 * and TutorialTooltip visibility logic.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useTutorialStore } from '../store/tutorialStore';
import { TUTORIAL_STEPS } from '../tutorial/steps';

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Reset store to initial state between tests */
function resetStore() {
  useTutorialStore.setState({ active: false, page: null, step: 0, seen: {} });
}

/** Minimal localStorage stub */
function makeLocalStorageStub() {
  const store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      Object.keys(store).forEach((k) => delete store[k]);
    }),
    get length() {
      return Object.keys(store).length;
    },
    key: vi.fn((index: number) => Object.keys(store)[index] ?? null),
  };
}

// ─── tutorialStore ────────────────────────────────────────────────────────────

describe('tutorialStore — start()', () => {
  beforeEach(resetStore);

  it('sets active=true, page, and step=0', () => {
    useTutorialStore.getState().start('lobby');
    const s = useTutorialStore.getState();
    expect(s.active).toBe(true);
    expect(s.page).toBe('lobby');
    expect(s.step).toBe(0);
  });

  it('marks seen[page]=true', () => {
    useTutorialStore.getState().start('setup');
    expect(useTutorialStore.getState().seen['setup']).toBe(true);
  });

  it('does NOT reset state when already active (guard)', () => {
    useTutorialStore.getState().start('lobby');
    // advance to step 1 manually
    useTutorialStore.setState({ step: 1 });
    // try to start a different page while active
    useTutorialStore.getState().start('play');
    const s = useTutorialStore.getState();
    // guard returns early — page and step unchanged
    expect(s.page).toBe('lobby');
    expect(s.step).toBe(1);
    expect(s.active).toBe(true);
  });
});

describe('tutorialStore — next()', () => {
  beforeEach(resetStore);

  it('advances step by 1', () => {
    useTutorialStore.getState().start('lobby');
    useTutorialStore.getState().next();
    expect(useTutorialStore.getState().step).toBe(1);
  });

  it('ends the tutorial when on the last step', () => {
    // lobby has 4 steps (indices 0–3); move to the last one
    const lastStep = TUTORIAL_STEPS['lobby'].length - 1;
    useTutorialStore.getState().start('lobby');
    useTutorialStore.setState({ step: lastStep });
    useTutorialStore.getState().next();
    const s = useTutorialStore.getState();
    expect(s.active).toBe(false);
    expect(s.page).toBeNull();
    expect(s.step).toBe(0);
  });
});

describe('tutorialStore — prev()', () => {
  beforeEach(resetStore);

  it('decrements step by 1', () => {
    useTutorialStore.getState().start('lobby');
    useTutorialStore.setState({ step: 2 });
    useTutorialStore.getState().prev();
    expect(useTutorialStore.getState().step).toBe(1);
  });

  it('stays at 0 when already on the first step', () => {
    useTutorialStore.getState().start('lobby');
    useTutorialStore.getState().prev();
    expect(useTutorialStore.getState().step).toBe(0);
  });
});

describe('tutorialStore — end()', () => {
  beforeEach(resetStore);

  it('sets active=false, page=null, step=0', () => {
    useTutorialStore.getState().start('play');
    useTutorialStore.setState({ step: 3 });
    useTutorialStore.getState().end();
    const s = useTutorialStore.getState();
    expect(s.active).toBe(false);
    expect(s.page).toBeNull();
    expect(s.step).toBe(0);
  });
});

describe('tutorialStore — markSeen()', () => {
  beforeEach(resetStore);

  it('sets seen[page]=true', () => {
    useTutorialStore.getState().markSeen('leaderboard');
    expect(useTutorialStore.getState().seen['leaderboard']).toBe(true);
  });

  it('does not open the tutorial (active stays false)', () => {
    useTutorialStore.getState().markSeen('tournament');
    expect(useTutorialStore.getState().active).toBe(false);
  });

  it('does not change active page', () => {
    useTutorialStore.getState().markSeen('spectator');
    expect(useTutorialStore.getState().page).toBeNull();
  });
});

describe('tutorialStore — localStorage persistence', () => {
  let lsStub: ReturnType<typeof makeLocalStorageStub>;

  beforeEach(() => {
    resetStore();
    lsStub = makeLocalStorageStub();
    vi.stubGlobal('localStorage', lsStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes seen state to localStorage after start()', () => {
    useTutorialStore.getState().start('lobby');
    expect(lsStub.setItem).toHaveBeenCalled();
    const [, value] = lsStub.setItem.mock.calls[0] as [string, string];
    const parsed = JSON.parse(value) as Record<string, boolean>;
    expect(parsed['lobby']).toBe(true);
  });

  it('writes seen state to localStorage after markSeen()', () => {
    useTutorialStore.getState().markSeen('setup');
    expect(lsStub.setItem).toHaveBeenCalled();
    const [, value] = lsStub.setItem.mock.calls[0] as [string, string];
    const parsed = JSON.parse(value) as Record<string, boolean>;
    expect(parsed['setup']).toBe(true);
  });

  it('does not throw when localStorage.setItem throws (error resilience)', () => {
    lsStub.setItem.mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(() => useTutorialStore.getState().start('lobby')).not.toThrow();
  });
});

// ─── TUTORIAL_STEPS shape ────────────────────────────────────────────────────

const PAGE_KEYS = ['lobby', 'setup', 'play', 'spectator', 'leaderboard', 'tournament'] as const;
type PageKey = (typeof PAGE_KEYS)[number];

const MINIMUM_STEPS: Record<PageKey, number> = {
  lobby: 4,
  setup: 6,
  play: 6,
  spectator: 3,
  leaderboard: 3,
  tournament: 3,
};

const VALID_POSITIONS = new Set(['top', 'bottom', 'left', 'right']);

describe('TUTORIAL_STEPS — structure', () => {
  it('has all 6 required page keys', () => {
    for (const key of PAGE_KEYS) {
      expect(TUTORIAL_STEPS).toHaveProperty(key);
    }
  });

  for (const key of PAGE_KEYS) {
    it(`${key} has at least ${MINIMUM_STEPS[key]} steps`, () => {
      expect(TUTORIAL_STEPS[key].length).toBeGreaterThanOrEqual(MINIMUM_STEPS[key]);
    });

    it(`every step in ${key} has required fields`, () => {
      for (const step of TUTORIAL_STEPS[key]) {
        expect(typeof step.selector).toBe('string');
        expect(step.selector.length).toBeGreaterThan(0);

        expect(typeof step.title).toBe('string');
        expect(step.title.length).toBeGreaterThan(0);

        expect(typeof step.body).toBe('string');
        expect(step.body.length).toBeGreaterThan(0);

        expect(VALID_POSITIONS.has(step.position)).toBe(true);
      }
    });
  }
});

// ─── TutorialTooltip visibility logic ────────────────────────────────────────
//
// React Testing Library is not installed. We test the visibility logic by
// inspecting the store state that drives the `visible` computation, rather
// than mounting the component. The component's guard is:
//   const visible = active && activePage === page && steps.length > 0;
//   if (!visible || !currentStep) return null;

describe('TutorialTooltip — visibility preconditions (store-level)', () => {
  beforeEach(resetStore);

  it('visible=false when store is inactive', () => {
    const { active, page } = useTutorialStore.getState();
    // Simulate the component's visible computation for page='lobby'
    const steps = TUTORIAL_STEPS['lobby'] ?? [];
    const visible = active && page === 'lobby' && steps.length > 0;
    expect(visible).toBe(false);
  });

  it('visible=false when active page does not match component page prop', () => {
    useTutorialStore.getState().start('setup');
    const { active, page } = useTutorialStore.getState();
    // component is mounted for page='lobby', store is on page='setup'
    const steps = TUTORIAL_STEPS['lobby'] ?? [];
    const visible = active && page === 'lobby' && steps.length > 0;
    expect(visible).toBe(false);
  });

  it('visible=true when active and page matches', () => {
    useTutorialStore.getState().start('lobby');
    const { active, page } = useTutorialStore.getState();
    const steps = TUTORIAL_STEPS['lobby'] ?? [];
    const visible = active && page === 'lobby' && steps.length > 0;
    expect(visible).toBe(true);
  });

  it('visible=false after end() is called', () => {
    useTutorialStore.getState().start('play');
    useTutorialStore.getState().end();
    const { active, page } = useTutorialStore.getState();
    const steps = TUTORIAL_STEPS['play'] ?? [];
    const visible = active && page === 'play' && steps.length > 0;
    expect(visible).toBe(false);
  });
});
