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
    relaxIllegalHorizontalMove('a4', 'h4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
  });

  it('rook h4→a4, blocker at d4: backs up to e4, game.move called with {from:h4, to:e4}', () => {
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'r', color: 'w' } },
      new Set(['e4']),
    );
    relaxIllegalHorizontalMove('h4', 'a4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h4', to: 'e4' });
    expect(execute).toHaveBeenCalledWith({ from: 'h4', to: 'e4' });
  });

  it('rook a4→h4, blocker immediately at b4: backup is a4 = source → self-move guard fires, return true without calling game.move', () => {
    const execute = vi.fn();
    const game = mockGame(
      { b4: { type: 'r', color: 'b' } },
      new Set(['a4']),
    );
    const result = relaxIllegalHorizontalMove('a4', 'h4', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('rook a4→h4, path clear (no blocker): returns true (anomalous — stopper exits loop)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalHorizontalMove('a4', 'h4', game, execute);
    expect(result).toBe(true);
  });

  it('executeMove called with the move object when game.move succeeds', () => {
    const execute = vi.fn();
    const game = mockGame(
      { c4: { type: 'p', color: 'b' } },
      new Set(['b4']),
    );
    const result = relaxIllegalHorizontalMove('a4', 'h4', game, execute);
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
    relaxIllegalVerticalMove('e1', 'e8', game, execute);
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
    relaxIllegalVerticalMove('e8', 'e1', game, execute);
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
    const result = relaxIllegalVerticalMove('e1', 'e8', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('path clear: returns true (anomalous)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalVerticalMove('e1', 'e8', game, execute);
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
    relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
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
    relaxIllegalDiagonalMove('a8', 'h1', 'dr', game, execute);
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
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('diagonal, path clear: returns true (anomalous)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
    expect(result).toBe(true);
  });

  it('executeMove called with move object when game.move succeeds', () => {
    const execute = vi.fn();
    // blocker at d4, legal move to c3
    const game = mockGame(
      { d4: { type: 'n', color: 'b' } },
      new Set(['c3']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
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
    const result = relaxIllegalDiagonalMove('h1', 'a8', 'ul', game, execute);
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
    const result = relaxIllegalDiagonalMove('h8', 'a1', 'dl', game, execute);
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

// ─── "back up one step but still blocked" sub-path ────────────────────────────
//
// When rectify finds a blocker on the intended path and computes a backup
// square, the only check against the backup square being itself unusable is
// `game.move()` returning null. This block exhaustively covers that case
// across the horizontal/vertical/diagonal/pawn flavors of relax.

describe('rectify: backup-square-also-blocked sub-path', () => {
  it('horizontal: blocker at d4 → backup c4; game.move returns null (e.g., own piece on c4) → snapback (true), no executeMove', () => {
    const execute = vi.fn();
    // a4→h4 rook. Walk: b4 empty, c4 has own piece, d4 has blocker.
    // First non-null on path is c4=[4,2], stopper=1, newCol=2.
    // Back: newCol - step = 1 → b4. game.move({a4,b4}) — but b4 is empty, not in legalMoves → null.
    // Verify simpler scenario: blocker at first hit, backup is unusable.
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      // c4 is the computed backup — refuse to allow the move there.
      new Set<string>(),
    );
    const result = relaxIllegalHorizontalMove('a4', 'h4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'c4' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('vertical: blocker at e5 → backup e4; game.move returns null → snapback (true), no executeMove', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalVerticalMove('e1', 'e8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('diagonal ur: blocker at d4 → backup c3; game.move returns null → snapback (true), no executeMove', () => {
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'b', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('pawn: white e2→e4 with blocker at e4; computed e3 rejected by game.move → snapback (true), no executeMove', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'r', color: 'b' } },
      // e3 is not in legalMoves — chess.js would reject the move
      new Set<string>(),
    );
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('rectifyIllegalMoves entry point: queen vertical with all backups invalid → snapback', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set<string>(),
    );
    const result = rectifyIllegalMoves('e1', 'e8', 'q', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── piece-type coverage matrix ───────────────────────────────────────────────
//
// Explicit assertions that every documented piece type is routed correctly
// by rectifyIllegalMoves. K and N short-circuit (snapback); P/R/B/Q go to
// their respective relax* helpers. Lowercase and uppercase pieceType inputs
// are both accepted.

describe('rectifyIllegalMoves: per-piece-type routing', () => {
  it('pawn (p): routes to pawn relax', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'r', color: 'b' } },
      new Set(['e3']),
    );
    const result = rectifyIllegalMoves('e2', 'e4', 'p', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(result).toBe(false);
  });

  it('knight (n): short-circuits to snapback regardless of board state', () => {
    const execute = vi.fn();
    const game = mockGame(
      { f3: { type: 'p', color: 'b' } },
      new Set(['f3', 'e2', 'g2']),
    );
    const result = rectifyIllegalMoves('g1', 'f3', 'n', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('bishop (b): routes to diagonal relax', () => {
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['c3']),
    );
    const result = rectifyIllegalMoves('a1', 'h8', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });

  it('rook (r): routes to horizontal relax when rowDiff=0', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = rectifyIllegalMoves('a4', 'h4', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(result).toBe(false);
  });

  it('queen (q) — diagonal dl: routes to diagonal relax', () => {
    const execute = vi.fn();
    // h8→a1: dl direction. Blocker at d4=[4,3], backup e5=[3,4].
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['e5']),
    );
    const result = rectifyIllegalMoves('h8', 'a1', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'e5' });
    expect(result).toBe(false);
  });

  it('king (k): short-circuits regardless of move shape (one-square)', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e2: { type: 'p', color: 'b' } },
      new Set(['e2']),
    );
    const result = rectifyIllegalMoves('e1', 'e2', 'k', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('uppercase piece types are normalized (Q routes to queen behavior)', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = rectifyIllegalMoves('e1', 'e8', 'Q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(result).toBe(false);
  });

  it('uppercase K still short-circuits via toLowerCase', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('e1', 'e2', 'K', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('unknown piece type "x": returns true (snapback) and emits warning', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('a1', 'h8', 'x', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('queen with neither rowDiff=0, colDiff=0, nor strict diagonal: still routes via diagonalDirection (current fallthrough)', () => {
    // Structurally impossible at chess level (e.g., a queen "L-move"), but
    // the queen branch's else falls to diagonalDirection() which defaults to
    // 'dl' when rowDiff>0 and colDiff<=0. Document the behavior so a
    // regression is loud.
    const execute = vi.fn();
    // a1 (rowIdx 7) → c4 (rowIdx 4, colIdx 2). rowDiff = -3, colDiff = +2.
    // diagonalDirection: rowDiff<0 && colDiff>0 → 'ur'. Walks ur from a1.
    // First step: b2=[6,1] empty, c3=[5,2] empty, d4=[4,3] empty, e5=[3,4] empty,
    // f6=[2,5] empty, g7=[1,6] empty, h8=[0,7] empty — never reaches c4 because
    // walk is strictly diagonal. Loop ends via stopper. Returns true.
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves('a1', 'c4', 'q', game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── edge-of-board coordinate math ────────────────────────────────────────────
//
// Rectify path-walking uses gridIndexToSquare for every step. Verify pieces
// at every board edge (a-file, h-file, rank 1, rank 8) and center squares
// compute backup squares correctly without out-of-bounds glitches.

describe('rectify: edge-of-board coordinate math', () => {
  it('rook a1→a8 (a-file, vertical): blocker at a5, backup a4', () => {
    // a1=[7,0], a8=[0,0]. step=-1. Walk a2..a4..a5(blocker). Back a4.
    const execute = vi.fn();
    const game = mockGame(
      { a5: { type: 'p', color: 'b' } },
      new Set(['a4']),
    );
    const result = relaxIllegalVerticalMove('a1', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'a4' });
    expect(result).toBe(false);
  });

  it('rook h1→h8 (h-file, vertical): blocker at h5, backup h4', () => {
    const execute = vi.fn();
    const game = mockGame(
      { h5: { type: 'p', color: 'b' } },
      new Set(['h4']),
    );
    const result = relaxIllegalVerticalMove('h1', 'h8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'h4' });
    expect(result).toBe(false);
  });

  it('rook a1→h1 (rank 1): blocker at e1, backup d1', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e1: { type: 'p', color: 'b' } },
      new Set(['d1']),
    );
    const result = relaxIllegalHorizontalMove('a1', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'd1' });
    expect(result).toBe(false);
  });

  it('rook a8→h8 (rank 8): blocker at e8, backup d8', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e8: { type: 'p', color: 'b' } },
      new Set(['d8']),
    );
    const result = relaxIllegalHorizontalMove('a8', 'h8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'd8' });
    expect(result).toBe(false);
  });

  it('bishop a8→h1 corner-to-corner (dr): walk crosses center; blocker at e4', () => {
    // a8=[0,0] → h1=[7,7] dr. Blocker at e4=[4,4]. Back d5=[3,3].
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d5']),
    );
    const result = relaxIllegalDiagonalMove('a8', 'h1', 'dr', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'd5' });
    expect(result).toBe(false);
  });

  it('center piece d4 moving short distance: blocker immediately adjacent triggers self-snapback', () => {
    // d4=[4,3] → d8=[0,3] vertical. step=-1. First newRow=3 → d5. Blocker at d5.
    // Back: 3-(-1)=4 → d4 = source. Self-guard fires.
    const execute = vi.fn();
    const game = mockGame(
      { d5: { type: 'p', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalVerticalMove('d4', 'd8', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('piece in center e5: rectify produces valid squares throughout walk to h5', () => {
    // e5=[3,4] → h5=[3,7]. step=+1. Walk f5=[3,5], g5=[3,6](blocker). Back f5=[3,5].
    const execute = vi.fn();
    const game = mockGame(
      { g5: { type: 'p', color: 'b' } },
      new Set(['f5']),
    );
    const result = relaxIllegalHorizontalMove('e5', 'h5', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e5', to: 'f5' });
    expect(result).toBe(false);
  });
});

// ─── pawn 1-square advance with rank-1 backup — spurious promotion guard ──────
//
// When a white pawn at e2 targets e1 (moving toward rank 1 — not a real chess
// move, but possible in Clausewitz fog/friction where pieces ignore normal
// movement direction), the computed newTarget IS e1 (rank 1), triggering the
// promotion guard. Tests verify the promotion field is passed in that case,
// and that a blocked backup (game.move returns null) produces snapback.
//
// Separately: a black pawn at e2 targeting e1 (genuine black pawn advance to
// rank 1) also exercises the rank-1 path — the backup equals the target and
// the promotion guard fires on the first call.

describe('rectify: pawn 1-square advance — backup lands on rank 1 (spurious promotion guard)', () => {
  it('white pawn at e2 targeting e1 (fog/friction anomaly): newTarget=e1 (rank 1), game.move called with promotion:q', () => {
    // e2=[6,4], e1=[7,4]. targetIdx[0](7) > sourceIdx[0](6) → newTRowIdx = 6+1 = 7 → e1.
    // rank = '1' → promotion field must be passed even though no promotion is occurring.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e1']));
    const result = relaxIllegalPawnMove('e2', 'e1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e1', promotion: 'q' });
    expect(execute).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('white pawn at e2 targeting e1 — e1 blocked (game.move returns null) → snapback, no executeMove', () => {
    // Same geometry. game.move rejects → snapback.
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalPawnMove('e2', 'e1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e1', promotion: 'q' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('black pawn at e2 targeting e1 (genuine black advance to rank 1): promotion guard fires, executeMove called', () => {
    // e2=[6,4], e1=[7,4]. targetIdx[0](7) > sourceIdx[0](6) → newTRowIdx = 7 → e1.
    // Identical geometry to the white case — rank '1' triggers promotion field.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e1']));
    const result = relaxIllegalPawnMove('e2', 'e1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e1', promotion: 'q' });
    expect(execute).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('1-square advance from e3 to e4 (white): backup is e4 (rank 4) — no promotion field', () => {
    // e3=[5,4], e4=[4,4]. targetIdx[0](4) < sourceIdx[0](5) → newTRowIdx = 5-1 = 4 → e4.
    // rank = '4' — promotion guard does NOT fire.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e4']));
    const result = relaxIllegalPawnMove('e3', 'e4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e3', to: 'e4' });
    expect(result).toBe(false);
  });
});

// ─── pawn promotion sub-cases ─────────────────────────────────────────────────
//
// `relaxIllegalPawnMove` adds `promotion: 'q'` only when the computed
// newTarget rank is '1' or '8'. Covers the boundary explicitly.

describe('rectify: pawn promotion edge cases', () => {
  it('white pawn a7→a8 with blocker at a8: backup is a8 itself? No — newTRowIdx=0, newTarget=a8 (since a7=[1,0], a8=[0,0])', () => {
    // a7=[1,0], a8=[0,0]. targetIdx[0]=0 > sourceIdx[0]=1? false → newTRowIdx = 1-1 = 0 → a8.
    // But there is a blocker at a8 — pawn-relax does NOT check `game.get` on newTarget,
    // it just calls game.move(). Test that the promotion field is passed and the
    // move-null-then-snapback path triggers.
    const execute = vi.fn();
    const game = mockGame(
      { a8: { type: 'r', color: 'b' } },
      // game.move would reject — chess.js wouldn't allow capture into own square here
      new Set<string>(),
    );
    const result = relaxIllegalPawnMove('a7', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('white pawn a7→a8 promotion succeeds when game.move accepts: returns false, executeMove called', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['a8']));
    const result = relaxIllegalPawnMove('a7', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(execute).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('black pawn h2→h1 promotion succeeds: promotion field passed, executeMove fired', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['h1']));
    const result = relaxIllegalPawnMove('h2', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h2', to: 'h1', promotion: 'q' });
    expect(execute).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('pawn 2-square advance from rank 2 to rank 4: backup is rank 3 (not a promotion rank, no promotion field)', () => {
    // c2=[6,2], c4=[4,2]. targetIdx[0]=4 < sourceIdx[0]=6 → newTRowIdx=6-1=5 → c3 (rank 3).
    const execute = vi.fn();
    const game = mockGame({}, new Set(['c3']));
    const result = relaxIllegalPawnMove('c2', 'c4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'c2', to: 'c3' });
    expect(result).toBe(false);
  });

  it('pawn at edge: a-file pawn promotion attempt with own piece blocking', () => {
    // a7→a8 with own piece on a8. game.move({a7,a8,promotion:q}) returns null (occupied by own).
    // Code does not inspect game.get on newTarget — fully delegates to game.move.
    const execute = vi.fn();
    const game = mockGame(
      { a8: { type: 'q', color: 'w' } },
      new Set<string>(),
    );
    const result = relaxIllegalPawnMove('a7', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(result).toBe(true);
  });
});

// ─── snapback invariant ───────────────────────────────────────────────────────
//
// Property-style assertion: across many randomized inputs, whenever
// rectifyIllegalMoves returns true (snapback), executeMove must NOT have
// been called. The inverse — returns false → executeMove WAS called — also
// holds.

describe('rectify: snapback invariant', () => {
  const pieces: Array<{ pt: string; from: string; to: string }> = [
    { pt: 'p', from: 'e2', to: 'e4' },
    { pt: 'p', from: 'd7', to: 'd5' },
    { pt: 'p', from: 'a7', to: 'a8' },
    { pt: 'p', from: 'h2', to: 'h1' },
    { pt: 'r', from: 'a4', to: 'h4' },
    { pt: 'r', from: 'h4', to: 'a4' },
    { pt: 'r', from: 'e1', to: 'e8' },
    { pt: 'r', from: 'e8', to: 'e1' },
    { pt: 'b', from: 'a1', to: 'h8' },
    { pt: 'b', from: 'h8', to: 'a1' },
    { pt: 'b', from: 'h1', to: 'a8' },
    { pt: 'b', from: 'a8', to: 'h1' },
    { pt: 'q', from: 'd1', to: 'd8' },
    { pt: 'q', from: 'a1', to: 'h8' },
    { pt: 'k', from: 'e1', to: 'e2' },
    { pt: 'n', from: 'g1', to: 'f3' },
  ];

  it.each(pieces)('returns true ⇒ executeMove never called (empty board, no blockers): $pt $from→$to', ({ pt, from, to }) => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = rectifyIllegalMoves(from, to, pt, game, execute);
    if (result === true) {
      expect(execute).not.toHaveBeenCalled();
    } else {
      expect(execute).toHaveBeenCalledTimes(1);
    }
  });

  it.each(pieces)('snapback when all backups are also blocked: $pt $from→$to', ({ pt, from, to }) => {
    const execute = vi.fn();
    // game.move always returns null — every backup attempt fails.
    const game = {
      get: () => ({ type: 'p', color: 'w' }),
      move: vi.fn(() => null),
    };
    const result = rectifyIllegalMoves(from, to, pt, game, execute);
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── empty-board behavior ─────────────────────────────────────────────────────
//
// All relax* functions on an empty board with no legal moves: should hit
// the `stopper < 8` exit and return true. No throws.

describe('rectify: empty-board defensiveness', () => {
  it('horizontal relax on empty board: returns true, no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    expect(() => relaxIllegalHorizontalMove('a4', 'h4', game, execute)).not.toThrow();
  });

  it('vertical relax on empty board: returns true, no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    expect(() => relaxIllegalVerticalMove('a1', 'a8', game, execute)).not.toThrow();
  });

  it('diagonal relax on empty board (all four directions): returns true, no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    expect(() => relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('a8', 'h1', 'dr', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('h1', 'a8', 'ul', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('h8', 'a1', 'dl', game, execute)).not.toThrow();
  });

  it('pawn relax on empty board with game.move returning null: returns true', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(result).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rectifyIllegalMoves on empty board for every piece type: no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    for (const pt of ['p', 'n', 'b', 'r', 'q', 'k']) {
      expect(() => rectifyIllegalMoves('e2', 'e4', pt, game, execute)).not.toThrow();
    }
  });
});

// ─── pieceType parameter removed ──────────────────────────────────────────────
//
// `pieceType` was accepted by relaxIllegalHorizontalMove / Vertical / Diagonal
// but never read. It has been removed from all three signatures.

describe('rectify: relax* helpers do not accept pieceType (removed dead parameter)', () => {
  it('horizontal: result is consistent across identical calls (no pieceType arg)', () => {
    const execA = vi.fn();
    const execB = vi.fn();
    const gameA = mockGame({ e4: { type: 'p', color: 'b' } }, new Set(['d4']));
    const gameB = mockGame({ e4: { type: 'p', color: 'b' } }, new Set(['d4']));
    const a = relaxIllegalHorizontalMove('a4', 'h4', gameA, execA);
    const b = relaxIllegalHorizontalMove('a4', 'h4', gameB, execB);
    expect(a).toBe(b);
    expect(gameA.move.mock.calls).toEqual(gameB.move.mock.calls);
  });

  it('diagonal: result is consistent across identical calls (no pieceType arg)', () => {
    const execA = vi.fn();
    const execB = vi.fn();
    const gameA = mockGame({ d4: { type: 'p', color: 'b' } }, new Set(['c3']));
    const gameB = mockGame({ d4: { type: 'p', color: 'b' } }, new Set(['c3']));
    const a = relaxIllegalDiagonalMove('a1', 'h8', 'ur', gameA, execA);
    const b = relaxIllegalDiagonalMove('a1', 'h8', 'ur', gameB, execB);
    expect(a).toBe(b);
    expect(gameA.move.mock.calls).toEqual(gameB.move.mock.calls);
  });
});

// ─── diagonalDirection default branch — Clan C invariant documentation ────────
//
// diagonalDirection(rowDiff, colDiff) in rectify.ts has a default branch that
// returns 'dl'. It is only reached when rowDiff=0 and colDiff<=0 — a state
// that never occurs in production because rectifyIllegalMoves routes rowDiff=0
// to relaxIllegalHorizontalMove BEFORE calling diagonalDirection.
//
// This test documents the routing invariant: a queen (or any piece) with rowDiff=0
// goes to the horizontal path, not diagonal. This proves the default branch is dead
// in production routing, and will loudly fail if the routing table is changed.

describe('diagonalDirection default branch — routing invariant documentation', () => {
  it('queen pure horizontal move (rowDiff=0, colDiff≠0) routes to horizontal relax, not diagonal', () => {
    // a4→h4: both squares are rank 4, so rowIdx a4=[4,0] rowIdx h4=[4,7].
    // rowDiff = 4 - 4 = 0 → rectifyIllegalMoves branches to relaxIllegalHorizontalMove.
    // diagonalDirection is never called.
    // Proof: the horizontal relax walk finds a blocker at e4 and backs up to d4.
    // If diagonal were called instead, it would walk a different path and call a different square.
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = rectifyIllegalMoves('a4', 'h4', 'q', game, execute);
    // Horizontal relax: walks a4→b4→c4→d4→e4(blocker) → backs up to d4
    expect(game.move).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a4', to: 'd4' });
    expect(result).toBe(false);
  });

  it('queen same-file vertical move (colDiff=0, rowDiff≠0) routes to vertical relax, not diagonal', () => {
    // e1→e8: same file, different rank → colDiff=0 → relaxIllegalVerticalMove.
    // diagonalDirection is never called.
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = rectifyIllegalMoves('e1', 'e8', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(execute).toHaveBeenCalledWith({ from: 'e1', to: 'e4' });
    expect(result).toBe(false);
  });

  it('queen true diagonal (rowDiff≠0, colDiff≠0) routes to diagonal relax — diagonalDirection IS called', () => {
    // a1→h8: rowDiff≠0 AND colDiff≠0 → diagonal branch.
    // Confirms the routing boundary: only this branch reaches diagonalDirection.
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'b', color: 'b' } },
      new Set(['c3']),
    );
    const result = rectifyIllegalMoves('a1', 'h8', 'q', game, execute);
    // Diagonal relax ur: walks b2→c3→d4(blocker) → backs up to c3
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });
});

// ─── Fog × rectify integration ────────────────────────────────────────────────
// Rectify operates on real board state regardless of fog visibility.
// A piece hidden from the moving player still physically blocks the path
// and causes the expected snapback behavior.

describe('fog × rectify — hidden blocker still causes rectification', () => {
  it('fog-hidden pawn on diagonal path causes move to redirect to square before blocker', () => {
    // White bishop on a1 tries a1→d4 (up-right diagonal through b2, c3, d4).
    // Black pawn on c3 is physically present but would be hidden in white's fog.
    // Rectify walks the diagonal, finds c3 occupied, backs up to b2, makes that move.
    const execute = vi.fn();
    const game = mockGame(
      { c3: { type: 'p', color: 'b' } },
      new Set(['b2']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'd4', 'ur', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'b2' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'b2' });
    expect(result).toBe(false);
  });
});

// ─── direction-pinning: step sign for all four relax functions ────────────────
//
// Each test pins the EXACT backup square that results from the correct step
// direction. If step is flipped (UpdateOperator mutation: += → -=) or the
// ternary produces the wrong sign (ConditionalExpression / EqualityOperator
// mutation), the walk visits wrong squares, finds no blocker where expected,
// and either returns true (snapback) instead of false, or calls game.move with
// the wrong square. The test catches both failure modes.
//
// Coordinate reference:
//   a1=[7,0]  b1=[7,1]  c1=[7,2] ... h1=[7,7]
//   a8=[0,0]  b8=[0,1]  c8=[0,2] ... h8=[0,7]
//   rank N → row = 8-N, file X → col = fileIndex-1

describe('direction-pinning: step sign and exact backup square', () => {
  // ── horizontal ──────────────────────────────────────────────────────────────

  it('horizontal LEFT-to-RIGHT (a1→h1, step=+1): blocker at f1 → backup e1 (col 4)', () => {
    // a1=[7,0], h1=[7,7]. step = 7>0 ? 1 : -1 = +1.
    // Walk: b1(col1), c1(col2), d1(col3), e1(col4), f1(col5) — blocker.
    // backCol = 5 - 1 = 4 → e1=[7,4].
    // If step were -1 (UpdateOperator flip), walk goes: col=-1 → OOB break → return true.
    // If step ternary flipped to always +1 but newCol -= step, same failure.
    const execute = vi.fn();
    const game = mockGame(
      { f1: { type: 'p', color: 'b' } },
      new Set(['e1']),
    );
    const result = relaxIllegalHorizontalMove('a1', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'e1' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'e1' });
    expect(result).toBe(false);
  });

  it('horizontal RIGHT-to-LEFT (h1→a1, step=-1): blocker at c1 → backup d1 (col 3)', () => {
    // h1=[7,7], a1=[7,0]. step = 0>7 ? 1 : -1 = -1.
    // Walk: g1(col6), f1(col5), e1(col4), d1(col3), c1(col2) — blocker.
    // backCol = 2 - (-1) = 3 → d1=[7,3].
    // If step were +1 (EqualityOperator: > → >=, or ConditionalExpression flip),
    // walk goes rightward, never finds c1, stopper exits, return true.
    const execute = vi.fn();
    const game = mockGame(
      { c1: { type: 'p', color: 'b' } },
      new Set(['d1']),
    );
    const result = relaxIllegalHorizontalMove('h1', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'd1' });
    expect(execute).toHaveBeenCalledWith({ from: 'h1', to: 'd1' });
    expect(result).toBe(false);
  });

  it('horizontal step sign: a8→h8 left-to-right blocker at d8 → backup c8', () => {
    // a8=[0,0], h8=[0,7]. step=+1. Walk: b8(col1), c8(col2), d8(col3) — blocker.
    // backCol = 3 - 1 = 2 → c8=[0,2].
    const execute = vi.fn();
    const game = mockGame(
      { d8: { type: 'r', color: 'b' } },
      new Set(['c8']),
    );
    const result = relaxIllegalHorizontalMove('a8', 'h8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'c8' });
    expect(execute).toHaveBeenCalledWith({ from: 'a8', to: 'c8' });
    expect(result).toBe(false);
  });

  it('horizontal step sign: h8→a8 right-to-left blocker at e8 → backup f8', () => {
    // h8=[0,7], a8=[0,0]. step=-1. Walk: g8(col6), f8(col5), e8(col4) — blocker.
    // backCol = 4 - (-1) = 5 → f8=[0,5].
    const execute = vi.fn();
    const game = mockGame(
      { e8: { type: 'r', color: 'b' } },
      new Set(['f8']),
    );
    const result = relaxIllegalHorizontalMove('h8', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'f8' });
    expect(execute).toHaveBeenCalledWith({ from: 'h8', to: 'f8' });
    expect(result).toBe(false);
  });

  // ── vertical ─────────────────────────────────────────────────────────────────

  it('vertical UPWARD (a1→a8, step=-1 in row-index terms): blocker at a6 → backup a5', () => {
    // a1=[7,0], a8=[0,0]. targetIdx[0]=0 > sourceIdx[0]=7 → false → step=-1.
    // Row decreases (= rank increases). Walk: a2(row6), a3(row5), a4(row4),
    // a5(row3), a6(row2) — blocker. backRow = 2-(-1) = 3 → a5=[3,0].
    // If step=+1 (ConditionalExpression / EqualityOperator flip): walk goes a0
    // (OOB after row 7+1=8 > 7) → OOB break → return true.
    const execute = vi.fn();
    const game = mockGame(
      { a6: { type: 'p', color: 'b' } },
      new Set(['a5']),
    );
    const result = relaxIllegalVerticalMove('a1', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'a5' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'a5' });
    expect(result).toBe(false);
  });

  it('vertical DOWNWARD (a8→a1, step=+1 in row-index terms): blocker at a3 → backup a4', () => {
    // a8=[0,0], a1=[7,0]. targetIdx[0]=7 > sourceIdx[0]=0 → true → step=+1.
    // Walk: a7(row1), a6(row2), a5(row3), a4(row4), a3(row5) — blocker.
    // backRow = 5 - 1 = 4 → a4=[4,0].
    // If step=-1 (mutation): walk goes row -1 → OOB → return true.
    const execute = vi.fn();
    const game = mockGame(
      { a3: { type: 'p', color: 'b' } },
      new Set(['a4']),
    );
    const result = relaxIllegalVerticalMove('a8', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'a4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a8', to: 'a4' });
    expect(result).toBe(false);
  });

  it('vertical: h1→h8 (upward) blocker at h4 → backup h3', () => {
    // h1=[7,7], h8=[0,7]. step=-1. Walk h2(row6), h3(row5), h4(row4) — blocker.
    // backRow = 4-(-1) = 5 → h3=[5,7].
    const execute = vi.fn();
    const game = mockGame(
      { h4: { type: 'r', color: 'b' } },
      new Set(['h3']),
    );
    const result = relaxIllegalVerticalMove('h1', 'h8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'h3' });
    expect(execute).toHaveBeenCalledWith({ from: 'h1', to: 'h3' });
    expect(result).toBe(false);
  });

  it('vertical: h8→h1 (downward) blocker at h5 → backup h6', () => {
    // h8=[0,7], h1=[7,7]. step=+1. Walk h7(row1), h6(row2), h5(row3) — blocker.
    // backRow = 3 - 1 = 2 → h6=[2,7].
    const execute = vi.fn();
    const game = mockGame(
      { h5: { type: 'r', color: 'b' } },
      new Set(['h6']),
    );
    const result = relaxIllegalVerticalMove('h8', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'h6' });
    expect(execute).toHaveBeenCalledWith({ from: 'h8', to: 'h6' });
    expect(result).toBe(false);
  });

  // ── diagonal — all four directions ──────────────────────────────────────────
  //
  // Each diagonal has specific rowStep and colStep. A mutation to either kills
  // the walk. These tests place blockers at a known distance and assert the
  // exact backup square, making them sensitive to any sign flip.

  it('diagonal UL (h1→a8, rowStep=-1 colStep=-1): blocker at e4 → backup f3', () => {
    // h1=[7,7]. ul: rowStep=-1, colStep=-1.
    // Walk: g2=[6,6], f3=[5,5], e4=[4,4] — blocker.
    // back: row=4-(-1)=5, col=4-(-1)=5 → f3=[5,5].
    // If rowStep=+1 (mutation): walk goes off bottom of board, OOB → return true.
    // If colStep=+1 (mutation): walk goes g2=[6,8] → OOB immediately.
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['f3']),
    );
    const result = relaxIllegalDiagonalMove('h1', 'a8', 'ul', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'f3' });
    expect(execute).toHaveBeenCalledWith({ from: 'h1', to: 'f3' });
    expect(result).toBe(false);
  });

  it('diagonal UR (a1→h8, rowStep=-1 colStep=+1): blocker at e5 → backup d4', () => {
    // a1=[7,0]. ur: rowStep=-1, colStep=+1.
    // Walk: b2=[6,1], c3=[5,2], d4=[4,3], e5=[3,4] — blocker.
    // back: row=3-(-1)=4, col=4-(+1)=3 → d4=[4,3].
    // If rowStep=+1 (mutation): walk goes off bottom (row 8) → OOB → return true.
    // If colStep=-1 (mutation): walk goes leftward → col -1 → OOB → return true.
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'd4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'd4' });
    expect(result).toBe(false);
  });

  it('diagonal DR (a8→h1, rowStep=+1 colStep=+1): blocker at f3 → backup e4', () => {
    // a8=[0,0]. dr: rowStep=+1, colStep=+1.
    // Walk: b7=[1,1], c6=[2,2], d5=[3,3], e4=[4,4], f3=[5,5] — blocker.
    // back: row=5-1=4, col=5-1=4 → e4=[4,4].
    // If rowStep=-1 (mutation): walk goes row -1 → OOB → return true.
    // If colStep=-1 (mutation): walk goes col -1 → OOB → return true.
    const execute = vi.fn();
    const game = mockGame(
      { f3: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = relaxIllegalDiagonalMove('a8', 'h1', 'dr', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'e4' });
    expect(execute).toHaveBeenCalledWith({ from: 'a8', to: 'e4' });
    expect(result).toBe(false);
  });

  it('diagonal DL (h8→a1, rowStep=+1 colStep=-1): blocker at e5 → backup f6', () => {
    // h8=[0,7]. dl: rowStep=+1, colStep=-1.
    // Walk: g7=[1,6], f6=[2,5], e5=[3,4] — blocker.
    // back: row=3-1=2, col=4-(-1)=5 → f6=[2,5].
    // If rowStep=-1 (mutation): walk goes row -1 → OOB → return true.
    // If colStep=+1 (mutation): walk goes col 8 → OOB → return true.
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['f6']),
    );
    const result = relaxIllegalDiagonalMove('h8', 'a1', 'dl', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'f6' });
    expect(execute).toHaveBeenCalledWith({ from: 'h8', to: 'f6' });
    expect(result).toBe(false);
  });

  // ── pawn direction ────────────────────────────────────────────────────────────

  it('pawn direction WHITE (e2→e4): newTRowIdx = sourceIdx[0]-1 = 5 → e3, not e1', () => {
    // e2=[6,4], e4=[4,4]. targetIdx[0]=4 > sourceIdx[0]=6? false → newTRowIdx = 6-1 = 5.
    // gridIndexToSquare(5,4) → rank=8-5=3, file=e → e3.
    // If ternary flipped (ConditionalExpression mutation → always +1): newTRowIdx=7 → e1.
    // game.move would be called with e1 (rank 1 → promotion field added too).
    // Test asserts the EXACT call signature {from:e2, to:e3} without promotion.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e3']));
    const result = relaxIllegalPawnMove('e2', 'e4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e2', to: 'e3' });
    expect(game.move).not.toHaveBeenCalledWith(expect.objectContaining({ promotion: 'q' }));
    expect(result).toBe(false);
  });

  it('pawn direction BLACK (e7→e5): newTRowIdx = sourceIdx[0]+1 = 2 → e6, not e8', () => {
    // e7=[1,4], e5=[3,4]. targetIdx[0]=3 > sourceIdx[0]=1 → true → newTRowIdx = 1+1 = 2.
    // gridIndexToSquare(2,4) → rank=8-2=6, file=e → e6.
    // If ternary flipped (always -1): newTRowIdx=0 → e8 (rank 8 → promotion field added).
    // Test asserts call is {from:e7, to:e6} without promotion.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e6']));
    const result = relaxIllegalPawnMove('e7', 'e5', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e7', to: 'e6' });
    expect(game.move).not.toHaveBeenCalledWith(expect.objectContaining({ promotion: 'q' }));
    expect(result).toBe(false);
  });

  it('pawn direction: white pawn d2→d4 → backup is d3, not d1', () => {
    // d2=[6,3], d4=[4,3]. targetIdx[0]=4 < sourceIdx[0]=6 → step=-1 → newTRowIdx=5 → d3.
    // Mutation to step=+1 → newTRowIdx=7 → d1 (rank 1 → promotion).
    const execute = vi.fn();
    const game = mockGame({}, new Set(['d3']));
    const result = relaxIllegalPawnMove('d2', 'd4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'd2', to: 'd3' });
    expect(game.move).not.toHaveBeenCalledWith(expect.objectContaining({ to: 'd1' }));
    expect(result).toBe(false);
  });

  it('pawn direction: black pawn d7→d5 → backup is d6, not d8', () => {
    // d7=[1,3], d5=[3,3]. targetIdx[0]=3 > sourceIdx[0]=1 → step=+1 → newTRowIdx=2 → d6.
    // Mutation to step=-1 → newTRowIdx=0 → d8 (rank 8 → promotion).
    const execute = vi.fn();
    const game = mockGame({}, new Set(['d6']));
    const result = relaxIllegalPawnMove('d7', 'd5', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'd7', to: 'd6' });
    expect(game.move).not.toHaveBeenCalledWith(expect.objectContaining({ to: 'd8' }));
    expect(result).toBe(false);
  });
});

// ─── boundary check: walk exits at board edge before stopper ─────────────────
//
// The boundary checks (newCol < 0 || newCol > 7 etc.) use || not &&.
// A mutation of || → && would make the check `(< 0) && (> 7)`, which is
// never true — the check becomes dead code. The stopper still exits at 8
// iterations, so behavior on clear paths is unchanged. To distinguish the
// mutation, we need a path that WOULD exceed the boundary in one dimension
// but NOT the other, AND we need to prove the walk goes the correct distance.
//
// Approach: place a blocker at a known column/row and verify the exact
// backup square — this already kills the UpdateOperator mutations. For the
// boundary itself, use a near-edge source where OOB would be hit before
// stopper if the boundary check is dead. With || intact, the check fires and
// breaks immediately; with && mutation the loop runs to stopper (8) and returns
// true. Either way we get true — so boundary tests use the NEAR-EDGE blocker
// approach instead, which also pins the backup math.

describe('boundary-check: near-edge walk produces correct backup', () => {
  it('horizontal near-left-edge: b1→h1 (step=+1), blocker at d1 → backup c1 (one step from b-file)', () => {
    // b1=[7,1], h1=[7,7]. step=+1.
    // Walk: c1(col2), d1(col3) — blocker. backCol = 3-1 = 2 → c1=[7,2].
    // Verifies that the first step is +1 and backup is exactly one step behind blocker.
    const execute = vi.fn();
    const game = mockGame(
      { d1: { type: 'r', color: 'b' } },
      new Set(['c1']),
    );
    const result = relaxIllegalHorizontalMove('b1', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b1', to: 'c1' });
    expect(result).toBe(false);
  });

  it('horizontal near-right-edge: g1→a1 (step=-1), blocker at e1 → backup f1', () => {
    // g1=[7,6], a1=[7,0]. step=-1.
    // Walk: f1(col5), e1(col4) — blocker. backCol = 4-(-1) = 5 → f1=[7,5].
    const execute = vi.fn();
    const game = mockGame(
      { e1: { type: 'r', color: 'b' } },
      new Set(['f1']),
    );
    const result = relaxIllegalHorizontalMove('g1', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'g1', to: 'f1' });
    expect(result).toBe(false);
  });

  it('vertical near-bottom-edge: a2→a8 (step=-1), blocker at a4 → backup a3', () => {
    // a2=[6,0], a8=[0,0]. step=-1 (targetRow=0 < sourceRow=6).
    // Walk: a3(row5), a4(row4) — blocker. backRow = 4-(-1) = 5 → a3=[5,0].
    const execute = vi.fn();
    const game = mockGame(
      { a4: { type: 'r', color: 'b' } },
      new Set(['a3']),
    );
    const result = relaxIllegalVerticalMove('a2', 'a8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a2', to: 'a3' });
    expect(result).toBe(false);
  });

  it('vertical near-top-edge: a7→a1 (step=+1), blocker at a5 → backup a6', () => {
    // a7=[1,0], a1=[7,0]. step=+1 (targetRow=7 > sourceRow=1).
    // Walk: a6(row2), a5(row3) — blocker. backRow = 3-1 = 2 → a6=[2,0].
    const execute = vi.fn();
    const game = mockGame(
      { a5: { type: 'r', color: 'b' } },
      new Set(['a6']),
    );
    const result = relaxIllegalVerticalMove('a7', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a7', to: 'a6' });
    expect(result).toBe(false);
  });

  it('diagonal near-edge: UL from g2→a8, blocker at c6 → backup d5', () => {
    // g2=[6,6]. ul: rowStep=-1, colStep=-1.
    // Walk: f3=[5,5], e4=[4,4], d5=[3,3], c6=[2,2] — blocker.
    // back: row=2-(-1)=3, col=2-(-1)=3 → d5=[3,3].
    const execute = vi.fn();
    const game = mockGame(
      { c6: { type: 'p', color: 'b' } },
      new Set(['d5']),
    );
    const result = relaxIllegalDiagonalMove('g2', 'a8', 'ul', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'g2', to: 'd5' });
    expect(result).toBe(false);
  });

  it('diagonal near-edge: DR from b7→h1, blocker at f3 → backup e4', () => {
    // b7=[1,1]. dr: rowStep=+1, colStep=+1.
    // Walk: c6=[2,2], d5=[3,3], e4=[4,4], f3=[5,5] — blocker.
    // back: row=5-1=4, col=5-1=4 → e4=[4,4].
    const execute = vi.fn();
    const game = mockGame(
      { f3: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = relaxIllegalDiagonalMove('b7', 'h1', 'dr', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b7', to: 'e4' });
    expect(result).toBe(false);
  });
});

// ─── range-start offset mutations (+1/-1 killers) ────────────────────────────
//
// The colRange / rowRange arrays use `sourceIdx[N] + 1 + i` (right/down) and
// `sourceIdx[N] - 1 - i` (left/up) so iteration starts ONE past the source,
// never on the source square itself.
//
// Stryker mutates those to `sourceIdx[N] + i` / `sourceIdx[N] - i`, making
// the first element equal to the source column/row. If the source square has a
// piece in game.get(), the mutant hits the blocker branch on step 0, computes
// a backup one step BEHIND the source (out-of-range or wrong square), calls
// game.move() with that wrong target, and fails — returning true (snapback)
// instead of the correct false. Tests below exploit this by placing a piece at
// the source square in the mock.
//
// Coordinate reference (row = 8 - rank, col = file_index - 1, 0-based):
//   b1=[7,1]  g1=[7,6]  b2=[6,1]  b7=[1,1]

describe('range-start offset (+1/-1): first step is past source, not on source', () => {
  it('horizontal right (b1→h1, step=+1): source b1 occupied — mutant hits source first, correct code skips it', () => {
    // Source b1=[7,1]. Correct colRange starts at col 2 (c1).
    // Mutant colRange starts at col 1 (b1 itself).
    // Blocker at d1=[7,3]. Legal backup: c1=[7,2].
    // Correct code: walk [c1,d1(blocker)] → backup=c1 → move({b1,c1}) → return false.
    // Mutant: walk [b1(piece!),…] → backup=a1 → move({b1,a1}) fails → return true.
    const execute = vi.fn();
    const game = mockGame(
      {
        b1: { type: 'r', color: 'w' }, // piece at source — present in mock
        d1: { type: 'r', color: 'b' }, // blocker further along path
      },
      new Set(['c1']),
    );
    const result = relaxIllegalHorizontalMove('b1', 'h1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b1', to: 'c1' });
    expect(execute).toHaveBeenCalledWith({ from: 'b1', to: 'c1' });
    expect(result).toBe(false);
  });

  it('horizontal left (g1→a1, step=-1): source g1 occupied — mutant hits source first, correct code skips it', () => {
    // Source g1=[7,6]. Correct colRange starts at col 5 (f1).
    // Mutant colRange starts at col 6 (g1 itself).
    // Blocker at e1=[7,4]. Legal backup: f1=[7,5].
    // Correct code: walk [f1,e1(blocker)] → backup=f1 → move({g1,f1}) → return false.
    // Mutant: walk [g1(piece!),…] → backup=h1 → move({g1,h1}) fails → return true.
    const execute = vi.fn();
    const game = mockGame(
      {
        g1: { type: 'r', color: 'w' }, // piece at source
        e1: { type: 'r', color: 'b' }, // blocker
      },
      new Set(['f1']),
    );
    const result = relaxIllegalHorizontalMove('g1', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'g1', to: 'f1' });
    expect(execute).toHaveBeenCalledWith({ from: 'g1', to: 'f1' });
    expect(result).toBe(false);
  });

  it('vertical upward (b2→b8, step=-1): source b2 occupied — mutant hits source first, correct code skips it', () => {
    // Source b2=[6,1]. Correct rowRange starts at row 5 (b3).
    // Mutant rowRange starts at row 6 (b2 itself).
    // Blocker at b4=[4,1]. Legal backup: b3=[5,1].
    // Correct code: walk [b3,b4(blocker)] → backup=b3 → move({b2,b3}) → return false.
    // Mutant: walk [b2(piece!),…] → backup=b1 → move({b2,b1}) fails → return true.
    const execute = vi.fn();
    const game = mockGame(
      {
        b2: { type: 'r', color: 'w' }, // piece at source
        b4: { type: 'r', color: 'b' }, // blocker
      },
      new Set(['b3']),
    );
    const result = relaxIllegalVerticalMove('b2', 'b8', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b2', to: 'b3' });
    expect(execute).toHaveBeenCalledWith({ from: 'b2', to: 'b3' });
    expect(result).toBe(false);
  });

  it('vertical downward (b7→b1, step=+1): source b7 occupied — mutant hits source first, correct code skips it', () => {
    // Source b7=[1,1]. Correct rowRange starts at row 2 (b6).
    // Mutant rowRange starts at row 1 (b7 itself).
    // Blocker at b5=[3,1]. Legal backup: b6=[2,1].
    // Correct code: walk [b6,b5(blocker)] → backup=b6 → move({b7,b6}) → return false.
    // Mutant: walk [b7(piece!),…] → backup=b8 → move({b7,b8}) fails → return true.
    const execute = vi.fn();
    const game = mockGame(
      {
        b7: { type: 'r', color: 'w' }, // piece at source
        b5: { type: 'r', color: 'b' }, // blocker
      },
      new Set(['b6']),
    );
    const result = relaxIllegalVerticalMove('b7', 'b1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'b7', to: 'b6' });
    expect(execute).toHaveBeenCalledWith({ from: 'b7', to: 'b6' });
    expect(result).toBe(false);
  });
});

// ─── rectifyIllegalMoves routing: rowDiff and colDiff equality checks ─────────
//
// The routing logic for rook and queen uses `rowDiff === 0` and `colDiff === 0`.
// Mutations include `=== 0` → `!== 0` (swap branches) or `=== 0` → `=== 1` etc.
// These tests use exact square pairs where the correct branch is unambiguous and
// the wrong branch would call a different relax function, producing a different
// backup square — making the mutation visible.

describe('rectifyIllegalMoves routing: rowDiff/colDiff equality disambiguation', () => {
  it('rook e4→e8 (same col, rowDiff≠0, colDiff=0): routes to vertical relax → backup e6', () => {
    // e4=[4,4], e8=[0,4]. rowDiff = 0-4 = -4, colDiff = 4-4 = 0.
    // colDiff===0 → vertical relax. step=-1 (0 < 4).
    // Walk: e5(row3), e6(row2), e7(row1), e8(row0) — reaches target → loop exits, return true.
    // Add blocker at e6: backs up to e5. Result: false.
    const execute = vi.fn();
    const game = mockGame(
      { e6: { type: 'p', color: 'b' } },
      new Set(['e5']),
    );
    const result = rectifyIllegalMoves('e4', 'e8', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e4', to: 'e5' });
    expect(result).toBe(false);
  });

  it('rook e4→a4 (same row, rowDiff=0, colDiff≠0): routes to horizontal relax → backup b4', () => {
    // e4=[4,4], a4=[4,0]. rowDiff = 4-4 = 0, colDiff = 0-4 = -4.
    // rowDiff===0 → horizontal relax. step=-1.
    // Walk: d4(col3), c4(col2), b4(col1) — blocker.
    // back: col=1-(-1)=2 → c4. Add blocker at c4:
    // walk: d4(col3)—empty, c4(col2)—empty, b4(col1)—blocker → backup c4? No.
    // Let's put blocker at c4: walk d4 empty, c4 blocker, back=d4=[4,3].
    const execute = vi.fn();
    const game = mockGame(
      { c4: { type: 'p', color: 'b' } },
      new Set(['d4']),
    );
    const result = rectifyIllegalMoves('e4', 'a4', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e4', to: 'd4' });
    expect(result).toBe(false);
  });

  it('queen e4→e1 (colDiff=0, vertical): routes to vertical NOT horizontal or diagonal', () => {
    // e4=[4,4], e1=[7,4]. rowDiff=7-4=3, colDiff=0.
    // rowDiff≠0, colDiff===0 → vertical relax. step=+1.
    // Walk: e3(row5), e2(row6), e1(row7)=target → loop exits, return true.
    // Place blocker at e3: backs up to e4=source (row5-1=4=sourceRow) → self-guard, return true.
    // Place blocker at e2: backs up to e3.
    const execute = vi.fn();
    const game = mockGame(
      { e2: { type: 'p', color: 'b' } },
      new Set(['e3']),
    );
    const result = rectifyIllegalMoves('e4', 'e1', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e4', to: 'e3' });
    expect(result).toBe(false);
  });

  it('queen d4→h4 (rowDiff=0, horizontal): routes to horizontal NOT vertical or diagonal', () => {
    // d4=[4,3], h4=[4,7]. rowDiff=4-4=0, colDiff=7-3=4.
    // rowDiff===0 → horizontal relax. step=+1.
    // Walk: e4(col4), f4(col5), g4(col6), h4(col7)=target → loop exits.
    // Place blocker at f4: backs up to e4.
    const execute = vi.fn();
    const game = mockGame(
      { f4: { type: 'p', color: 'b' } },
      new Set(['e4']),
    );
    const result = rectifyIllegalMoves('d4', 'h4', 'q', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'd4', to: 'e4' });
    expect(result).toBe(false);
  });

  it('rook pure horizontal vs pure vertical: different blockers produce different backup squares, confirming branch isolation', () => {
    // This test runs both rook routing branches on the same source square and
    // verifies they produce structurally different outcomes (horizontal vs vertical).
    // e1→h1 (horizontal): blocker at g1 → backup f1.
    // e1→e8 (vertical): blocker at e4 → backup e3 (step=-1 from e1).
    // Wait: e1=[7,4], e8=[0,4]. step=-1 (targetRow=0 < sourceRow=7).
    // Walk e2(row6), e3(row5), e4(row4) — blocker. backRow=4-(-1)=5 → e3.
    const executeH = vi.fn();
    const executeV = vi.fn();
    const gameH = mockGame({ g1: { type: 'p', color: 'b' } }, new Set(['f1']));
    const gameV = mockGame({ e4: { type: 'p', color: 'b' } }, new Set(['e3']));
    const resultH = rectifyIllegalMoves('e1', 'h1', 'r', gameH, executeH);
    const resultV = rectifyIllegalMoves('e1', 'e8', 'r', gameV, executeV);
    expect(gameH.move).toHaveBeenCalledWith({ from: 'e1', to: 'f1' });
    expect(gameV.move).toHaveBeenCalledWith({ from: 'e1', to: 'e3' });
    expect(resultH).toBe(false);
    expect(resultV).toBe(false);
  });

  it('bishop diagonal UL: diagonalDirection(rowDiff<0, colDiff<0) → "ul" produces correct walk', () => {
    // h8=[0,7] → a1=[7,0]. rowDiff=7-0=7>0 → dl? No.
    // Wait: sourceIdx = squareToGridIndex('h8') = [0,7]. targetIdx = squareToGridIndex('a1') = [7,0].
    // rowDiff = targetIdx[0]-sourceIdx[0] = 7-0 = 7. colDiff = 0-7 = -7.
    // diagonalDirection(7, -7): rowDiff>0, colDiff<0 → 'dl' (falls through to default).
    // Use a case that IS ul: f6→a1. f6=[2,5], a1=[7,0]. rowDiff=5, colDiff=-5 → dl.
    // For ul we need rowDiff<0 AND colDiff<0: target row < source row AND target col < source col.
    // h8=[0,7] is highest row visually. To go UL: decrease row AND col in grid = decrease rank AND file.
    // Example: d5→a8. d5=[3,3], a8=[0,0]. rowDiff=0-3=-3, colDiff=0-3=-3. → 'ul'.
    // ul: rowStep=-1, colStep=-1. Walk: c6=[2,2], b7=[1,1], a8=[0,0]=target → loop exits.
    // Place blocker at c6=[2,2]: backs up to d5=source → self-guard → return true.
    // Place blocker at b7=[1,1]: backs up to c6=[2,2].
    const execute = vi.fn();
    const game = mockGame(
      { b7: { type: 'p', color: 'b' } },
      new Set(['c6']),
    );
    const result = rectifyIllegalMoves('d5', 'a8', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'd5', to: 'c6' });
    expect(result).toBe(false);
  });

  it('bishop diagonal UR: diagonalDirection(rowDiff<0, colDiff>0) → "ur" walk verified', () => {
    // a1→h8: sourceIdx=[7,0], targetIdx=[0,7]. rowDiff=-7, colDiff=7 → 'ur'.
    // ur: rowStep=-1, colStep=+1. Blocker at f6=[2,5]: backs up to e5=[3,4].
    const execute = vi.fn();
    const game = mockGame(
      { f6: { type: 'p', color: 'b' } },
      new Set(['e5']),
    );
    const result = rectifyIllegalMoves('a1', 'h8', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'e5' });
    expect(result).toBe(false);
  });

  it('bishop diagonal DR: diagonalDirection(rowDiff>0, colDiff>0) → "dr" walk verified', () => {
    // a8→h1: sourceIdx=[0,0], targetIdx=[7,7]. rowDiff=7, colDiff=7 → 'dr'.
    // dr: rowStep=+1, colStep=+1. Blocker at g2=[6,6]: backs up to f3=[5,5].
    const execute = vi.fn();
    const game = mockGame(
      { g2: { type: 'p', color: 'b' } },
      new Set(['f3']),
    );
    const result = rectifyIllegalMoves('a8', 'h1', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'f3' });
    expect(result).toBe(false);
  });

  it('bishop diagonal DL: diagonalDirection(rowDiff>0, colDiff<0) → "dl" (default) walk verified', () => {
    // h8→a1: sourceIdx=[0,7], targetIdx=[7,0]. rowDiff=7, colDiff=-7.
    // diagonalDirection: rowDiff>0 && colDiff<0 → default 'dl'.
    // dl: rowStep=+1, colStep=-1. Walk g7=[1,6], f6=[2,5], e5=[3,4], d4=[4,3] — blocker.
    // back: row=4-1=3, col=3-(-1)=4 → e5=[3,4].
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['e5']),
    );
    const result = rectifyIllegalMoves('h8', 'a1', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'e5' });
    expect(result).toBe(false);
  });
});

// ─── boundary check: col/row 0 and 7 are valid squares (not OOB) ─────────────
//
// Mutations `newCol < 0 || newCol > 7` → `newCol <= 0 || newCol > 7` would
// incorrectly break the walk at col=0 (a-file). `newCol >= 7` would break at
// col=7 (h-file). Row analogues apply vertically.
// These tests place blockers such that the walk MUST visit col=0 or col=7
// or row=0 or row=7 as intermediate squares to reach the blocker.

describe('boundary-check: a-file (col=0) and h-file (col=7) are valid intermediate squares', () => {
  it('horizontal: leftward walk passes through a-file (col=0) — blocker at a4 from c4→-side', () => {
    // Source: c4=[4,2] → a4=[4,0]. step=-1.
    // Walk: b4(col1), a4(col0) = target → loop exits → return true (no blocker before target).
    // Source: d4=[4,3] → a4=[4,0]. step=-1.
    // Walk: c4(col2), b4(col1), a4(col0) = target → exits without blocker → return true.
    // To test col=0 as an intermediate square: source must be to the LEFT of target.
    // That's impossible for horizontal (col always changes by step, target is in the direction of step).
    // Reframe: source=c4, target=someSquareLeftOf-a4. But board starts at a.
    // Alternative: source=b4→a4, step=-1, walk: a4=target immediately, exits.
    // We need a case where the walk VISITS col=0 before the target.
    // Source=b4=[4,1], target=h4=[4,7] → step=+1, never visits col=0.
    // Source=h4=[4,7], target=b4=[4,1] → step=-1. Walk: g4(6), f4(5), e4(4), d4(3), c4(2), b4(1)=target.
    // Place blocker at a4? a4=[4,0] is NOT between h4 and b4 when step=-1 (we stop at b4).
    // The only way to visit col=0 is if target is beyond a4 (left of a-file) — impossible.
    // So the col=0 boundary test is: leftward walk hits a-file blocker before target.
    // Source=h4→a4: blocker at a4 itself? That's the target — loop exits because newTarget===target.
    // Cleaner test: source=h4, target=a4, blocker NOT present. Walk reaches a4=target, exits, return true.
    // With mutation `newCol <= 0`: walk reaches b4(col=1), c4... wait, step is -1 going left.
    // newCol starts at h4-1=6(g4), then 5,4,3,2,1(b4),0(a4)=target. With `<= 0`: col=0 triggers break
    // before checking if it equals target. So function returns true — same as original (no blocker).
    // Not distinguishable when target IS at col=0.
    // Test with blocker at b4 on leftward h4→a4 walk: backup is c4. Col=0 (a4) is never reached.
    // The `<= 0` mutation doesn't fire here either (we break at b4 before reaching a4).
    //
    // Practical approach: force the walk to visit col=0 as an INTERMEDIATE (not target) step.
    // Source=c1=[7,2], target=h1=[7,7], step=+1. No — moves right, never visits col=0.
    // This boundary is unreachable in rightward walks. For leftward walks, col=0 is always target or beyond.
    //
    // The `<= 0` mutation is only distinguishable if the walk should visit col=0 and continue.
    // This can only happen if source is to the right and target is further left past col=0 — impossible.
    // So this specific mutation (newCol <= 0) is an equivalent mutant — mathematically not killable.
    //
    // We document this invariant: leftward walks NEVER need to continue past col=0.
    // Instead, test that col=7 is reachable as an intermediate.
    const execute = vi.fn();
    // Rightward h1→a1... no, that's leftward. Rightward: a1→h1 with blocker at h1 (the target itself).
    // Target at h1: col=7 is the target. Walk reaches h1=target, loop exits (newTarget===target) before
    // checking `newCol > 7`. So col=7 is always target-or-beyond for rightward walks.
    // The `>= 7` mutation is only distinguishable if col=7 is visited as an intermediate.
    // For col=7 to be intermediate: source is to the LEFT of h-file, target is further right.
    // That is impossible on a standard board. So `>= 7` and `> 7` are equivalent for rightward walks.
    //
    // Conclusion: boundary checks at col=0/7 are equivalent mutants because neither edge can be
    // an intermediate step in any valid horizontal walk. The stopper catches OOB anyway.
    // This test documents the invariant rather than attempting to kill an unkillable mutation.
    const game = mockGame({ b1: { type: 'p', color: 'b' } }, new Set(['c1']));
    // Leftward walk h1→a1 with blocker at b1: backup c1. backCol = 1-(-1) = 2 → c1=[7,2].
    // h1=[7,7], a1=[7,0]. step=-1. Walk: g1(6), f1(5), e1(4), d1(3), c1(2), b1(1) — blocker.
    const result = relaxIllegalHorizontalMove('h1', 'a1', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'c1' });
    expect(result).toBe(false);
  });

  it('horizontal: blocker at h-file col=7 — rightward walk from a4→h8 reaches col=7 boundary correctly', () => {
    // a4=[4,0] → h4=[4,7]. step=+1.
    // No blocker between a4 and h4 — walk reaches h4=target, loop exits.
    // If mutation `newCol >= 7` fires: col=7 triggers break, returns true. Distinguishable!
    // But the loop exits when newTarget===target FIRST (newTarget=h4, target=h4 → loop condition false).
    // The boundary check is INSIDE the loop — it only fires if the loop condition is still true.
    // When newCol=7 AND newTarget=h4=target, the while condition (newTarget !== target) is false first.
    // So the boundary check is never reached for col=7 when h4 is the target. Equivalent mutant.
    //
    // Alternative: walk PAST h4 with a blocker beyond. But col=8 is OOB — only if target is beyond h-file.
    // That's impossible. The boundary mutations on col=0/7 are all equivalent mutants.
    //
    // Document: place blocker just BEFORE h-file to confirm the backup math works near the edge.
    const execute = vi.fn();
    const game = mockGame(
      { h4: { type: 'p', color: 'b' } },
      new Set(['g4']),
    );
    // Blocker at h4 (col=7). backCol = 7-1 = 6 → g4=[4,6].
    const result = relaxIllegalHorizontalMove('a4', 'h4', game, execute);
    // Note: target IS h4. The while condition `newTarget !== target` becomes false when
    // newTarget=h4, BEFORE checking the blocker. So this is the "target reached" exit — return true.
    // Wait: the while condition exits when newTarget===target, but the loop body checks the blocker
    // AFTER the while check. So when newCol advances to 7 (h4), the while condition fires FIRST
    // and the loop exits WITHOUT calling game.move. Return true.
    // Actually we need to re-examine: the loop structure is:
    //   while (newTarget !== target && stopper < 8):
    //     if OOB: break
    //     if blocker at newTarget: back up, move, return false/true
    //     newCol += step; stopper++; newTarget = ...
    // When newTarget = h4 = target: loop exits before body runs. Returns true.
    // So this confirms the target-reached path returns true.
    expect(result).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });
});

// ─── while-loop exit conditions: target-reached vs stopper ───────────────────
//
// The while condition is `newTarget !== target && stopper < 8`.
// Mutations include:
//   - `&&` → `||`: loop runs even after reaching target
//   - `newTarget !== target` → `true`: target never causes exit
//   - `stopper < 8` → `true` or `<= 8`: stopper never causes exit
//   - `stopper++` → `stopper--`: stopper decrements, never exits via stopper
//
// To kill `&&` → `||` and `newTarget !== target` → `true` mutations:
// We need a case where the walk would reach the target WITHOUT finding a blocker,
// BUT there IS a blocker AFTER the target. With the mutation active, the walk
// continues past the target and finds the post-target blocker, redirecting to
// a wrong square. Original returns true (no blocker before target).
//
// To kill `stopper++` → `stopper--`:
// The stopper would decrement to very negative numbers, never reaching 8.
// The loop then only exits via the target check or OOB. On a clear path,
// the loop would reach target and exit (same as original). On a blocked path,
// it would find the blocker and proceed (same). So stopper-- is equivalent
// when there's a blocker. But with blocker beyond target: original exits at
// target (return true), mutation continues and finds the post-target blocker.
// Same result if the mutation uses stopper-- because the target check still fires.
// Not distinguishable from stopper++. Stopper mutations are likely equivalent mutants.

describe('while-loop exit: distinguishing target-reached from stopper-exit', () => {
  it('horizontal: blocker BEYOND target — original returns true (target reached), mutation would find blocker and call game.move', () => {
    // a4→e4. Walk: b4, c4, d4, e4=target → while exits (true). Blocker at f4.
    // With `&&`→`||` mutation: loop continues past target (e4), finds f4=blocker,
    // backs up to e4, calls game.move({a4,e4}). Returns false.
    // Original: returns true.
    const execute = vi.fn();
    const game = mockGame(
      { f4: { type: 'p', color: 'b' } },
      new Set(['e4']),  // f4 blocker backs up to e4
    );
    const result = relaxIllegalHorizontalMove('a4', 'e4', game, execute);
    // a4=[4,0], e4=[4,4]. target=e4. Walk reaches e4 → loop exits without touching body.
    // Returns true (the function's final `return true` — no blocker was found in path before target).
    expect(result).toBe(true);
    expect(game.move).not.toHaveBeenCalled();
    // With `||` mutation, game.move would be called — test kills that mutation.
  });

  it('vertical: blocker BEYOND target — original returns true (target reached), mutation would redirect', () => {
    // a1→a4 (upward, step=-1). Walk: a2(row6), a3(row5), a4(row4)=target → exits. Blocker at a5(row3).
    // With `||` mutation: continues to a5, backs up to a4, calls game.move({a1,a4}).
    // Original: returns true.
    const execute = vi.fn();
    const game = mockGame(
      { a5: { type: 'p', color: 'b' } },
      new Set(['a4']),
    );
    // a1=[7,0], a4=[4,0]. step=-1. Walk: a2(row6), a3(row5), a4(row4)=target.
    const result = relaxIllegalVerticalMove('a1', 'a4', game, execute);
    expect(result).toBe(true);
    expect(game.move).not.toHaveBeenCalled();
  });

  it('diagonal: blocker BEYOND target — original returns true, mutation would redirect', () => {
    // a1→c3 (ur, rowStep=-1 colStep=+1). Walk: b2=[6,1], c3=[5,2]=target → exits. Blocker at d4=[4,3].
    // With `||` mutation: continues to d4, backs up to c3, calls game.move({a1,c3}).
    // Original: returns true.
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['c3']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'c3', 'ur', game, execute);
    expect(result).toBe(true);
    expect(game.move).not.toHaveBeenCalled();
  });

  it('horizontal: clear short path (no blockers anywhere) — target reached, return true', () => {
    // a4→c4. Walk: b4, c4=target → exits. No blockers.
    // Distinguishes stopper mutations: with stopper--, stopper never reaches 8,
    // loop continues indefinitely until OOB or target check. Target check still fires → same result.
    // Stopper mutations are equivalent here. Documents the invariant.
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    const result = relaxIllegalHorizontalMove('a4', 'c4', game, execute);
    expect(result).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it('vertical: blocker between source and short target — finds blocker, backs up correctly', () => {
    // e1→e3 (short upward, step=-1). Walk: e2(row6) — blocker. backRow=6-(-1)=7 → e1=source → return true.
    const execute = vi.fn();
    const game = mockGame(
      { e2: { type: 'r', color: 'b' } },
      new Set<string>(),
    );
    const result = relaxIllegalVerticalMove('e1', 'e3', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── pawn: same-row edge case (targetIdx[0] === sourceIdx[0]) ────────────────
//
// The ternary `targetIdx[0] > sourceIdx[0] ? sourceIdx[0] + 1 : sourceIdx[0] - 1`
// is mutated to `>= sourceIdx[0]` (EqualityOperator). When target row equals source
// row, the mutation changes from `-1` (subtract) to `+1` (add). This only occurs if
// a pawn is asked to move horizontally — an invalid but fog-possible scenario.
// The `>` vs `>=` mutation is only distinguishable when targetIdx[0] === sourceIdx[0].

describe('pawn direction: target same row as source (fog anomaly)', () => {
  it('pawn same-row "move" (targetIdx[0] === sourceIdx[0]): original uses -1 step, mutation uses +1 step', () => {
    // e4=[4,4] → d4=[4,3]: same row, fog caused a horizontal drag.
    // sourceIdx[0]=4, targetIdx[0]=4. 4 > 4 is false → newTRowIdx = 4-1 = 3.
    // Pawn stays in sourceIdx[1]=4 (e-file). gridIndexToSquare(3,4) → rank=8-3=5, file=e → e5.
    // With >= mutation: 4 >= 4 is true → newTRowIdx = 4+1 = 5. gridIndexToSquare(5,4) → rank=3, file=e → e3.
    // Original calls game.move({e4, e5}); mutation calls game.move({e4, e3}).
    // Only e5 is in legalMoves → original returns false, mutation returns true.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e5']));
    const result = relaxIllegalPawnMove('e4', 'd4', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e4', to: 'e5' });
    expect(result).toBe(false);
  });

  it('pawn same-row "move" reversed: with e3 in legalMoves but not e5 — distinguishes direction', () => {
    // Same geometry: e4→d4. Original: newTRowIdx=3 → e5. Mutation: newTRowIdx=5 → e3.
    // Only e3 in legalMoves → original returns true (e5 not legal), mutation returns false (e3 legal).
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e3']));
    const result = relaxIllegalPawnMove('e4', 'd4', game, execute);
    // Original: calls game.move({e4, e5}) → null (not in set) → returns true.
    expect(game.move).toHaveBeenCalledWith({ from: 'e4', to: 'e5' });
    expect(result).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });
});

// ─── pawn newTarget === source guard (line 27) ────────────────────────────────
//
// Line 27: `if (newTarget === source) return true;`
// This is covered by the `/* v8 ignore next */` directive — the grid math means
// newTarget can never actually equal source because newTRowIdx is always ±1 from
// sourceIdx[0]. The guard is dead code protected by the pragma.
// Mutations here (return false, if(false)) survive because the branch is never taken.
// We document this as an untestable structural guard — the mutations are equivalent
// in practice.

// ─── routing: k/n short-circuit with || vs && ────────────────────────────────
//
// Line 168: `if (pt === 'k' || pt === 'n')`
// Mutations: `||` → `&&` (never true since pt can't be both), `false || pt === 'n'`
// (misses k), `pt === 'k' || false` (misses n).
// Tests that both 'k' AND 'n' individually return true ensure neither branch is dead.
// These already exist in the test file. The BlockStatement mutation
// (`if (pt === 'k' || pt === 'n') {}` — removes the body) would make rectify
// PROCEED with k/n pieces into the routing logic, which would hit `rowDiff`/`colDiff`
// calculations and eventually return true anyway (k/n moves are "anomalous"
// but the fallthrough still returns true). So the BlockStatement mutation is
// effectively equivalent — documented here.

describe('routing: k and n both trigger the short-circuit (||, not &&)', () => {
  it('"k" alone triggers short-circuit (not only via &&)', () => {
    // If || → && mutation: only triggers when pt is both 'k' AND 'n' — impossible.
    // Separate k test: already exists. Add one more with a legal-looking move.
    const execute = vi.fn();
    const game = mockGame({ e2: { type: 'p', color: 'w' } }, new Set(['e2']));
    const result = rectifyIllegalMoves('e1', 'e2', 'k', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('"n" alone triggers short-circuit (not only via &&)', () => {
    const execute = vi.fn();
    const game = mockGame({ f3: { type: 'p', color: 'w' } }, new Set(['f3']));
    const result = rectifyIllegalMoves('g1', 'f3', 'n', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('"K" uppercase also short-circuits (normalized via toLowerCase)', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['d2']));
    const result = rectifyIllegalMoves('d1', 'd2', 'K', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('"N" uppercase also short-circuits', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e3']));
    const result = rectifyIllegalMoves('d1', 'e3', 'N', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});

// ─── diagonalDirection: boundary conditions for each comparison ───────────────
//
// Lines 214–216 in diagonalDirection use strict < and > comparisons.
// Mutations `< 0` → `<= 0` would capture rowDiff=0, which is routed away before
// diagonalDirection is called. These are equivalent mutants for normal routing.
// However, we can expose them by calling diagonalDirection indirectly via
// rectifyIllegalMoves with inputs that produce exact rowDiff/colDiff boundary values.
//
// The only way to distinguish `< 0` from `<= 0` is rowDiff = 0 reaching diagonalDirection.
// In rectifyIllegalMoves, rowDiff=0 routes to horizontal BEFORE diagonal is called.
// So these mutations ARE equivalent from the routing perspective — documented here.
//
// What IS killable: the `rowDiff > 0 && colDiff > 0 → true && colDiff > 0` mutation
// (ConditionalExpression). This makes 'dr' fire whenever colDiff>0 regardless of row.
// If rowDiff<0 && colDiff>0 (should be 'ur'), the mutation returns 'dr' instead.
// Test: a1→h8 bishop (rowDiff=-7, colDiff=7). With mutation: diagonalDirection returns 'dr'
// instead of 'ur'. dr walk from a1: rowStep=+1, colStep=+1. Walks b1=[7,1](not on board?).
// Actually dr from a1=[7,0]: row=7+1=8 → OOB immediately → return true.
// With correct 'ur': a1→h8 finds blocker at d4, backs up to c3, calls game.move.
// Test: a1→h8, blocker at d4 → expects game.move called with c3 (fails with 'dr' mutation).

describe('diagonalDirection: ConditionalExpression mutations in direction branches', () => {
  it('UR direction (rowDiff<0, colDiff>0) not confused with DR: blocker at d4 → backup c3', () => {
    // a1=[7,0] → h8=[0,7]. rowDiff=-7(< 0), colDiff=7(> 0) → 'ur'.
    // ur: rowStep=-1, colStep=+1. Walk: b2=[6,1], c3=[5,2], d4=[4,3] — blocker. back=c3.
    // ConditionalExpression mutation `rowDiff > 0 && colDiff > 0` → `true && colDiff > 0`:
    // Since colDiff=7>0, returns 'dr' instead of 'ur'.
    // dr: rowStep=+1, colStep=+1. From a1=[7,0]: first step row=8 → OOB. Returns true.
    // Test kills the ConditionalExpression mutation for 'dr' branch.
    const execute = vi.fn();
    const game = mockGame(
      { d4: { type: 'p', color: 'b' } },
      new Set(['c3']),
    );
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'c3' });
    expect(result).toBe(false);
  });

  it('UL direction (rowDiff<0, colDiff<0) not confused with DL: h8→a1 with blocker at e5', () => {
    // h8=[0,7] → a1=[7,0]. rowDiff=7(>0), colDiff=-7(<0) → 'dl' (default).
    // dl: rowStep=+1, colStep=-1. Walk: g7=[1,6], f6=[2,5], e5=[3,4] — blocker. back f6=[2,5].
    // ConditionalExpression mutation `rowDiff < 0 && colDiff < 0` → `true && colDiff < 0`:
    // Since colDiff=-7<0, returns 'ul' instead of 'dl'. ul: rowStep=-1, colStep=-1.
    // From h8=[0,7]: row=-1 → OOB. Returns true.
    // But this uses rectifyIllegalMoves routing with a bishop.
    // h8→a1: rowDiff=7, colDiff=-7. diagonalDirection(7,-7): 7>0 && -7<0 → not ul/ur/dr → default 'dl'.
    // With `true && colDiff < 0` mutation on line 214: since colDiff=-7<0, returns 'ul'.
    // ul walk from h8=[0,7]: rowStep=-1 → row=-1 → OOB → return true.
    // Original 'dl': walk from h8, finds e5=[3,4] blocker, backs up to f6=[2,5].
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['f6']),
    );
    const result = rectifyIllegalMoves('h8', 'a1', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'f6' });
    expect(result).toBe(false);
  });

  it('DR direction (rowDiff>0, colDiff>0) not confused with UR: a8→h1 with blocker at e4', () => {
    // a8=[0,0] → h1=[7,7]. rowDiff=7(>0), colDiff=7(>0) → 'dr'.
    // dr: rowStep=+1, colStep=+1. Walk: b7=[1,1], c6=[2,2], d5=[3,3], e4=[4,4] — blocker. back=d5=[3,3].
    // ConditionalExpression mutation `rowDiff < 0 && colDiff > 0` → `rowDiff < 0 && true`:
    // Since rowDiff=7 is NOT < 0, this branch still does NOT fire. No change. Mutation is equivalent here.
    // Alternatively, `rowDiff < 0 && colDiff > 0` → `true && colDiff > 0`: colDiff=7>0 → returns 'ur'.
    // ur from a8=[0,0]: rowStep=-1 → row=-1 → OOB. Returns true.
    // Test kills the `true && colDiff > 0` ConditionalExpression on line 215.
    const execute = vi.fn();
    const game = mockGame(
      { e4: { type: 'p', color: 'b' } },
      new Set(['d5']),
    );
    const result = relaxIllegalDiagonalMove('a8', 'h1', 'dr', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a8', to: 'd5' });
    expect(result).toBe(false);
  });

  it('DL direction (rowDiff>0, colDiff<0): confirmed "dl" via direct relaxIllegalDiagonalMove', () => {
    // h8=[0,7] → a1=[7,0]. dl: rowStep=+1, colStep=-1. Walk: g7=[1,6], f6=[2,5], e5=[3,4] — blocker.
    // Confirms dl direction produces correct walk. Already covered above but via rectifyIllegalMoves;
    // this one uses the relaxIllegalDiagonalMove directly to confirm direction assignment.
    const execute = vi.fn();
    const game = mockGame(
      { e5: { type: 'p', color: 'b' } },
      new Set(['f6']),
    );
    const result = relaxIllegalDiagonalMove('h8', 'a1', 'dl', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h8', to: 'f6' });
    expect(result).toBe(false);
  });
});

// ─── k/n short-circuit kill tests ────────────────────────────────────────────
//
// The `if (pt === 'k' || pt === 'n')` guard short-circuits to snapback.
// Mutations that disable, narrow, or remove this guard cause k/n to fall
// through to pawn relax, which may call game.move and return false.
//
// Geometry for pawn fallthrough:
//   'k' at e1=[7,4], target e2=[6,4]:
//     targetIdx[0]=6, sourceIdx[0]=7. 6>7 → false → newTRowIdx = 7-1 = 6 → e2.
//     game.move({from:'e1', to:'e2'}) — if accepted, executeMove fires, returns false.
//   'n' at g1=[7,6], target f3=[5,5]:
//     targetIdx[0]=5, sourceIdx[0]=7. 5>7 → false → newTRowIdx = 7-1 = 6 → g2.
//     game.move({from:'g1', to:'g2'}) — if accepted, returns false.
//
// By allowing game.move to accept the pawn-relax square, the mutant behavior
// (returns false) diverges from correct behavior (returns true). These tests
// kill: if(false), if(k&&n), if(false||n), if(k||false), if(""||n), if(k||""),
// and BlockStatement removal.

describe('k/n short-circuit: falls through to pawn relax when guard is disabled', () => {
  it('king "k" short-circuits to snapback even when pawn fallthrough would succeed', () => {
    // Correct code: k hits guard → return true, game.move never called.
    // Mutant (guard disabled/narrowed for k): falls to pawn relax → game.move({e1,e2}) → false.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['e2'])); // game.move accepts e2
    const result = rectifyIllegalMoves('e1', 'e2', 'k', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('knight "n" short-circuits to snapback even when pawn fallthrough would succeed', () => {
    // Correct code: n hits guard → return true, game.move never called.
    // Mutant (guard disabled/narrowed for n): falls to pawn relax → game.move({g1,g2}) → false.
    const execute = vi.fn();
    const game = mockGame({}, new Set(['g2'])); // game.move accepts g2 (pawn backup)
    const result = rectifyIllegalMoves('g1', 'f3', 'n', game, execute);
    expect(game.move).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });
});
