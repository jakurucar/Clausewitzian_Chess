// @ts-nocheck
import { describe, it, expect } from 'vitest';
import {
  resolveSettings,
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_NUMERIC,
  type ResolveInput,
} from './settings-resolve';

// Helpers
const matchInput = (
  overrides: Partial<ResolveInput> & { action: ResolveInput['action'] }
): ResolveInput => ({
  topKey: 'matchSettings',
  currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
  pathMarkValues: {
    white: { maxTurns: 20, maxBudget: 42, fullFog: false },
    black: { maxTurns: 20, maxBudget: 42, fullFog: false },
  },
  senderColor: 'white',
  opponentColor: 'black',
  ...overrides,
});

describe('DEFAULT_MATCH_SETTINGS', () => {
  it('has expected default values', () => {
    expect(DEFAULT_MATCH_SETTINGS).toEqual({ maxTurns: 20, maxBudget: 42, fullFog: false });
  });

  it('maxTurns and maxBudget are in MATCH_SETTINGS_NUMERIC', () => {
    expect(MATCH_SETTINGS_NUMERIC.has('maxTurns')).toBe(true);
    expect(MATCH_SETTINGS_NUMERIC.has('maxBudget')).toBe(true);
    expect(MATCH_SETTINGS_NUMERIC.has('fullFog')).toBe(false);
  });
});

describe('resolveSettings — useTheirs', () => {
  it('returns the opponent value unchanged', () => {
    const theirSettings = { maxTurns: 40, maxBudget: 80, fullFog: true };
    const result = resolveSettings(
      matchInput({
        action: 'useTheirs',
        pathMarkValues: {
          white: { maxTurns: 20, maxBudget: 42, fullFog: false },
          black: theirSettings,
        },
        senderColor: 'white',
        opponentColor: 'black',
      })
    );
    expect(result.skipped).toBe(false);
    expect(result.value).toEqual(theirSettings);
  });

  it('works when sender is black (returns white value)', () => {
    const whiteSettings = { maxTurns: 30, maxBudget: 60, fullFog: false };
    const result = resolveSettings(
      matchInput({
        action: 'useTheirs',
        pathMarkValues: {
          white: whiteSettings,
          black: { maxTurns: 10, maxBudget: 20, fullFog: false },
        },
        senderColor: 'black',
        opponentColor: 'white',
      })
    );
    expect(result.skipped).toBe(false);
    expect(result.value).toEqual(whiteSettings);
  });

  it('returns skipped=true when opponent has no value', () => {
    const result = resolveSettings(
      matchInput({
        action: 'useTheirs',
        pathMarkValues: { white: { maxTurns: 20, maxBudget: 42, fullFog: false } },
        // black is absent
        senderColor: 'white',
        opponentColor: 'black',
      })
    );
    expect(result.skipped).toBe(true);
  });

  it('returns skipped=true when pathMarkValues is undefined', () => {
    const result = resolveSettings(
      matchInput({
        action: 'useTheirs',
        pathMarkValues: undefined,
      })
    );
    expect(result.skipped).toBe(true);
  });

  it('does not mutate the original pathMarkValues or currentValue', () => {
    const theirSettings = { maxTurns: 40, maxBudget: 80, fullFog: true };
    const mySettings = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const current = { maxTurns: 25, maxBudget: 50, fullFog: false };
    const pathMarkValues = { white: mySettings, black: theirSettings };

    resolveSettings(
      matchInput({
        action: 'useTheirs',
        pathMarkValues,
        currentValue: current,
      })
    );

    expect(pathMarkValues).toEqual({ white: mySettings, black: theirSettings });
    expect(current).toEqual({ maxTurns: 25, maxBudget: 50, fullFog: false });
  });
});

describe('resolveSettings — split (matchSettings)', () => {
  it('averages maxTurns: (20 + 40) / 2 = 30', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 20, maxBudget: 42, fullFog: false },
          black: { maxTurns: 40, maxBudget: 42, fullFog: false },
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.maxTurns).toBe(30);
    expect(v.maxBudget).toBe(42); // identical — no change
  });

  it('averages maxBudget: (50 + 80) / 2 = 65', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 20, maxBudget: 50, fullFog: false },
          black: { maxTurns: 20, maxBudget: 80, fullFog: false },
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.maxBudget).toBe(65);
  });

  it('rounds half-values up: (5 + 8) / 2 = 6.5 → 7', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 5, maxBudget: 42, fullFog: false },
          black: { maxTurns: 8, maxBudget: 42, fullFog: false },
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.maxTurns).toBe(7);
  });

  it('rounds half-values consistently: (3 + 4) / 2 = 3.5 → 4', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 3, maxBudget: 42, fullFog: false },
          black: { maxTurns: 4, maxBudget: 42, fullFog: false },
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    const v = result.value as Record<string, unknown>;
    expect(v.maxTurns).toBe(4);
  });

  it('preserves boolean fullFog from currentValue — does not attempt to average', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 20, maxBudget: 42, fullFog: false },
          black: { maxTurns: 20, maxBudget: 42, fullFog: true },
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    // fullFog is not in MATCH_SETTINGS_NUMERIC — current value wins
    expect(v.fullFog).toBe(false);
  });

  it('returns skipped=true when sender has no value', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          // white absent
          black: { maxTurns: 40, maxBudget: 80, fullFog: false },
        },
        senderColor: 'white',
        opponentColor: 'black',
      })
    );
    expect(result.skipped).toBe(true);
  });

  it('returns skipped=true when opponent has no value', () => {
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 20, maxBudget: 42, fullFog: false },
          // black absent
        },
      })
    );
    expect(result.skipped).toBe(true);
  });

  it('returns skipped=true when pathMarkValues is undefined', () => {
    const result = resolveSettings(matchInput({ action: 'split', pathMarkValues: undefined }));
    expect(result.skipped).toBe(true);
  });

  it('split with identical values returns the same value', () => {
    const settings = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: { white: settings, black: settings },
        currentValue: settings,
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.maxTurns).toBe(20);
    expect(v.maxBudget).toBe(42);
  });

  it('does not mutate the original pathMarkValues or currentValue', () => {
    const mySettings = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const theirSettings = { maxTurns: 40, maxBudget: 80, fullFog: false };
    const current = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const pathMarkValues = { white: mySettings, black: theirSettings };

    resolveSettings(
      matchInput({ action: 'split', pathMarkValues, currentValue: current })
    );

    // Originals must be untouched
    expect(mySettings).toEqual({ maxTurns: 20, maxBudget: 42, fullFog: false });
    expect(theirSettings).toEqual({ maxTurns: 40, maxBudget: 80, fullFog: false });
    expect(current).toEqual({ maxTurns: 20, maxBudget: 42, fullFog: false });
  });
});

describe('resolveSettings — split (pieceCapabilities)', () => {
  it('averages numeric sub-fields between two capability objects', () => {
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { P: { viewRange: 2, sightStrength: 1 } },
      pathMarkValues: {
        white: { P: { viewRange: 2, sightStrength: 1 } },
        black: { P: { viewRange: 4, sightStrength: 3 } },
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    // pieceCapabilities split operates at top-level keys of the value objects
    expect(result.skipped).toBe(false);
  });

  it('skips non-numeric (boolean) fields in pieceCapabilities split', () => {
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { showFog: false },
      pathMarkValues: {
        white: { showFog: false },
        black: { showFog: true },
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    // boolean — not averaged; current value preserved
    expect(v.showFog).toBe(false);
  });

  it('averages two numeric fields: (3 + 9) / 2 = 6', () => {
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { viewRange: 3 },
      pathMarkValues: {
        white: { viewRange: 3 },
        black: { viewRange: 9 },
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.viewRange).toBe(6);
  });
});

describe('resolveSettings — useStandard', () => {
  it('returns the default matchSettings regardless of inputs', () => {
    const result = resolveSettings(
      matchInput({
        action: 'useStandard',
        pathMarkValues: {
          white: { maxTurns: 99, maxBudget: 99, fullFog: true },
          black: { maxTurns: 1, maxBudget: 1, fullFog: true },
        },
      })
    );
    expect(result.skipped).toBe(false);
    expect(result.value).toEqual(DEFAULT_MATCH_SETTINGS);
  });

  it('default maxTurns matches the game config default (20)', () => {
    const result = resolveSettings(matchInput({ action: 'useStandard' }));
    const v = result.value as Record<string, unknown>;
    expect(v.maxTurns).toBe(20);
  });

  it('default maxBudget matches the game config default (42)', () => {
    const result = resolveSettings(matchInput({ action: 'useStandard' }));
    const v = result.value as Record<string, unknown>;
    expect(v.maxBudget).toBe(42);
  });

  it('returns a fresh object — does not share reference with DEFAULT_MATCH_SETTINGS', () => {
    const result = resolveSettings(matchInput({ action: 'useStandard' }));
    expect(result.value).not.toBe(DEFAULT_MATCH_SETTINGS);
  });

  it('returns null for pieceCapabilities reset', () => {
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { P: { viewRange: 3 } },
      pathMarkValues: { white: { P: { viewRange: 3 } }, black: { P: { viewRange: 5 } } },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'useStandard',
    });
    expect(result.skipped).toBe(false);
    expect(result.value).toBeNull();
  });

  it('works even when pathMarkValues is undefined', () => {
    const result = resolveSettings(
      matchInput({ action: 'useStandard', pathMarkValues: undefined })
    );
    expect(result.skipped).toBe(false);
    expect(result.value).toEqual(DEFAULT_MATCH_SETTINGS);
  });
});

describe('resolveSettings — unknown action', () => {
  it('returns skipped=true for an unrecognized action string', () => {
    // Cast through unknown to simulate an unknown action coming in from the wire.
    const result = resolveSettings(matchInput({ action: 'forcePeace' as unknown as 'useTheirs' }));
    expect(result.skipped).toBe(true);
  });
});

describe('resolveSettings — split fallthrough (unknown topKey)', () => {
  it('returns { value: currentValue, skipped: false } when topKey is an unexpected value', () => {
    // topKey is cast to bypass the TypeScript guard, simulating a value from the wire
    // that is neither "matchSettings" nor "pieceCapabilities". Exercises the unreachable
    // fallthrough at the end of the split branch (fog.ts analogue: line 119).
    const current = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const result = resolveSettings({
      topKey: 'unknown' as 'matchSettings',
      currentValue: current,
      pathMarkValues: {
        white: { maxTurns: 10 },
        black: { maxTurns: 30 },
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    expect(result.skipped).toBe(false);
    expect(result.value).toEqual(current);
  });
});

describe('resolveSettings — split pieceCapabilities with null mark values', () => {
  it('treats null sender mark value as empty object (exercises ?? {} branch)', () => {
    // pathMarkValues.white = null (not undefined) — the early undefined-guard passes,
    // but inside the pieceCapabilities block, (null ?? {}) falls through to {}.
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { viewRange: 5 },
      pathMarkValues: {
        white: null as unknown as Record<string, unknown>,
        black: { viewRange: 9 },
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    // my = {} (null ?? {}), their = { viewRange: 9 }; only their key present on both sides
    // requires mv and tv both numeric — mv is undefined (not in my), so no averaging happens.
    // currentValue.viewRange (5) is preserved.
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.viewRange).toBe(5);
  });

  it('treats null opponent mark value as empty object (exercises ?? {} branch on their side)', () => {
    // pathMarkValues.black = null (not undefined)
    const result = resolveSettings({
      topKey: 'pieceCapabilities',
      currentValue: { viewRange: 3 },
      pathMarkValues: {
        white: { viewRange: 7 },
        black: null as unknown as Record<string, unknown>,
      },
      senderColor: 'white',
      opponentColor: 'black',
      action: 'split',
    });
    // their = {} (null ?? {}); mv=7, tv=undefined → no averaging; currentValue preserved.
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    expect(v.viewRange).toBe(3);
  });
});

describe('resolveSettings — missing field in one settings object (split)', () => {
  it('only averages fields present in both sides; missing field stays from currentValue', () => {
    // white has maxTurns, black does not — maxTurns in current should survive unchanged
    const result = resolveSettings(
      matchInput({
        action: 'split',
        pathMarkValues: {
          white: { maxTurns: 10, maxBudget: 42, fullFog: false },
          black: { maxBudget: 80, fullFog: false }, // maxTurns missing
        },
        currentValue: { maxTurns: 20, maxBudget: 42, fullFog: false },
      })
    );
    expect(result.skipped).toBe(false);
    const v = result.value as Record<string, unknown>;
    // maxTurns: black has no value, so MATCH_SETTINGS_NUMERIC guard fires but theirValue[k] is
    // undefined — no averaging happens; current value (20) is preserved.
    expect(v.maxTurns).toBe(20);
    // maxBudget: both present → averaged
    expect(v.maxBudget).toBe(Math.round((42 + 80) / 2));
  });
});
