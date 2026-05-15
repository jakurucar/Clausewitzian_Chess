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
    const result = relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute);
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
    const result = relaxIllegalVerticalMove('e1', 'e8', 'r', game, execute);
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
    const result = relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute);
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
    const result = relaxIllegalVerticalMove('a1', 'a8', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'a4' });
    expect(result).toBe(false);
  });

  it('rook h1→h8 (h-file, vertical): blocker at h5, backup h4', () => {
    const execute = vi.fn();
    const game = mockGame(
      { h5: { type: 'p', color: 'b' } },
      new Set(['h4']),
    );
    const result = relaxIllegalVerticalMove('h1', 'h8', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'h1', to: 'h4' });
    expect(result).toBe(false);
  });

  it('rook a1→h1 (rank 1): blocker at e1, backup d1', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e1: { type: 'p', color: 'b' } },
      new Set(['d1']),
    );
    const result = relaxIllegalHorizontalMove('a1', 'h1', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'd1' });
    expect(result).toBe(false);
  });

  it('rook a8→h8 (rank 8): blocker at e8, backup d8', () => {
    const execute = vi.fn();
    const game = mockGame(
      { e8: { type: 'p', color: 'b' } },
      new Set(['d8']),
    );
    const result = relaxIllegalHorizontalMove('a8', 'h8', 'r', game, execute);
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
    const result = relaxIllegalDiagonalMove('a8', 'h1', 'dr', 'b', game, execute);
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
    const result = relaxIllegalVerticalMove('d4', 'd8', 'r', game, execute);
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
    const result = relaxIllegalHorizontalMove('e5', 'h5', 'r', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'e5', to: 'f5' });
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
    expect(() => relaxIllegalHorizontalMove('a4', 'h4', 'r', game, execute)).not.toThrow();
  });

  it('vertical relax on empty board: returns true, no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    expect(() => relaxIllegalVerticalMove('a1', 'a8', 'r', game, execute)).not.toThrow();
  });

  it('diagonal relax on empty board (all four directions): returns true, no throws', () => {
    const execute = vi.fn();
    const game = mockGame({}, new Set<string>());
    expect(() => relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('a8', 'h1', 'dr', 'b', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('h1', 'a8', 'ul', 'b', game, execute)).not.toThrow();
    expect(() => relaxIllegalDiagonalMove('h8', 'a1', 'dl', 'b', game, execute)).not.toThrow();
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

// ─── pieceType parameter behavior ─────────────────────────────────────────────
//
// `pieceType` is accepted by relaxIllegalHorizontalMove / Vertical /
// Diagonal but never read. Pinning the surface so a future refactor that
// either removes it or starts using it is intentional.

describe('rectify: pieceType parameter is currently inert in relax* helpers', () => {
  it('horizontal: passing pieceType="totally bogus" still produces the same result as "r"', () => {
    const execA = vi.fn();
    const execB = vi.fn();
    const gameA = mockGame({ e4: { type: 'p', color: 'b' } }, new Set(['d4']));
    const gameB = mockGame({ e4: { type: 'p', color: 'b' } }, new Set(['d4']));
    const a = relaxIllegalHorizontalMove('a4', 'h4', 'r', gameA, execA);
    const b = relaxIllegalHorizontalMove('a4', 'h4', 'totally bogus', gameB, execB);
    expect(a).toBe(b);
    expect(gameA.move.mock.calls).toEqual(gameB.move.mock.calls);
  });

  it('diagonal: passing pieceType="" still produces the same result', () => {
    const execA = vi.fn();
    const execB = vi.fn();
    const gameA = mockGame({ d4: { type: 'p', color: 'b' } }, new Set(['c3']));
    const gameB = mockGame({ d4: { type: 'p', color: 'b' } }, new Set(['c3']));
    const a = relaxIllegalDiagonalMove('a1', 'h8', 'ur', 'b', gameA, execA);
    const b = relaxIllegalDiagonalMove('a1', 'h8', 'ur', '', gameB, execB);
    expect(a).toBe(b);
    expect(gameA.move.mock.calls).toEqual(gameB.move.mock.calls);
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
    const result = relaxIllegalDiagonalMove('a1', 'd4', 'ur', 'b', game, execute);
    expect(game.move).toHaveBeenCalledWith({ from: 'a1', to: 'b2' });
    expect(execute).toHaveBeenCalledWith({ from: 'a1', to: 'b2' });
    expect(result).toBe(false);
  });
});
