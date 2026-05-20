/**
 * settingsResolve — pure resolution logic for contested game settings.
 *
 * Extracted from the app.js `settingsResolve` socket handler so it can be
 * unit-tested independently of the server and socket state.
 */
// @ts-nocheck


export interface MatchSettings {
  maxTurns: number;
  maxBudget: number;
  fullFog: boolean;
  [key: string]: unknown;
}

export interface MarkValues {
  [path: string]: {
    white?: unknown;
    black?: unknown;
  };
}

/** Settings fields that support numeric midpoint ("split") resolution. */
export const MATCH_SETTINGS_NUMERIC = new Set(['maxTurns', 'maxBudget']);

/** Default match settings — single source of truth shared with app.js. */
export const DEFAULT_MATCH_SETTINGS: MatchSettings = {
  maxTurns: 20,
  maxBudget: 42,
  fullFog: false,
};

export type ResolveAction = 'useTheirs' | 'split' | 'useStandard';
export type PlayerColor = 'white' | 'black';

export interface ResolveInput {
  /** Top-level settings key being resolved: 'matchSettings' | 'pieceCapabilities' */
  topKey: 'matchSettings' | 'pieceCapabilities';
  /** Current value stored in settings[topKey] at the time of resolution. */
  currentValue: MatchSettings | Record<string, unknown> | null;
  /** Per-path markValues record: { white?: lastAccepted, black?: lastAccepted } */
  pathMarkValues: { white?: unknown; black?: unknown } | undefined;
  senderColor: PlayerColor;
  opponentColor: PlayerColor;
  action: ResolveAction;
}

export interface ResolveResult {
  /** The value to write back to settings[topKey], or null if pieceCapabilities reset. */
  value: unknown;
  /** Whether the resolution was skipped (e.g. missing opponent value for useTheirs). */
  skipped: boolean;
}

/**
 * Resolves a contested setting given an action and the last-accepted values from both players.
 *
 * Returns `{ skipped: true }` for no-op cases so the caller can decide what to do next
 * (the socket handler returns early; tests can assert the skip was triggered).
 */
export function resolveSettings(input: ResolveInput): ResolveResult {
  const { topKey, currentValue, pathMarkValues, senderColor, opponentColor, action } = input;

  if (action === 'useTheirs') {
    const opponentValue = pathMarkValues && pathMarkValues[opponentColor];
    if (opponentValue === undefined) {
      return { value: undefined, skipped: true };
    }
    return { value: opponentValue, skipped: false };
  }

  if (action === 'split') {
    const myValue = pathMarkValues && pathMarkValues[senderColor];
    const theirValue = pathMarkValues && pathMarkValues[opponentColor];
    if (myValue === undefined || theirValue === undefined) {
      return { value: undefined, skipped: true };
    }

    if (topKey === 'matchSettings') {
      const my = myValue as Record<string, unknown>;
      const their = theirValue as Record<string, unknown>;
      const merged: Record<string, unknown> = Object.assign(
        {},
        currentValue as Record<string, unknown>
      );
      const allKeys = new Set([...Object.keys(my), ...Object.keys(their)]);
      allKeys.forEach((k) => {
        if (
          MATCH_SETTINGS_NUMERIC.has(k) &&
          my[k] !== undefined &&
          their[k] !== undefined
        ) {
          merged[k] = Math.round(((my[k] as number) + (their[k] as number)) / 2);
        }
        // Boolean/unknown fields: leave current value in place.
      });
      return { value: merged, skipped: false };
    }

    if (topKey === 'pieceCapabilities') {
      const my = (myValue as Record<string, unknown>) ?? {};
      const their = (theirValue as Record<string, unknown>) ?? {};
      const merged: Record<string, unknown> = Object.assign(
        {},
        currentValue as Record<string, unknown>
      );
      const allKeys = new Set([...Object.keys(my), ...Object.keys(their)]);
      allKeys.forEach((k) => {
        const mv = my[k];
        const tv = their[k];
        if (typeof mv === 'number' && typeof tv === 'number') {
          merged[k] = Math.round((mv + tv) / 2);
        }
        // Booleans and strings: not meaningful to average.
      });
      return { value: merged, skipped: false };
    }

    // Unreachable given the topKey guard in the handler, but be safe.
    return { value: currentValue, skipped: false };
  }

  if (action === 'useStandard') {
    if (topKey === 'matchSettings') {
      return { value: Object.assign({}, DEFAULT_MATCH_SETTINGS), skipped: false };
    }
    if (topKey === 'pieceCapabilities') {
      return { value: null, skipped: false };
    }
  }

  // Unknown action — caller should ignore.
  return { value: undefined, skipped: true };
}
