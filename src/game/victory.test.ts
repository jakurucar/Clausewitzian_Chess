import { describe, it, expect, vi } from 'vitest';
import {
  checkScores,
  checkScoresPass,
  showVictories,
  ScoreState,
  OppScores,
  VictoryCondition,
} from './victory';
import { pieceCapabilitiesDefault } from './piece-config';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function freshScores(): ScoreState {
  return { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 };
}

function mockGame(inCheck: boolean) {
  return { inCheck: () => inCheck };
}

function oppScores(overrides: Partial<OppScores> = {}): OppScores {
  return {
    KINGCAPTURE: false,
    THREECHECK: 0,
    MATERIAL: 0,
    PIECES: 0,
    Condition: 'King Capture',
    ...overrides,
  };
}

// ─── checkScores ─────────────────────────────────────────────────────────────

describe('checkScores', () => {
  it('non-capture move, no check → scores unchanged', () => {
    const scores = freshScores();
    const move = { color: 'w' as const };
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores).toEqual(freshScores());
  });

  it('non-capture move with check → vcChecks incremented by 1', () => {
    const scores = freshScores();
    const move = { color: 'w' as const };
    checkScores(move, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(1);
    expect(scores.vcPieces).toBe(0);
    expect(scores.vcMaterial).toBe(0);
    expect(scores.vcKing).toBe(false);
  });

  it('white captures black rook: color=w, captured="r" → cPiece="r", value=5 → vcMaterial=5, vcPieces=1', () => {
    const scores = freshScores();
    const move = { color: 'w' as const, captured: 'r' };
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcMaterial).toBe(5);
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcKing).toBe(false);
  });

  it('black captures white rook: color=b, captured="r" → cPiece="R", value=5 → vcMaterial=5, vcPieces=1', () => {
    const scores = freshScores();
    // When black captures, move.captured is the piece type from chess.js — always lowercase in chess.js
    // The code does move.captured.toUpperCase() for black, so "r" → "R" → value=5
    const move = { color: 'b' as const, captured: 'r' };
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcMaterial).toBe(5);
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcKing).toBe(false);
  });

  it('king captured, dualKingCapture=false → vcKing=true, onForceEnd NOT called', () => {
    const scores = freshScores();
    const move = { color: 'w' as const, captured: 'k' };
    const onForceEnd = vi.fn();
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, false, onForceEnd);
    expect(scores.vcKing).toBe(true);
    expect(onForceEnd).not.toHaveBeenCalled();
  });

  it('king captured, dualKingCapture=true → vcKing=true, onForceEnd called exactly once', () => {
    const scores = freshScores();
    const move = { color: 'w' as const, captured: 'k' };
    const onForceEnd = vi.fn();
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, true, onForceEnd);
    expect(scores.vcKing).toBe(true);
    expect(onForceEnd).toHaveBeenCalledTimes(1);
  });

  it('king capture also increments vcPieces and vcMaterial (value=2)', () => {
    const scores = freshScores();
    const move = { color: 'w' as const, captured: 'k' };
    checkScores(move, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcMaterial).toBe(2);
    expect(scores.vcKing).toBe(true);
  });

  it('capture and check on same move → both vcPieces/vcMaterial and vcChecks updated', () => {
    const scores = freshScores();
    const move = { color: 'w' as const, captured: 'r' };
    checkScores(move, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcMaterial).toBe(5);
    expect(scores.vcChecks).toBe(1);
    expect(scores.vcKing).toBe(false);
  });
});

// ─── checkScoresPass ─────────────────────────────────────────────────────────

describe('checkScoresPass', () => {
  it('no check → vcChecks unchanged', () => {
    const scores = freshScores();
    checkScoresPass(scores, mockGame(false));
    expect(scores.vcChecks).toBe(0);
  });

  it('in check → vcChecks incremented by 1', () => {
    const scores = freshScores();
    checkScoresPass(scores, mockGame(true));
    expect(scores.vcChecks).toBe(1);
  });

  it('never touches vcPieces, vcMaterial, vcKing', () => {
    const scores = freshScores();
    checkScoresPass(scores, mockGame(true));
    expect(scores.vcPieces).toBe(0);
    expect(scores.vcMaterial).toBe(0);
    expect(scores.vcKing).toBe(false);
  });
});

// ─── showVictories ────────────────────────────────────────────────────────────

describe('showVictories', () => {
  // King Capture — mine

  it('King Capture VC, vcKing=true → TOTAL VICTORY!!!', () => {
    const myScores: ScoreState = { ...freshScores(), vcKing: true };
    const result = showVictories(myScores, oppScores({ Condition: 'King Capture' }), 'King Capture');
    expect(result.myOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('King Capture VC, vcKing=false → NO Victory!', () => {
    const result = showVictories(freshScores(), oppScores({ Condition: 'King Capture' }), 'King Capture');
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Three Check — mine

  it('Three Check VC, vcChecks=3 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 3 };
    const result = showVictories(myScores, oppScores({ Condition: 'Three Check' }), 'Three Check');
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Three Check VC, vcChecks=2 → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 2 };
    const result = showVictories(myScores, oppScores({ Condition: 'Three Check' }), 'Three Check');
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Most Material — mine

  it('Most Material VC, myMaterial=10 oppMaterial=9 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const result = showVictories(myScores, oppScores({ Condition: 'Most Material', MATERIAL: 9 }), 'Most Material');
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Material VC, myMaterial=10 oppMaterial=10 (tie) → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const result = showVictories(myScores, oppScores({ Condition: 'Most Material', MATERIAL: 10 }), 'Most Material');
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Most Pieces — mine

  it('Most Pieces VC, myPieces=5 oppPieces=3 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const result = showVictories(myScores, oppScores({ Condition: 'Most Pieces', PIECES: 3 }), 'Most Pieces');
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Pieces VC, myPieces=3 oppPieces=3 (tie) → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 3 };
    const result = showVictories(myScores, oppScores({ Condition: 'Most Pieces', PIECES: 3 }), 'Most Pieces');
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Non-zero-sum: both win

  it('I win (Pieces) AND they win (Material) simultaneously → both VICTORY!', () => {
    // My VC: Most Pieces — I have 5, they have 3
    // Their VC: Most Material — they have 10 material, my vcMaterial=3
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5, vcMaterial: 3 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 10, PIECES: 3 });
    const result = showVictories(myScores, opp, 'Most Pieces');
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  // Non-zero-sum: both lose

  it('Both have Material VC with equal material → both NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(myScores, opp, 'Most Material');
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  // Their outcome — independently computed

  it('their Most Material: oppMaterial > myMaterial → their VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 3 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 10 });
    const result = showVictories(myScores, opp, 'Most Pieces');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('their King Capture: oppKINGCAPTURE=true → their TOTAL VICTORY!!!', () => {
    const result = showVictories(
      freshScores(),
      oppScores({ Condition: 'King Capture', KINGCAPTURE: true }),
      'Three Check',
    );
    expect(result.theirOutcome).toBe('TOTAL VICTORY!!!');
  });

  // Result shape

  it('returns object with myOutcome and theirOutcome fields', () => {
    const result = showVictories(freshScores(), oppScores(), 'King Capture');
    expect(result).toHaveProperty('myOutcome');
    expect(result).toHaveProperty('theirOutcome');
  });
});
