import { describe, it, expect } from 'vitest';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';

// scoreReplay.js is CommonJS; vitest runs in ESM context via vite transform.
// Use a dynamic require via createRequire so the test can import it.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { replayAndValidate, detectMismatches } = require('../../lib/scoreReplay.js');

// ─── replayAndValidate ────────────────────────────────────────────────────────

describe('replayAndValidate — empty move list', () => {
  it('returns zero values for empty move list', () => {
    const r = replayAndValidate([], ClausewitzianRules);
    expect(r.threeCheck.white).toBe(0);
    expect(r.threeCheck.black).toBe(0);
    expect(r.kingCapture).toBe(false);
    expect(r.material.white).toBe(0);
    expect(r.material.black).toBe(0);
    expect(r.pieces.white).toBe(0);
    expect(r.pieces.black).toBe(0);
  });
});

describe('replayAndValidate — material tracking', () => {
  it('tracks a pawn capture (captured: "p") for white', () => {
    // White pawn captures on e5 after e4, e5, d4, d5, dxe5
    const moves = [
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'e7', to: 'e5', san: 'e5' },
      { from: 'd2', to: 'd4', san: 'd4' },
      { from: 'd7', to: 'd5', san: 'd5' },
      { from: 'd4', to: 'e5', san: 'dxe5', captured: 'p' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.material.white).toBe(1);
    expect(r.material.black).toBe(0);
  });

  it('tracks a knight capture (captured: "n") for black', () => {
    const moves = [
      { from: 'g1', to: 'f3', san: 'Nf3' },
      { from: 'e7', to: 'e5', san: 'e5' },
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'b8', to: 'c6', san: 'Nc6' },
      { from: 'f3', to: 'e5', san: 'Nxe5' },
      { from: 'c6', to: 'e5', san: 'Nxe5', captured: 'N' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.material.black).toBe(3); // knight value
  });
});

describe('replayAndValidate — king capture', () => {
  it('detects king capture from stored captured field', () => {
    // Synthetic — just set captured:'k' on a move entry
    const moves = [
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'e7', to: 'e5', san: 'e5' },
      // Simulate a king capture with captured field; move may fail in replay
      // (king still on board in starting FEN) but kingCapture is tracked from field
      { from: 'd1', to: 'e8', san: 'Qxe8', captured: 'k' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.kingCapture).toBe(true);
  });

  it('returns false for king capture when no king captured', () => {
    const moves = [
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'e7', to: 'e5', san: 'e5' },
      { from: 'd2', to: 'd4', san: 'd4', captured: 'p' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.kingCapture).toBe(false);
  });
});

describe('replayAndValidate — pieces count', () => {
  it('no captures gives 0 pieces for both sides', () => {
    const r = replayAndValidate([], ClausewitzianRules);
    expect(r.pieces.white).toBe(0);
    expect(r.pieces.black).toBe(0);
  });

  it('after a pawn capture, capturing side has 1 piece capture', () => {
    const moves = [
      { from: 'e2', to: 'e4', san: 'e4' },
      { from: 'd7', to: 'd5', san: 'd5' },
      { from: 'e4', to: 'd5', san: 'exd5', captured: 'p' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.pieces.white).toBe(1);
    expect(r.pieces.black).toBe(0);
  });
});

describe('replayAndValidate — pass moves', () => {
  it('handles pass entries without crashing', () => {
    const moves = [
      { from: 'e2', to: 'e4', san: 'e4' },
      { pass: true, friction: 'fNn' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r).toBeDefined();
    expect(typeof r.kingCapture).toBe('boolean');
  });
});

describe('replayAndValidate — deviated moves', () => {
  it('handles a move where from/to differ from what player intended (annotation present)', () => {
    // Deviated move: white pawn goes to d4 instead of e4 (random destination)
    const moves = [
      { from: 'd2', to: 'd4', san: 'd4', friction: 'fPd' },
      { from: 'e7', to: 'e5', san: 'e5', friction: 'fNn' },
    ];
    const r = replayAndValidate(moves, ClausewitzianRules);
    expect(r.pieces.white).toBe(0);
    expect(r.pieces.black).toBe(0);
  });
});

// ─── detectMismatches ─────────────────────────────────────────────────────────

describe('detectMismatches — clean match', () => {
  it('returns empty array when all scores match', () => {
    const replayed = {
      threeCheck: { white: 2, black: 0 },
      kingCapture: false,
      material: { white: 5, black: 0 },
      pieces: { white: 15, black: 16 },
    };
    const reported = { KINGCAPTURE: 0, THREECHECK: 2, MATERIAL: 5, PIECES: 15, pColor: 'white' };
    expect(detectMismatches(replayed, reported)).toEqual([]);
  });
});

describe('detectMismatches — king capture mismatch', () => {
  it('flags when client claims king capture (number 1) but replay disagrees', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: 1, THREECHECK: 0, MATERIAL: 0, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('KINGCAPTURE'))).toBe(true);
  });

  it('flags when client claims king capture (boolean true) but replay disagrees', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: true, THREECHECK: 0, MATERIAL: 0, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('KINGCAPTURE'))).toBe(true);
  });

  it('does not flag when client boolean false matches replay false', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = {
      KINGCAPTURE: false,
      THREECHECK: 0,
      MATERIAL: 0,
      PIECES: 16,
      pColor: 'white',
    };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('KINGCAPTURE'))).toBe(false);
  });

  it('does not flag when client boolean true matches replay true', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: true,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: true, THREECHECK: 0, MATERIAL: 0, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('KINGCAPTURE'))).toBe(false);
  });
});

describe('detectMismatches — three check mismatch beyond tolerance', () => {
  it('flags when difference > 1', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: 0, THREECHECK: 5, MATERIAL: 0, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('THREECHECK'))).toBe(true);
  });

  it('does not flag when difference is exactly 1 (tolerance)', () => {
    const replayed = {
      threeCheck: { white: 2, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: 0, THREECHECK: 3, MATERIAL: 0, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('THREECHECK'))).toBe(false);
  });
});

describe('detectMismatches — material mismatch beyond tolerance', () => {
  it('flags when difference > 2', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: 0, THREECHECK: 0, MATERIAL: 10, PIECES: 16, pColor: 'white' };
    const m = detectMismatches(replayed, reported);
    expect(m.some((s) => s.includes('MATERIAL'))).toBe(true);
  });
});

describe('detectMismatches — missing pColor', () => {
  it('skips per-color checks when pColor not provided', () => {
    const replayed = {
      threeCheck: { white: 0, black: 0 },
      kingCapture: false,
      material: { white: 0, black: 0 },
      pieces: { white: 16, black: 16 },
    };
    const reported = { KINGCAPTURE: 0, THREECHECK: 99, MATERIAL: 99 };
    const m = detectMismatches(replayed, reported);
    // No pColor → per-color checks skipped → only KINGCAPTURE checked
    expect(m.every((s) => !s.includes('THREECHECK') && !s.includes('MATERIAL'))).toBe(true);
  });
});
