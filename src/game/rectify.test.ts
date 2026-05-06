import { describe, it, expect, vi } from 'vitest';
import {
  relaxIllegalPawnMove,
  relaxIllegalHorizontalMove,
  relaxIllegalVerticalMove,
  relaxIllegalDiagonalMove,
  rectifyIllegalMoves,
} from './rectify';

// ─── mock helpers ─────────────────────────────────────────────────────────────

function mockGame(
  pieces: Record<string, { type: string; color: string }>,
  legalMoves: Set<string>,
) {
  return {
    get: (sq: string) => pieces[sq] ?? null,
    move: vi.fn((spec: { from: string; to: string }) =>
      legalMoves.has(spec.to) ? { from: spec.from, to: spec.to } : null,
    ),
  };
}

function noopExecute() {}

// ─── relaxIllegalPawnMove ─────────────────────────────────────────────────────

describe('relaxIllegalPawnMove', () => {
  // White pawn: e2→e4. sourceIdx=[6,4], targetIdx=[4,4].
  // targetIdx[0](4) > sourceIdx[0](6) is false → newTRowIdx = 6-1 = 5 → e3.

  it('white pawn e2→e4, blocker at e4 only: game.move called with {from:e2, to:e3} (no promotion — mid-board), executeMove called', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'r', color: 'b' } },
      new Set(['e3']),
    );
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    // e3 is rank 3 — not a promotion rank, so no promotion field
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(execute).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(result).toBe(false);
  });

  it('white pawn e2→e4, blocker at e3: game.move({from:e2,to:e3}) returns null → snapback (true)', () => {
    // newTarget = e3, game.move returns null because e3 is not in legalMoves
    const execute = vi.fn();
    const game = mockGame(
      { e3: { type: 'r', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('black pawn d7→d5, blocker at d5 only: newTarget=d6, game.move succeeds → executeMove called', () => {
    // d7=[1,3], d5=[3,3]. targetIdx[0](3) > sourceIdx[0](1) → newTRowIdx = 1+1 = 2 → d6
    const execute = vi.fn();
    const game = mockGame(
      { d5: { type: 'r', color: 'w' } },
      new Set(['d6']),
    );
    const result = relaxIllegalPawnMove('d7', 'd5', game, execute);
    // d6 is rank 6 — not a promotion rank, so no promotion field
    expect(game.move).toHaveBeenCalledWith({ from: 'd7', to: 'd6' });
    expect(execute).toHaveBeenCalledWith({ from: 'd7', to: 'd6' });
    expect(result).toBe(false);
  });

  it('black pawn d7→d5, blocker at d6: game.move returns null → snapback', () => {
    const execute = vi.fn();
    const game = mockGame(
      { d6: { type: 'r', color: 'w' } },
      new Set<string>(),
    );
    const result = relaxIllegalPawnMove('d7', 'd5', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'd7', to: 'd6' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('white pawn b7→b8, blocker cleared: game.move called with promotion:q (back rank)', () => {
    // newTarget = b8 (rank 8) — promotion must be passed
    const execute = vi.fn();
    const game = mockGame({}, new Set(['b8']));
    const result = relaxIllegalPawnMove('b7', 'b8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b7', to: 'b8', promotion: 'q' });
    expect(result).toBe(false);
  });

  it('black pawn c2→c1, blocker cleared: game.move called with promotion:q (back rank)', () => {
    // newTarget = c1 (rank 1) — promotion must be passed
    const execute = vi.fn();
    const game = mockGame({}, new Set(['c1']));
    const result = relaxIllegalPawnMove('c2', 'c1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'c2', to: 'c1', promotion: 'q' });
    expect(result).toBe(false);
  });

  it('returns false when executeMove is called (move succeeded)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e3']));
    // No blocker, but newTarget = e3 is legal
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(result).toBe(false);
  });

  it('returns true when game.move returns null (snapback)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── relaxIllegalHorizontalMove ───────────────────────────────────────────────

describe('relaxIllegalHorizontalMove', () => {
  // Grid row for rank 4: row=4. a4=[4,0], h4=[4,7].
  // a4→h4: step=+1. Walk: b4,c4,d4,e4...
  // h4→a4: step=-1. Walk: g4,f4,e4,d4...

  it('rook a4→h4, blocker at e4: backs up to d4, game.move called with {from:a4, to:d4}', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'r', color: 'b' } },
      new Set(['d4']),
    );
    relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
  });

  it('rook h4→a4, blocker at d4: backs up to e4, game.move called with {from:h4, to:e4}', () => {
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'r', color: 'w' } },
      new Set(['e4']),
    );
    relaxIllegalHorizontalMove('h4', 'a4', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h4', to: 'e4' });
    expect(execute).toHaveBeenCalledWith({ from: 'h4', to: 'e4' });
  });

  it('rook a4→h4, blocker immediately at b4: backup is a4 = source → self-move guard fires, return true without calling game.move', () => {
    const execute = vi.fn();
    const game = mockGame(
      { b4: { type: 'r', color: 'b' } },
      new Set(['a4']),
    );
    const result = relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('rook a4→h4, path clear (no blocker): returns true (anomalous — stopper exits loop)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute);
    expect(result).toBe(true);
  });

  it('executeMove called with the move object when game.move succeeds', () => {
    const execute = vi.fn();
    const game = mockGame(
      { c4: { type: 'p', color: 'b' } },
      new Set(['b4']),
    );
    const result = relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute);
    expect(execute).toHaveBeenCalledWith({ from: 'a4', to: 'b4' });
    expect(result).toBe(false);
  });
});

// ─── relaxIllegalVerticalMove ─────────────────────────────────────────────────

describe('relaxIllegalVerticalMove', () => {
  // e1=[7,4], e8=[0,4].
  // e1→e8: step based on targetIdx[0](0) > sourceIdx[0](7)? No → step=-1 (decreasing row = increasing rank)
  // Wait: step = targetIdx[0] > sourceIdx[0] ? 1 : -1
  // e1→e8: targetIdx[0]=0, sourceIdx[0]=7. 0 > 7 is false → step=-1.
  // Walk starts: newRow = 7 + (-1) = 6 → e2, 5→e3, 4→e4, 3→e5...
  // Blocker at e5=[3,4]: backs up to row 4 → e4.

  it('rook e1→e8, blocker at e5: backs up to e4, game.move called with {from:e1, to:e4}', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'r', color: 'b' } },
      new Set(['e4']),
    );
    relaxIllegalVerticalMove('e1', 'e8', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(execute).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
  });

  it('rook e8→e1, blocker at e4: backs up to e5, game.move called with {from:e8, to:e5}', () => {
    // e8=[0,4], e1=[7,4]. targetIdx[0]=7 > sourceIdx[0]=0 → step=+1.
    // Walk: row=1→e7, 2→e6, 3→e5, 4→e4. Blocker at e4=[4,4].
    // Back: row = 4-1 = 3 → e5.
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'r', color: 'w' } },
      new Set(['e5']),
    );
    relaxIllegalVerticalMove('e8', 'e1', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e8', to: 'e5' });
    expect(execute).toHaveBeenCalledWith({ from: 'e8', to: 'e5' });
  });

  it('rook e1→e8, blocker immediately at e2: backup to e1 = source → self-move guard fires, return true', () => {
    // step=-1, first newRow=6 → e2. Blocker there. backRow=6-(-1)=7 → e1 = source.
    const execute = vi.fn();
    const game = mockGame(
      { e2: { type: 'r', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalVerticalMove('e1', 'e8', 'r', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('path clear: returns true (anomalous)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalVerticalMove('e1', 'e8', 'r', game, execute);
    expect(result).toBe(true);
  });
});

// ─── relaxIllegalDiagonalMove ─────────────────────────────────────────────────

describe('relaxIllegalDiagonalMove', () => {
  // Grid coords:
  //   a1=[7,0], b2=[6,1], c3=[5,2], d4=[4,3], e5=[3,4], f6=[2,5], g7=[1,6], h8=[0,7]
  //   a8=[0,0], b7=[1,1], c6=[2,2], d5=[3,3], e4=[4,4], f3=[5,5], g2=[6,6], h1=[7,7]
  //
  // 'ur' direction: rowStep=-1, colStep=+1 (moves a1→h8 diagonal)
  // 'dr' direction: rowStep=+1, colStep=+1 (moves a8→h1 diagonal)

  it('bishop a1→h8 direction (ur), blocker at d4: backs up to c3, game.move called with {from:a1, to:c3}', () => {
    // ur: rowStep=-1, colStep=+1. a1=[7,0].
    // Walk: [6,1]=b2, [5,2]=c3, [4,3]=d4. Blocker at d4.
    // Back: row=4-(-1)=5, col=3-(+1)=2 → [5,2]=c3.
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'b', color: 'b' } },
      new Set(['c3']),
    );
    relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
  });

  it('bishop a8→h1 direction (dr), blocker at e4: backs up to d5, game.move called with {from:a8, to:d5}', () => {
    // dr: rowStep=+1, colStep=+1. a8=[0,0].
    // Walk: [1,1]=b7, [2,2]=c6, [3,3]=d5, [4,4]=e4. Blocker at e4.
    // Back: row=4-1=3, col=4-1=3 → [3,3]=d5.
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'b', color: 'w' } },
      new Set(['d5']),
    );
    relaxIllegalDiagonalMove('a8', 'h1', 'dr', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'd5' });
    expect(execute).toHaveBeenCalledWith({ from: 'a8', to: 'd5' });
  });

  it('diagonal ur, blocker immediately at b2 (first step from a1): backup=a1=source → self-move guard fires, return true', () => {
    // First step from a1=[7,0] with ur: [6,1]=b2. Blocker there.
    // Back: row=6-(-1)=7, col=1-(+1)=0 → [7,0]=a1 = source.
    const execute = vi.fn();
    const game = mockGame(
      { b2: { type: 'r', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('diagonal, path clear: returns true (anomalous)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute);
    expect(result).toBe(true);
  });

  it('executeMove called with move object when game.move succeeds', () => {
    const execute = vi.fn();
    // blocker at d4, legal move to c3
    const game = mockGame(
      { d4: { type: 'n', color: 'b' } },
      new Set(['c3']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute);
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });

  it('"ul" direction (h1→a8): blocker at d5=[3,3], backs up to e4=[4,4]', () => {
    // h1=[7,7], walk ul: g2=[6,6], f3=[5,5], e4=[4,4], d5=[3,3]
    const execute = vi.fn();
    const game = mockGame(
      { d5: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = relaxIllegalDiagonalMove('h1', 'a8', 'ul', 'b', game, execute);
    expect(execute).toHaveBeenCalledWith({ from: 'h1', to: 'e4' });
    expect(result).toBe(false);
  });

  it('"dl" direction (h8→a1): blocker at d4=[4,3], backs up to e5=[3,4]', () => {
    // h8=[0,7], walk dl: g7=[1,6], f6=[2,5], e5=[3,4], d4=[4,3]
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['e5']),
    );
    const result = relaxIllegalDiagonalMove('h8', 'a1', 'dl', 'b', game, execute);
    expect(execute).toHaveBeenCalledWith({ from: 'h8', to: 'e5' });
    expect(result).toBe(false);
  });
});

// ─── rectifyIllegalMoves routing ──────────────────────────────────────────────

describe('rectifyIllegalMoves', () => {
  it('pieceType "k": returns true (snapback) without calling executeMove', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('e1', 'e2', 'k', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('pieceType "n": returns true (snapback) without calling executeMove', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('g1', 'f3', 'n', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('pieceType "p": delegates to pawn relax — white pawn e2→e4, legal e3 available (no promotion for mid-board)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e3']));
    const result = rectifyIllegalMoves('e2', 'e4', 'p', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(result).toBe(false);
  });

  it('pieceType "r", same row: delegates to horizontal relax', () => {
    const execute = vi.fn();
    // a4→h4, blocker at e4, legal d4
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = rectifyIllegalMoves('a4', 'h4', 'r', game, execute);
    // row of a4 and h4 both = 4 (rank 4) → rowDiff=0 → horizontal
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(result).toBe(false);
  });

  it('pieceType "r", same col: delegates to vertical relax', () => {
    const execute = vi.fn();
    // e1→e8, blocker at e5, legal e4
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = rectifyIllegalMoves('e1', 'e8', 'r', game, execute);
    // colDiff=0 → vertical
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(result).toBe(false);
  });

  it('pieceType "b", diagonal move: delegates to diagonal relax with correct direction', () => {
    const execute = vi.fn();
    // a1→h8 (ur direction), blocker at d4
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['c3']),
    );
    const result = rectifyIllegalMoves('a1', 'h8', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });

  it('pieceType "q", same row: delegates to horizontal relax', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = rectifyIllegalMoves('a4', 'h4', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(result).toBe(false);
  });

  it('pieceType "q", same col: delegates to vertical relax', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = rectifyIllegalMoves('e1', 'e8', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(result).toBe(false);
  });

  it('pieceType "q", diagonal: delegates to diagonal relax', () => {
    const execute = vi.fn();
    // a1→h8 (ur), blocker at d4, legal c3
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['c3']),
    );
    const result = rectifyIllegalMoves('a1', 'h8', 'q', game, execute);

    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });

  it('pieceType "r", diagonal move (anomalous): returns true without calling executeMove', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('a1', 'b2', 'r', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});
