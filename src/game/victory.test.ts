import { describe, it, expect, vi } from 'vitest';
import {
  checkScores,
  checkScoresPass,
  showVictories,
  checkAllVCs,
  ScoreState,
  OppScores,
  VictoryCondition,
} from './victory';
import { pieceCapabilitiesDefault, PieceCapabilities } from './piece-config';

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

  it('passing while holding a check increments vcChecks — intentional game rule', () => {
    // Design: if you have the opponent in check and choose to pass, the check persists
    // on their turn (board is unchanged). This counts toward your Three Check total.
    // Scenario: deliver check via checkScores, then pass while check is still on.
    const scores = freshScores();
    // Simulate: your move delivered check (vcChecks = 1)
    checkScores({ color: 'w' }, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(1);
    // Now you pass while the opponent is still in check (board unchanged)
    checkScoresPass(scores, mockGame(true));
    expect(scores.vcChecks).toBe(2);
    // Opponent escapes on their turn; you pass without check — no increment
    checkScoresPass(scores, mockGame(false));
    expect(scores.vcChecks).toBe(2);
  });
});

// ─── showVictories ────────────────────────────────────────────────────────────

describe('showVictories', () => {
  // King Capture — mine

  it('King Capture VC, vcKing=true → TOTAL VICTORY!!!', () => {
    const myScores: ScoreState = { ...freshScores(), vcKing: true };
    const result = showVictories(
      ['King Capture'],
      myScores,
      oppScores({ Condition: 'King Capture' })
    );
    expect(result.myOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('King Capture VC, vcKing=false → NO Victory!', () => {
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'King Capture' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Three Check — mine

  it('Three Check VC, vcChecks=3 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 3 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Three Check VC, vcChecks=2 → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 2 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Most Material — mine

  it('Most Material VC, myMaterial=10 oppMaterial=9 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const result = showVictories(
      ['Most Material'],
      myScores,
      oppScores({ Condition: 'Most Material', MATERIAL: 9 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Material VC, myMaterial=10 oppMaterial=10 (tie) → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const result = showVictories(
      ['Most Material'],
      myScores,
      oppScores({ Condition: 'Most Material', MATERIAL: 10 })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Most Pieces — mine

  it('Most Pieces VC, myPieces=5 oppPieces=3 → VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const result = showVictories(
      ['Most Pieces'],
      myScores,
      oppScores({ Condition: 'Most Pieces', PIECES: 3 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Pieces VC, myPieces=3 oppPieces=3 (tie) → NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 3 };
    const result = showVictories(
      ['Most Pieces'],
      myScores,
      oppScores({ Condition: 'Most Pieces', PIECES: 3 })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  // Non-zero-sum: both win

  it('I win (Pieces) AND they win (Material) simultaneously → both VICTORY!', () => {
    // My VC: Most Pieces — I have 5, they have 3
    // Their VC: Most Material — they have 10 material, my vcMaterial=3
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5, vcMaterial: 3 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 10, PIECES: 3 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  // Non-zero-sum: both lose

  it('Both have Material VC with equal material → both NO Victory!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  // Their outcome — independently computed

  it('their Most Material: oppMaterial > myMaterial → their VICTORY!', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 3 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 10 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('their King Capture: oppKINGCAPTURE=true → their TOTAL VICTORY!!!', () => {
    const result = showVictories(
      ['Three Check'],
      freshScores(),
      oppScores({ Condition: 'King Capture', KINGCAPTURE: true })
    );
    expect(result.theirOutcome).toBe('TOTAL VICTORY!!!');
  });

  // Result shape

  it('returns object with myOutcome and theirOutcome fields', () => {
    const result = showVictories(['King Capture'], freshScores(), oppScores());
    expect(result).toHaveProperty('myOutcome');
    expect(result).toHaveProperty('theirOutcome');
  });
});

// ─── Session 7 gap coverage ───────────────────────────────────────────────────
// Focus: VC × king-capture interactions, both-win/both-lose, custom caps,
// three-check accumulation, boundary conditions, mutation hardening.

// ─── VC × King Capture interactions ───────────────────────────────────────────

describe('VC × King Capture interactions', () => {
  it('King Capture VC: vcKing flips true → showVictories returns TOTAL VICTORY (game-ending semantics)', () => {
    // checkScores does NOT itself end the game; it sets vcKing.
    // The caller (Play.jsx) is responsible for forcing the game over.
    // Here we verify: after a king-capture move, vcKing is true and
    // showVictories then reports TOTAL VICTORY for the capturing player.
    const scores = freshScores();
    const onForceEnd = vi.fn();
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      onForceEnd
    );
    expect(scores.vcKing).toBe(true);
    // dualKingCapture=false → no forceEnd; outer game logic handles ending
    expect(onForceEnd).not.toHaveBeenCalled();

    const result = showVictories(
      ['King Capture'],
      scores,
      oppScores({ Condition: 'King Capture' })
    );
    expect(result.myOutcome).toBe('TOTAL VICTORY!!!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('dual king capture: dualKingCapture=true + king captured → forceEnd fires exactly once', () => {
    const scores = freshScores();
    const onForceEnd = vi.fn();
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      true,
      onForceEnd
    );
    expect(onForceEnd).toHaveBeenCalledTimes(1);
    expect(scores.vcKing).toBe(true);
  });

  it('dualKingCapture=true with NON-king capture (rook) → forceEnd NOT called', () => {
    // Intent: dualKingCapture should only matter when an actual king is captured.
    const scores = freshScores();
    const onForceEnd = vi.fn();
    checkScores(
      { color: 'w', captured: 'r' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      true,
      onForceEnd
    );
    expect(onForceEnd).not.toHaveBeenCalled();
    expect(scores.vcKing).toBe(false);
  });

  it("dual king capture scenario: BOTH players capture each other's king → both vcKing=true → both TOTAL VICTORY", () => {
    // Both players have King Capture VC; both kings get captured.
    // checkScores runs on each side; both end with vcKing=true.
    // showVictories sees this as a both-win scenario.
    const myScores = freshScores();
    const theirScores: ScoreState = { ...freshScores() };

    // I capture their king
    checkScores(
      { color: 'w', captured: 'k' },
      myScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    // They capture my king (modeled into theirScores; opp side has KINGCAPTURE=true)
    checkScores(
      { color: 'b', captured: 'k' },
      theirScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );

    expect(myScores.vcKing).toBe(true);
    expect(theirScores.vcKing).toBe(true);

    const result = showVictories(
      ['King Capture'],
      myScores,
      oppScores({ Condition: 'King Capture', KINGCAPTURE: theirScores.vcKing })
    );
    expect(result.myOutcome).toBe('TOTAL VICTORY!!!');
    expect(result.theirOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('Three Check VC for me, but opponent captured my king → opponent gets TOTAL VICTORY regardless of my check count', () => {
    // My VC: Three Check, I have 3 checks. Opponent VC: King Capture, opponent captured my king.
    // Both outcomes computed independently — I still win on Three Check, opp still wins on King Capture.
    const myScores: ScoreState = { ...freshScores(), vcChecks: 3 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'King Capture', KINGCAPTURE: true })
    );
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('Most Material VC: captured king (value=2) tips material balance', () => {
    // Without the king, I have 8 material; with it, I have 10. Opponent has 9.
    const scores: ScoreState = { ...freshScores(), vcMaterial: 8, vcPieces: 3 };
    // capture opponent's king — adds value=2 + 1 piece
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcMaterial).toBe(10);
    expect(scores.vcPieces).toBe(4);

    const result = showVictories(
      ['Most Material'],
      scores,
      oppScores({ Condition: 'Most Material', MATERIAL: 9 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Pieces VC: captured king counts as one piece (vcPieces increments by 1)', () => {
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcPieces).toBe(1);

    const result = showVictories(
      ['Most Pieces'],
      scores,
      oppScores({ Condition: 'Most Pieces', PIECES: 0 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });
});

// ─── Three Check accumulation ─────────────────────────────────────────────────

describe('Three Check accumulation', () => {
  it('count increments only on checking moves, not on non-checking moves', () => {
    const scores = freshScores();
    // non-check, non-capture
    checkScores({ color: 'w' }, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(0);
    // check
    checkScores({ color: 'w' }, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(1);
    // non-check again
    checkScores({ color: 'w' }, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(1);
    // check again
    checkScores({ color: 'w' }, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(2);
  });

  it('vcChecks=2 → NO Victory (boundary: under threshold)', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 2 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('vcChecks=3 → VICTORY (boundary: exact threshold)', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 3 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('vcChecks=4 → VICTORY (over-boundary still wins, mutation hardening)', () => {
    // Guards against a mutation flipping >= 3 to === 3.
    const myScores: ScoreState = { ...freshScores(), vcChecks: 4 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('vcChecks=0 → NO Victory (lower bound)', () => {
    const result = showVictories(
      ['Three Check'],
      freshScores(),
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('checkScoresPass also accumulates checks (pass turn while opponent is in check)', () => {
    const scores = freshScores();
    checkScoresPass(scores, mockGame(true));
    checkScoresPass(scores, mockGame(false));
    checkScoresPass(scores, mockGame(true));
    checkScoresPass(scores, mockGame(true));
    expect(scores.vcChecks).toBe(3);

    const result = showVictories(['Three Check'], scores, oppScores({ Condition: 'Three Check' }));
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('mixed: capture+check (checkScores) and pass+check (checkScoresPass) both contribute', () => {
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'p' },
      scores,
      mockGame(true),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScoresPass(scores, mockGame(true));
    checkScores({ color: 'w' }, scores, mockGame(true), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores.vcChecks).toBe(3);
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcMaterial).toBe(1);
  });

  it('checks reset when scores object reset (game restart simulation)', () => {
    const scores: ScoreState = { vcKing: false, vcChecks: 3, vcMaterial: 8, vcPieces: 2 };
    // Caller resets — verify Three Check no longer fires
    Object.assign(scores, freshScores());
    expect(scores.vcChecks).toBe(0);
    const result = showVictories(['Three Check'], scores, oppScores({ Condition: 'Three Check' }));
    expect(result.myOutcome).toBe('NO Victory!');
  });
});

// ─── Both-win and both-lose scenarios (non-zero-sum) ──────────────────────────

describe('non-zero-sum: both-win / both-lose / asymmetric outcomes', () => {
  it('both have Three Check VC and both reached 3 checks → both VICTORY (both-win)', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 3 };
    const opp = oppScores({ Condition: 'Three Check', THREECHECK: 3 });
    const result = showVictories(['Three Check'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('both have Most Pieces VC and tie → both NO Victory (both-lose by strict >)', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 4 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 4 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('I win King Capture, opponent wins Three Check → my TOTAL VICTORY + their VICTORY', () => {
    const myScores: ScoreState = { ...freshScores(), vcKing: true };
    const opp = oppScores({ Condition: 'Three Check', THREECHECK: 3 });
    const result = showVictories(['King Capture'], myScores, opp);
    expect(result.myOutcome).toBe('TOTAL VICTORY!!!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('both have King Capture, neither captured → both NO Victory', () => {
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'King Capture', KINGCAPTURE: false })
    );
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('I lose Most Material (I=5, opp=7) but I win Most Pieces (I=4, opp=2) → my VICTORY, their VICTORY (different VCs)', () => {
    // My VC: Most Pieces. Their VC: Most Material.
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5, vcPieces: 4 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 7, PIECES: 2 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('symmetric loss: maxTurns reached with all zeros (no captures, no checks, no kings) → both NO Victory', () => {
    // Simulates a turn-limit game where nothing happened.
    const result = showVictories(
      ['Most Material'],
      freshScores(),
      oppScores({ Condition: 'Most Material' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });
});

// ─── VC × custom piece capabilities ───────────────────────────────────────────

describe('VC × custom piece capabilities', () => {
  it('Most Material with custom pawn value=5: capturing a pawn adds 5, not 1', () => {
    const customCaps = {
      ...pieceCapabilitiesDefault,
      p: { ...pieceCapabilitiesDefault.p, value: 5 },
      P: { ...pieceCapabilitiesDefault.P, value: 5 },
    };
    const scores = freshScores();
    checkScores({ color: 'w', captured: 'p' }, scores, mockGame(false), customCaps, false, vi.fn());
    expect(scores.vcMaterial).toBe(5);
    expect(scores.vcPieces).toBe(1);

    const result = showVictories(
      ['Most Material'],
      scores,
      oppScores({ Condition: 'Most Material', MATERIAL: 4 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Material with unusual queen value=1: capturing a queen adds only 1', () => {
    const customCaps = {
      ...pieceCapabilitiesDefault,
      q: { ...pieceCapabilitiesDefault.q, value: 1 },
      Q: { ...pieceCapabilitiesDefault.Q, value: 1 },
    };
    const scores = freshScores();
    checkScores({ color: 'w', captured: 'q' }, scores, mockGame(false), customCaps, false, vi.fn());
    expect(scores.vcMaterial).toBe(1);
    expect(scores.vcPieces).toBe(1);
  });

  it('Most Pieces VC is value-independent: piece count unchanged by custom caps', () => {
    const customCaps = {
      ...pieceCapabilitiesDefault,
      q: { ...pieceCapabilitiesDefault.q, value: 100 },
      Q: { ...pieceCapabilitiesDefault.Q, value: 100 },
      p: { ...pieceCapabilitiesDefault.p, value: 100 },
      P: { ...pieceCapabilitiesDefault.P, value: 100 },
    };
    const scores = freshScores();
    checkScores({ color: 'w', captured: 'p' }, scores, mockGame(false), customCaps, false, vi.fn());
    checkScores({ color: 'w', captured: 'q' }, scores, mockGame(false), customCaps, false, vi.fn());
    checkScores({ color: 'w', captured: 'r' }, scores, mockGame(false), customCaps, false, vi.fn());
    // value=100 for p and q; r still default=5 → 100+100+5 = 205
    expect(scores.vcMaterial).toBe(205);
    expect(scores.vcPieces).toBe(3);

    // Pieces VC: only count matters
    const result = showVictories(
      ['Most Pieces'],
      scores,
      oppScores({ Condition: 'Most Pieces', PIECES: 2 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('custom king value=10: capturing king adds 10 material (Most Material can hinge on king alone)', () => {
    const customCaps = {
      ...pieceCapabilitiesDefault,
      k: { ...pieceCapabilitiesDefault.k, value: 10 },
      K: { ...pieceCapabilitiesDefault.K, value: 10 },
    };
    const scores = freshScores();
    checkScores({ color: 'w', captured: 'k' }, scores, mockGame(false), customCaps, false, vi.fn());
    expect(scores.vcMaterial).toBe(10);
    expect(scores.vcKing).toBe(true);
  });

  it('checkScores with cPiece not in capabilities logs warning and skips material update (null guard)', () => {
    // Partial caps missing 'R' — black captures, code looks up 'R'.
    // Null guard: logs warning and skips vcMaterial rather than crashing.
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const partialCaps: PieceCapabilities = { ...pieceCapabilitiesDefault };
    delete (partialCaps as Record<string, unknown>).R;
    const scores = freshScores();
    checkScores(
      { color: 'b', captured: 'r' },
      scores,
      mockGame(false),
      partialCaps,
      false,
      vi.fn()
    );
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("'R'"));
    expect(scores.vcPieces).toBe(1); // piece count still increments
    expect(scores.vcMaterial).toBe(0); // material skipped due to missing key
    warnSpy.mockRestore();
  });
});

// ─── checkScores: color-mapping and side-symmetry ─────────────────────────────

describe('checkScores color/side symmetry', () => {
  it('white captures black queen (color=w, captured="q"): adds value=9, piece=1', () => {
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'q' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcMaterial).toBe(9);
    expect(scores.vcPieces).toBe(1);
  });

  it('black captures white queen (color=b, captured="q"): adds value=9, piece=1 (symmetry)', () => {
    const scores = freshScores();
    checkScores(
      { color: 'b', captured: 'q' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcMaterial).toBe(9);
    expect(scores.vcPieces).toBe(1);
  });

  it('multiple captures accumulate correctly', () => {
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'p' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'p' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'n' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'r' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    // 1+1+3+5 = 10, 4 pieces
    expect(scores.vcMaterial).toBe(10);
    expect(scores.vcPieces).toBe(4);
    expect(scores.vcKing).toBe(false);
  });

  it('vcKing never resets to false after being set true (even with subsequent non-king captures)', () => {
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcKing).toBe(true);
    checkScores(
      { color: 'w', captured: 'p' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcKing).toBe(true);
  });
});

// ─── showVictories: comprehensive output validation ───────────────────────────

describe('showVictories output validation', () => {
  it('all VC combinations: result has both fields populated with valid outcome strings', () => {
    const conditions: VictoryCondition[] = [
      'King Capture',
      'Three Check',
      'Most Material',
      'Most Pieces',
    ];
    const validOutcomes = ['TOTAL VICTORY!!!', 'VICTORY!', 'NO Victory!'];
    for (const myVC of conditions) {
      for (const theirVC of conditions) {
        const result = showVictories([myVC], freshScores(), oppScores({ Condition: theirVC }));
        expect(validOutcomes).toContain(result.myOutcome);
        expect(validOutcomes).toContain(result.theirOutcome);
      }
    }
  });

  it('King Capture never returns plain VICTORY (only TOTAL VICTORY or NO Victory)', () => {
    // Mine
    const r1 = showVictories(
      ['King Capture'],
      { ...freshScores(), vcKing: true },
      oppScores({ Condition: 'King Capture' })
    );
    expect(r1.myOutcome).toBe('TOTAL VICTORY!!!');
    const r2 = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'King Capture' })
    );
    expect(r2.myOutcome).toBe('NO Victory!');
    // Theirs
    const r3 = showVictories(
      ['Three Check'],
      freshScores(),
      oppScores({ Condition: 'King Capture', KINGCAPTURE: true })
    );
    expect(r3.theirOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('Three Check / Most Material / Most Pieces never return TOTAL VICTORY', () => {
    const r1 = showVictories(
      ['Three Check'],
      { ...freshScores(), vcChecks: 100 },
      oppScores({ Condition: 'Three Check' })
    );
    expect(r1.myOutcome).toBe('VICTORY!');

    const r2 = showVictories(
      ['Most Material'],
      { ...freshScores(), vcMaterial: 9999 },
      oppScores({ Condition: 'Most Material', MATERIAL: 0 })
    );
    expect(r2.myOutcome).toBe('VICTORY!');

    const r3 = showVictories(
      ['Most Pieces'],
      { ...freshScores(), vcPieces: 16 },
      oppScores({ Condition: 'Most Pieces', PIECES: 0 })
    );
    expect(r3.myOutcome).toBe('VICTORY!');
  });

  it('myOutcome and theirOutcome are independently computed (changing my VC does not affect their evaluation)', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5, vcPieces: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 10 });
    // Try multiple of my VCs — theirOutcome should be consistent
    const r1 = showVictories(['King Capture'], myScores, opp);
    const r2 = showVictories(['Three Check'], myScores, opp);
    const r3 = showVictories(['Most Pieces'], myScores, opp);
    expect(r1.theirOutcome).toBe('VICTORY!');
    expect(r2.theirOutcome).toBe('VICTORY!');
    expect(r3.theirOutcome).toBe('VICTORY!');
  });

  it('strict > on Most Material: tie does NOT give victory to either side', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 7 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 7 });
    const r = showVictories(['Most Material'], myScores, opp);
    expect(r.myOutcome).toBe('NO Victory!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });

  it('strict > on Most Pieces: tie does NOT give victory to either side', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 3 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 3 });
    const r = showVictories(['Most Pieces'], myScores, opp);
    expect(r.myOutcome).toBe('NO Victory!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });

  it('Most Material: opponent ahead by 1 → I lose, they win', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 6 });
    const r = showVictories(['Most Material'], myScores, opp);
    expect(r.myOutcome).toBe('NO Victory!');
    expect(r.theirOutcome).toBe('VICTORY!');
  });
});

// ─── Score accumulation / state tracking ──────────────────────────────────────

describe('score accumulation tracking', () => {
  it('starting state: all zeros', () => {
    const scores = freshScores();
    expect(scores.vcKing).toBe(false);
    expect(scores.vcChecks).toBe(0);
    expect(scores.vcMaterial).toBe(0);
    expect(scores.vcPieces).toBe(0);
  });

  it('non-capture, non-check move leaves scores at 0 (no scoring moves made)', () => {
    const scores = freshScores();
    checkScores({ color: 'w' }, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    checkScores({ color: 'b' }, scores, mockGame(false), pieceCapabilitiesDefault, false, vi.fn());
    expect(scores).toEqual(freshScores());
  });

  it('checkScoresPass never touches vcKing, vcMaterial, or vcPieces', () => {
    const scores: ScoreState = { vcKing: true, vcChecks: 1, vcMaterial: 7, vcPieces: 2 };
    checkScoresPass(scores, mockGame(true));
    expect(scores.vcKing).toBe(true);
    expect(scores.vcMaterial).toBe(7);
    expect(scores.vcPieces).toBe(2);
    expect(scores.vcChecks).toBe(2);
  });

  it('checkScores mutates the passed-in scores object (not a copy)', () => {
    const scores = freshScores();
    const ref = scores;
    checkScores(
      { color: 'w', captured: 'p' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(ref).toBe(scores);
    expect(scores.vcPieces).toBe(1);
  });

  it('checkScores does not crash on capture with empty captured string (no capture)', () => {
    // move.captured falsy → capture branch skipped entirely
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: '' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcPieces).toBe(0);
    expect(scores.vcMaterial).toBe(0);
    expect(scores.vcKing).toBe(false);
  });
});

// ─── Turn-limit / game-end evaluation scenarios ───────────────────────────────

describe('turn-limit and game-end evaluation', () => {
  it('end-of-game: I have 2 checks, they have 3 → they win Three Check, I do not (under-threshold loss)', () => {
    const myScores: ScoreState = { ...freshScores(), vcChecks: 2 };
    const opp = oppScores({ Condition: 'Three Check', THREECHECK: 3 });
    const r = showVictories(['Three Check'], myScores, opp);
    expect(r.myOutcome).toBe('NO Victory!');
    expect(r.theirOutcome).toBe('VICTORY!');
  });

  it('end-of-game (max-turns reached) with realistic score state — Most Material winner determined', () => {
    // Simulate a full game's worth of captures
    const myScores = freshScores();
    // I captured: 2 pawns + 1 knight + 1 bishop = 1+1+3+3 = 8
    checkScores(
      { color: 'w', captured: 'p' },
      myScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'p' },
      myScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'n' },
      myScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    checkScores(
      { color: 'w', captured: 'b' },
      myScores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(myScores.vcMaterial).toBe(8);
    expect(myScores.vcPieces).toBe(4);

    // Opponent captured: 1 pawn + 1 rook = 1+5 = 6
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 6, PIECES: 2 });
    const r = showVictories(['Most Material'], myScores, opp);
    expect(r.myOutcome).toBe('VICTORY!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });

  it('end-of-game with zero captures by either side → both NO Victory under Most Material', () => {
    const r = showVictories(
      ['Most Material'],
      freshScores(),
      oppScores({ Condition: 'Most Material' })
    );
    expect(r.myOutcome).toBe('NO Victory!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });

  it('end-of-game with one-sided capture (I made all captures) → I win Most Pieces', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 4 };
    const r = showVictories(
      ['Most Pieces'],
      myScores,
      oppScores({ Condition: 'Most Pieces', PIECES: 0 })
    );
    expect(r.myOutcome).toBe('VICTORY!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });
});

// ─── F5: Most Pieces VC — opponent losing produces theirOutcome 'NO Victory!' ─

describe('showVictories — Most Pieces VC opponent loss', () => {
  it('Most Pieces VC: I have 5 pieces, opponent has 2 → theirOutcome is "NO Victory!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 2 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('Most Pieces VC: opponent has 0 pieces, I have 1 → theirOutcome is "NO Victory!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 1 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 0 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.theirOutcome).toBe('NO Victory!');
  });
});

// ─── showVictories: Most Pieces and Most Material — mutation hardening ────────
//
// These cases guard against mutations that flip strict > to >= (which would
// make ties produce victories). They also verify the tie semantic propagates
// symmetrically to theirOutcome.

describe('showVictories — Most Pieces and Most Material mutation hardening', () => {
  // Most Pieces tie — both sides

  it('Most Pieces tie (myPieces=5, oppPieces=5) → myOutcome "NO Victory!" (tie gives neither side victory)', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 5 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('Most Pieces tie (myPieces=5, oppPieces=5) → theirOutcome "NO Victory!" (symmetric)', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 5 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  // Most Pieces winner by 1 — guards against >= mutation on the opponent branch

  it('Most Pieces: myPieces=6, oppPieces=5 → myOutcome "VICTORY!" (I win strictly)', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 6 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 5 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Pieces: myPieces=6, oppPieces=5 → theirOutcome "NO Victory!" (opponent does not win)', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 6 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 5 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('Most Pieces: myPieces=5, oppPieces=6 → myOutcome "NO Victory!", theirOutcome "VICTORY!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcPieces: 5 };
    const opp = oppScores({ Condition: 'Most Pieces', PIECES: 6 });
    const result = showVictories(['Most Pieces'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  // Most Material tie — both sides

  it('Most Material tie (myMaterial=5, oppMaterial=5) → myOutcome "NO Victory!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('Most Material tie (myMaterial=5, oppMaterial=5) → theirOutcome "NO Victory!" (symmetric)', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  // Most Material winner by 1 — guards against >= mutation

  it('Most Material: myMaterial=6, oppMaterial=5 → myOutcome "VICTORY!" (I win strictly)', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 6 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Material: myMaterial=6, oppMaterial=5 → theirOutcome "NO Victory!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 6 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 5 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('Most Material: myMaterial=5, oppMaterial=6 → myOutcome "NO Victory!", theirOutcome "VICTORY!"', () => {
    const myScores: ScoreState = { ...freshScores(), vcMaterial: 5 };
    const opp = oppScores({ Condition: 'Most Material', MATERIAL: 6 });
    const result = showVictories(['Most Material'], myScores, opp);
    expect(result.myOutcome).toBe('NO Victory!');
    expect(result.theirOutcome).toBe('VICTORY!');
  });
});

// ─── showVictories: default branch coverage ──────────────────────────────────

describe('showVictories default branch (runtime socket guard)', () => {
  it('default branch — unknown myVC string returns myOutcome "NO Victory!" (runtime socket guard)', () => {
    const unknownVC = 'Fog of War' as VictoryCondition;
    const result = showVictories([unknownVC], freshScores(), oppScores());
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('default branch — unknown oppScores.Condition returns theirOutcome "NO Victory!" (runtime socket guard)', () => {
    const unknownCondition = 'Fog of War' as VictoryCondition;
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: unknownCondition })
    );
    expect(result.theirOutcome).toBe('NO Victory!');
  });
});

// ─── checkScores with missing cPiece in capabilities ─────────────────────────

describe('checkScores — cPiece not in capabilities', () => {
  it('captured rook when R is missing from caps → logs warning and skips material (null guard)', () => {
    // black captures white rook → cPiece = 'R' → null guard logs warning, skips material update
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const partialCaps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    delete (partialCaps as Record<string, unknown>).R;
    const scores = freshScores();
    checkScores(
      { color: 'b' as const, captured: 'r' },
      scores,
      mockGame(false),
      partialCaps,
      false,
      vi.fn()
    );
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("'R'"));
    expect(scores.vcPieces).toBe(1);
    expect(scores.vcMaterial).toBe(0);
    warnSpy.mockRestore();
  });
});

// ─── dualKingCapture with non-king capture ────────────────────────────────────

describe('dualKingCapture=true with non-king capture', () => {
  it('capturing a rook with dualKingCapture=true does NOT call onForceEnd', () => {
    const scores = freshScores();
    const onForceEnd = vi.fn();
    checkScores(
      { color: 'w' as const, captured: 'r' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      true,
      onForceEnd
    );
    expect(onForceEnd).not.toHaveBeenCalled();
    expect(scores.vcKing).toBe(false);
  });

  it('capturing a queen with dualKingCapture=true does NOT call onForceEnd', () => {
    const scores = freshScores();
    const onForceEnd = vi.fn();
    checkScores(
      { color: 'b' as const, captured: 'q' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      true,
      onForceEnd
    );
    expect(onForceEnd).not.toHaveBeenCalled();
    expect(scores.vcKing).toBe(false);
  });
});

// ─── showVictories Three Check over-boundary ─────────────────────────────────

describe('showVictories — Three Check over-boundary (vcChecks=4)', () => {
  it('myVC="Three Check", myScores.vcChecks=4 (>= 3) → myOutcome is "VICTORY!"', () => {
    const myScores: ScoreState = { vcKing: false, vcChecks: 4, vcMaterial: 0, vcPieces: 0 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check', THREECHECK: 0 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('opponent THREECHECK=4 → theirOutcome is "VICTORY!"', () => {
    const result = showVictories(
      ['Three Check'],
      freshScores(),
      oppScores({ Condition: 'Three Check', THREECHECK: 4 })
    );
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('vcChecks=2 (< 3) → myOutcome is NOT "VICTORY!" (boundary below threshold)', () => {
    const myScores: ScoreState = { vcKing: false, vcChecks: 2, vcMaterial: 0, vcPieces: 0 };
    const result = showVictories(
      ['Three Check'],
      myScores,
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).not.toBe('VICTORY!');
  });
});

// ─── pieceCapabilitiesDefault black/white symmetry ───────────────────────────

describe('pieceCapabilitiesDefault — black and white piece symmetry', () => {
  const pairs = [
    ['P', 'p'],
    ['N', 'n'],
    ['B', 'b'],
    ['R', 'r'],
    ['Q', 'q'],
    ['K', 'k'],
  ] as const;

  for (const [white, black] of pairs) {
    it(`${white}/${black}: value matches`, () => {
      expect(pieceCapabilitiesDefault[black].value).toBe(pieceCapabilitiesDefault[white].value);
    });
    it(`${white}/${black}: viewRange matches`, () => {
      expect(pieceCapabilitiesDefault[black].viewRange).toBe(
        pieceCapabilitiesDefault[white].viewRange
      );
    });
    it(`${white}/${black}: friction matches`, () => {
      expect(pieceCapabilitiesDefault[black].friction).toBe(
        pieceCapabilitiesDefault[white].friction
      );
    });
  }
});

// ─── Mutation-killing tests (session 12) ─────────────────────────────────────
// These tests target surviving mutations identified in the adversarial review.

// Three Check >= 3 boundary: test vcChecks=2 (below), =3 (exact), =4 (above) for BOTH
// my branch and their branch, ensuring the boundary operators are locked.
describe('showVictories — Three Check boundary operators (session 12 mutation guards)', () => {
  // My branch: vcChecks >= 3
  it('my Three Check: vcChecks=2 (boundary-minus-1) → NO Victory! (guards >= mutation)', () => {
    // If >= were mutated to >, vcChecks=3 would still pass but this is the below-boundary check.
    // If >= were mutated to ===, vcChecks=4 would fail — see test below.
    const result = showVictories(
      ['Three Check'],
      { vcKing: false, vcChecks: 2, vcMaterial: 0, vcPieces: 0 },
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('my Three Check: vcChecks=3 (exact boundary) → VICTORY! (primary boundary test)', () => {
    const result = showVictories(
      ['Three Check'],
      { vcKing: false, vcChecks: 3, vcMaterial: 0, vcPieces: 0 },
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('my Three Check: vcChecks=4 (boundary+1) → VICTORY! (guards === mutation)', () => {
    // If >= were mutated to ===, vcChecks=4 would return NO Victory!.
    const result = showVictories(
      ['Three Check'],
      { vcKing: false, vcChecks: 4, vcMaterial: 0, vcPieces: 0 },
      oppScores({ Condition: 'Three Check' })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  // Their branch: THREECHECK >= 3
  it('their Three Check: THREECHECK=2 (boundary-minus-1) → theirOutcome NO Victory!', () => {
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'Three Check', THREECHECK: 2 })
    );
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('their Three Check: THREECHECK=3 (exact boundary) → theirOutcome VICTORY!', () => {
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'Three Check', THREECHECK: 3 })
    );
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('their Three Check: THREECHECK=4 (boundary+1) → theirOutcome VICTORY! (guards === mutation)', () => {
    const result = showVictories(
      ['King Capture'],
      freshScores(),
      oppScores({ Condition: 'Three Check', THREECHECK: 4 })
    );
    expect(result.theirOutcome).toBe('VICTORY!');
  });
});

// Most Material and Most Pieces: strict > boundary.
// Both my and their branches use > (not >=). Tie is NO Victory for both.
// Win-by-1 is VICTORY. Loss-by-1 is NO Victory.
describe('showVictories — Most Material/Pieces strict > boundary (session 12 mutation guards)', () => {
  it('Most Material: myMaterial=5, oppMaterial=4 (win by 1) → my VICTORY (guards >= mutation)', () => {
    const result = showVictories(
      ['Most Material'],
      { vcKing: false, vcChecks: 0, vcMaterial: 5, vcPieces: 0 },
      oppScores({ Condition: 'Most Material', MATERIAL: 4 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Material: myMaterial=4, oppMaterial=5 (loss by 1) → my NO Victory', () => {
    const result = showVictories(
      ['Most Material'],
      { vcKing: false, vcChecks: 0, vcMaterial: 4, vcPieces: 0 },
      oppScores({ Condition: 'Most Material', MATERIAL: 5 })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('Most Material: their MATERIAL=5, myMaterial=4 (their win by 1) → their VICTORY', () => {
    const result = showVictories(
      ['Most Material'],
      { vcKing: false, vcChecks: 0, vcMaterial: 4, vcPieces: 0 },
      oppScores({ Condition: 'Most Material', MATERIAL: 5 })
    );
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('Most Material: their MATERIAL=4, myMaterial=5 (their loss by 1) → their NO Victory', () => {
    const result = showVictories(
      ['Most Material'],
      { vcKing: false, vcChecks: 0, vcMaterial: 5, vcPieces: 0 },
      oppScores({ Condition: 'Most Material', MATERIAL: 4 })
    );
    expect(result.theirOutcome).toBe('NO Victory!');
  });

  it('Most Pieces: myPieces=4, oppPieces=3 (win by 1) → my VICTORY (guards >= mutation)', () => {
    const result = showVictories(
      ['Most Pieces'],
      { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 4 },
      oppScores({ Condition: 'Most Pieces', PIECES: 3 })
    );
    expect(result.myOutcome).toBe('VICTORY!');
  });

  it('Most Pieces: myPieces=3, oppPieces=4 (loss by 1) → my NO Victory', () => {
    const result = showVictories(
      ['Most Pieces'],
      { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 3 },
      oppScores({ Condition: 'Most Pieces', PIECES: 4 })
    );
    expect(result.myOutcome).toBe('NO Victory!');
  });

  it('Most Pieces: their PIECES=4, myPieces=3 (their win by 1) → their VICTORY', () => {
    const result = showVictories(
      ['Most Pieces'],
      { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 3 },
      oppScores({ Condition: 'Most Pieces', PIECES: 4 })
    );
    expect(result.theirOutcome).toBe('VICTORY!');
  });

  it('Most Pieces: their PIECES=3, myPieces=4 (their loss by 1) → their NO Victory', () => {
    const result = showVictories(
      ['Most Pieces'],
      { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 4 },
      oppScores({ Condition: 'Most Pieces', PIECES: 3 })
    );
    expect(result.theirOutcome).toBe('NO Victory!');
  });
});

// checkScores color-mapping: white captures lowercase from chess.js; black captures uppercase.
// The key lookup cPiece for white: move.captured.toLowerCase() → 'r'.
// The key lookup cPiece for black: move.captured.toUpperCase() → 'R'.
// Mutation killing: verify both branches produce the correct material values.
describe('checkScores — color-mapping mutation guards (session 12)', () => {
  it('white captures (color=w): move.captured stays lowercase → looks up "p" (not "P")', () => {
    // chess.js always gives captured in lowercase. White: cPiece = captured.toLowerCase() = 'p'.
    // pieceCapabilitiesDefault['p'].value = 1.
    // If mutated to toUpperCase(), would look up 'P' — same value (1) for symmetric caps.
    // Use asymmetric custom caps to catch it.
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      p: { ...pieceCapabilitiesDefault.p, value: 7 }, // lowercase 'p' = 7
      P: { ...pieceCapabilitiesDefault.P, value: 11 }, // uppercase 'P' = 11
    };
    const scores = freshScores();
    checkScores({ color: 'w', captured: 'p' }, scores, mockGame(false), customCaps, false, vi.fn());
    // white captures: cPiece = 'p'.toLowerCase() = 'p'; value=7
    expect(scores.vcMaterial).toBe(7);
  });

  it('black captures (color=b): move.captured becomes uppercase → looks up "R" (not "r")', () => {
    // chess.js gives captured in lowercase even for black captures.
    // Black: cPiece = captured.toUpperCase() = 'R'. pieceCapabilitiesDefault['R'].value = 5.
    // Use asymmetric custom caps:
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      r: { ...pieceCapabilitiesDefault.r, value: 3 }, // lowercase 'r' = 3
      R: { ...pieceCapabilitiesDefault.R, value: 11 }, // uppercase 'R' = 11
    };
    const scores = freshScores();
    checkScores({ color: 'b', captured: 'r' }, scores, mockGame(false), customCaps, false, vi.fn());
    // black captures: cPiece = 'r'.toUpperCase() = 'R'; value=11
    expect(scores.vcMaterial).toBe(11);
  });

  it('king-captured color mapping: white captures black king (color=w, captured="k") → cPiece="k"', () => {
    // color=w: cPiece = 'k'.toLowerCase() = 'k'; pieceCapabilitiesDefault['k'].value=2.
    const scores = freshScores();
    checkScores(
      { color: 'w', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcMaterial).toBe(2); // 'k'.value = 2
    expect(scores.vcKing).toBe(true);
  });

  it('king-captured color mapping: black captures white king (color=b, captured="k") → cPiece="K"', () => {
    // color=b: cPiece = 'k'.toUpperCase() = 'K'; pieceCapabilitiesDefault['K'].value=2.
    const scores = freshScores();
    checkScores(
      { color: 'b', captured: 'k' },
      scores,
      mockGame(false),
      pieceCapabilitiesDefault,
      false,
      vi.fn()
    );
    expect(scores.vcMaterial).toBe(2); // 'K'.value = 2
    expect(scores.vcKing).toBe(true);
  });
});

// ─── Multi-VC (A2) — all-required win rule ────────────────────────────────────

describe('showVictories — multi-VC all-required rule', () => {
  it('single VC [King Capture], met → TOTAL VICTORY (backward compat)', () => {
    const r = showVictories(['King Capture'], { ...freshScores(), vcKing: true }, oppScores());
    expect(r.myOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('2-VC [King Capture, Three Check], both met → TOTAL VICTORY', () => {
    const my: ScoreState = { ...freshScores(), vcKing: true, vcChecks: 3 };
    const r = showVictories(['King Capture', 'Three Check'], my, oppScores({ THREECHECK: 0 }));
    expect(r.myOutcome).toBe('TOTAL VICTORY!!!');
  });

  it('2-VC [King Capture, Three Check], KC met but not Three Check → NO Victory', () => {
    const my: ScoreState = { ...freshScores(), vcKing: true, vcChecks: 2 };
    const r = showVictories(['King Capture', 'Three Check'], my, oppScores());
    expect(r.myOutcome).toBe('NO Victory!');
  });

  it('2-VC [Three Check, Most Material], both met → VICTORY (no KC → not TOTAL)', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3, vcMaterial: 10 };
    const r = showVictories(['Three Check', 'Most Material'], my, oppScores({ MATERIAL: 5 }));
    expect(r.myOutcome).toBe('VICTORY!');
  });

  it('2-VC [Three Check, Most Material], Three Check met but material tied → NO Victory', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3, vcMaterial: 5 };
    const r = showVictories(['Three Check', 'Most Material'], my, oppScores({ MATERIAL: 5 }));
    expect(r.myOutcome).toBe('NO Victory!');
  });

  it('3-VC all met → VICTORY', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3, vcMaterial: 10, vcPieces: 4 };
    const r = showVictories(
      ['Three Check', 'Most Material', 'Most Pieces'],
      my,
      oppScores({ MATERIAL: 5, PIECES: 2 })
    );
    expect(r.myOutcome).toBe('VICTORY!');
  });

  it('3-VC [KC, TC, MM], KC and MM met but not TC → NO Victory', () => {
    const my: ScoreState = { ...freshScores(), vcKing: true, vcChecks: 2, vcMaterial: 10 };
    const r = showVictories(
      ['King Capture', 'Three Check', 'Most Material'],
      my,
      oppScores({ MATERIAL: 5 })
    );
    expect(r.myOutcome).toBe('NO Victory!');
  });

  it('VC sharing: both players hold Most Material VC; I win strictly', () => {
    const my: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const r = showVictories(
      ['Most Material'],
      my,
      oppScores({ Condition: 'Most Material', MATERIAL: 5 })
    );
    expect(r.myOutcome).toBe('VICTORY!');
    expect(r.theirOutcome).toBe('NO Victory!');
  });

  it('VC sharing: both hold Three Check, both reach 3 → both VICTORY', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3 };
    const r = showVictories(
      ['Three Check'],
      my,
      oppScores({ Condition: 'Three Check', THREECHECK: 3 })
    );
    expect(r.myOutcome).toBe('VICTORY!');
    expect(r.theirOutcome).toBe('VICTORY!');
  });

  it('empty VC array → NO Victory (no conditions to meet)', () => {
    const r = showVictories(
      [],
      { ...freshScores(), vcKing: true, vcChecks: 5, vcMaterial: 99 },
      oppScores()
    );
    expect(r.myOutcome).toBe('NO Victory!');
  });
});

// ─── checkAllVCs ──────────────────────────────────────────────────────────────

describe('checkAllVCs', () => {
  it('single VC met → [{ vc, met: true }]', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3 };
    const result = checkAllVCs(['Three Check'], my, null);
    expect(result).toEqual([{ vc: 'Three Check', met: true }]);
  });

  it('single VC not met → [{ vc, met: false }]', () => {
    const result = checkAllVCs(['Three Check'], freshScores(), null);
    expect(result).toEqual([{ vc: 'Three Check', met: false }]);
  });

  it('2-VC: first met, second not → mixed results', () => {
    const my: ScoreState = { ...freshScores(), vcKing: true, vcChecks: 2 };
    const result = checkAllVCs(['King Capture', 'Three Check'], my, null);
    expect(result[0]).toEqual({ vc: 'King Capture', met: true });
    expect(result[1]).toEqual({ vc: 'Three Check', met: false });
  });

  it('Most Material with null oppScores → met: false (comparative VC requires opponent data)', () => {
    const my: ScoreState = { ...freshScores(), vcMaterial: 99 };
    const result = checkAllVCs(['Most Material'], my, null);
    expect(result[0].met).toBe(false);
  });

  it('Most Material with oppScores: I win → met: true', () => {
    const my: ScoreState = { ...freshScores(), vcMaterial: 10 };
    const result = checkAllVCs(['Most Material'], my, oppScores({ MATERIAL: 5 }));
    expect(result[0].met).toBe(true);
  });

  it('empty VC array → empty result', () => {
    const result = checkAllVCs([], freshScores(), null);
    expect(result).toEqual([]);
  });

  it('preserves VC order in result', () => {
    const my: ScoreState = { ...freshScores(), vcChecks: 3, vcMaterial: 10 };
    const result = checkAllVCs(
      ['Three Check', 'Most Material', 'King Capture'],
      my,
      oppScores({ MATERIAL: 5 })
    );
    expect(result.map((r) => r.vc)).toEqual(['Three Check', 'Most Material', 'King Capture']);
  });
});
