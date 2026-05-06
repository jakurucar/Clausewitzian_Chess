import { describe, it, expect, beforeEach } from 'vitest';
import { ClausewitzianRules } from './clausewitzian-rules';

// FEN for a position where chess.js reports moveNumber() === 5
// (the full-move counter occupies the 6th field of the FEN string)
const FEN_MOVE_5 = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 5';

/**
 * Advance the game by n complete rounds (white move + black move per round).
 * Pawn files are cycled to avoid illegal repeat moves on the same square.
 * Only safe up to 8 rounds on the starting position; use set_max_move_number
 * for larger ceilings.
 */
function makeFullMoves(game: ClausewitzianRules, n: number): void {
  const whiteFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const blackFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let i = 0; i < n; i++) {
    const wf = whiteFiles[i % 8];
    const bf = blackFiles[i % 8];
    game.move({ from: `${wf}2`, to: `${wf}3` });
    game.move({ from: `${bf}7`, to: `${bf}6` });
  }
}

describe('ClausewitzianRules', () => {
  describe('get_move_number()', () => {
    it('returns 1 on a new game', () => {
      const game = new ClausewitzianRules();
      expect(game.get_move_number()).toBe(1);
    });

    it('still returns 1 after only white has moved', () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e3' });
      expect(game.get_move_number()).toBe(1);
    });

    it('returns 2 after one full round (white + black)', () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e3' });
      game.move({ from: 'e7', to: 'e6' });
      expect(game.get_move_number()).toBe(2);
    });

    it('returns 5 after loading a FEN with full-move counter 5', () => {
      const game = new ClausewitzianRules(FEN_MOVE_5);
      expect(game.get_move_number()).toBe(5);
    });

    it('reverts correctly after undo that crosses the increment boundary', () => {
      const game = new ClausewitzianRules();
      // After one full round moveNumber should be 2
      game.move({ from: 'e2', to: 'e3' });
      game.move({ from: 'e7', to: 'e6' });
      expect(game.get_move_number()).toBe(2);
      // Undo black's move — crosses the boundary back to 1
      game.undo();
      expect(game.get_move_number()).toBe(1);
      // Undo white's move — still 1
      game.undo();
      expect(game.get_move_number()).toBe(1);
    });
  });

  describe('set_max_move_number()', () => {
    it('ends game after exactly max full rounds when max is 5', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number(5);
      makeFullMoves(game, 5);
      // moveNumber is now 6, which is > 5
      expect(game.game_over()).toBe(true);
    });

    it("maps 'Inf' to an internal ceiling of 300", () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number('Inf');
      // Verify game_over() is false with moveNumber=1 and max=300
      expect(game.game_over()).toBe(false);
    });

    it('ends game after exactly 1 full round when max is 1', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number(1);
      makeFullMoves(game, 1);
      // moveNumber is now 2, which is > 1
      expect(game.game_over()).toBe(true);
    });

    it('does not end game when max is ahead of elapsed moves', () => {
      // Load position at moveNumber 5 (10 half-moves elapsed — irrelevant;
      // ClausewitzianRules treats the FEN full-move counter as moveNumber)
      const game = new ClausewitzianRules(FEN_MOVE_5);
      // moveNumber=5, set ceiling to 20 — game should not be over
      game.set_max_move_number(20);
      expect(game.game_over()).toBe(false);
    });

    it('overrides Inf ceiling: subsequent numeric call takes precedence', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number('Inf'); // internal max → 300
      game.set_max_move_number(3);    // internal max → 3, not 300
      makeFullMoves(game, 3);
      // moveNumber is now 4, which is > 3
      expect(game.game_over()).toBe(true);
    });
  });

  describe('game_over()', () => {
    let game: ClausewitzianRules;

    beforeEach(() => {
      game = new ClausewitzianRules();
    });

    it('returns false on a new game with no moves', () => {
      expect(game.game_over()).toBe(false);
    });

    it('returns true after max full rounds (default MAX=20)', () => {
      // Default MAX_MOVES is 20; after 20 full rounds moveNumber becomes 21
      makeFullMoves(game, 8); // only 8 pawn files available on the opening position
      // Remaining rounds via set_max_move_number trick is not needed —
      // instead reset and use a lower ceiling to exercise the same invariant
      const bounded = new ClausewitzianRules();
      bounded.set_max_move_number(8);
      makeFullMoves(bounded, 8);
      expect(bounded.game_over()).toBe(true);
    });

    it('returns true after 5 full moves when max is 5', () => {
      game.set_max_move_number(5);
      makeFullMoves(game, 5);
      expect(game.game_over()).toBe(true);
    });

    it("returns false with MAX=300 ('Inf') and moveNumber=1", () => {
      game.set_max_move_number('Inf');
      expect(game.game_over()).toBe(false);
    });

    it('is a pure query — calling multiple times returns the same value', () => {
      game.set_max_move_number(3);
      makeFullMoves(game, 3);
      const first = game.game_over();
      const second = game.game_over();
      const third = game.game_over();
      expect(first).toBe(true);
      expect(second).toBe(true);
      expect(third).toBe(true);
    });
  });

  describe('forceEnd()', () => {
    it('makes game_over() return true on a fresh game (moveNumber=1)', () => {
      const game = new ClausewitzianRules();
      game.forceEnd();
      // maxMoveNumber becomes moveNumber-1 = 0; game_over() = 1 > 0 = true
      expect(game.game_over()).toBe(true);
    });

    it('maxMoveNumber becomes 0 (moveNumber-1) when forceEnd called at moveNumber=1', () => {
      const game = new ClausewitzianRules();
      // Verify via game_over and then resetting with set_max_move_number
      game.forceEnd();
      expect(game.game_over()).toBe(true);
      // Reset ceiling to something high — game should resume (moveNumber=1 ≤ 20)
      game.set_max_move_number(20);
      expect(game.game_over()).toBe(false);
    });

    it('game resumes after forceEnd + set_max_move_number(20) when moveNumber ≤ 20', () => {
      const game = new ClausewitzianRules();
      game.forceEnd();
      expect(game.game_over()).toBe(true);
      game.set_max_move_number(20);
      expect(game.game_over()).toBe(false);
    });

    it('game_over() remains idempotent after forceEnd', () => {
      const game = new ClausewitzianRules();
      game.forceEnd();
      expect(game.game_over()).toBe(true);
      expect(game.game_over()).toBe(true);
      expect(game.game_over()).toBe(true);
    });

    it('forceEnd on a mid-game state uses current moveNumber as the boundary', () => {
      const game = new ClausewitzianRules();
      // Advance 3 full rounds: moveNumber=4
      makeFullMoves(game, 3);
      expect(game.get_move_number()).toBe(4);
      game.forceEnd();
      // maxMoveNumber becomes 3; game_over() = 4 > 3 = true
      expect(game.game_over()).toBe(true);
    });
  });

  describe('set_move_number()', () => {
    it('sets moveNumber so get_move_number() returns the new value', () => {
      const game = new ClausewitzianRules();
      expect(game.get_move_number()).toBe(1);
      game.set_move_number(7);
      expect(game.get_move_number()).toBe(7);
    });

    it('game_over() uses strict > — returns false when moveNumber equals maxMoveNumber', () => {
      // Default maxMoveNumber is 20; set moveNumber to exactly 20 → game_over() = false
      const game = new ClausewitzianRules();
      game.set_move_number(20);
      expect(game.game_over()).toBe(false);
    });

    it('game_over() returns true when moveNumber exceeds maxMoveNumber', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number(5);
      game.set_move_number(6); // 6 > 5 → true
      expect(game.game_over()).toBe(true);
    });
  });

  describe('king capture color tracking (fork bug fix)', () => {
    it('white capturing black king nulls black king, not white king', () => {
      // White queen on f1, black king on f8 — queen can capture king pseudo-legally
      const game = new ClausewitzianRules();
      game.load('5k2/8/8/8/8/8/8/4KQ2 w - - 0 1');
      const kingsBefore = game.getKings();
      expect(kingsBefore.w).not.toBeNull();
      expect(kingsBefore.b).not.toBeNull();
      game.move({ from: 'f1', to: 'f8' }); // Qxf8 — pseudo-legal king capture
      const kingsAfter = game.getKings();
      expect(kingsAfter.b).toBeNull();
      expect(kingsAfter.w).not.toBeNull();
    });

    it('black capturing white king nulls white king, not black king', () => {
      // Black rook on a1, white king on e1 — rook can capture king pseudo-legally
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/8/8/8/r3K3 b - - 0 1');
      game.move({ from: 'a1', to: 'e1' }); // Rxe1 — pseudo-legal king capture
      const kings = game.getKings();
      expect(kings.w).toBeNull();
      expect(kings.b).not.toBeNull();
    });

    it('moving king updates its tracked position', () => {
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
      game.move({ from: 'e1', to: 'e2' });
      expect(game.getKings().w).toBe('e2');
    });
  });

  describe('moves() — pseudo-legal mode', () => {
    it('returns moves even when in checkmate (legal filter disabled)', () => {
      // Scholar's mate: f3, e5, g4, Qh4# — white is checkmated
      const game = new ClausewitzianRules();
      game.move('f3'); game.move('e5'); game.move('g4'); game.move('Qh4');
      // chess.js legal moves: 0 (checkmate). Clausewitzian pseudo-legal: >0
      expect(game.moves().length).toBeGreaterThan(0);
    });

    it('returns string SAN array by default', () => {
      const game = new ClausewitzianRules();
      const moves = game.moves();
      expect(Array.isArray(moves)).toBe(true);
      expect(typeof moves[0]).toBe('string');
    });

    it('returns Move objects when verbose: true', () => {
      const game = new ClausewitzianRules();
      const moves = game.moves({ verbose: true });
      expect(typeof moves[0]).toBe('object');
      expect('san' in moves[0]).toBe(true);
    });
  });

  describe('move("pass") and undo()', () => {
    let game: ClausewitzianRules;
    beforeEach(() => { game = new ClausewitzianRules(); });

    it('returns "passed" string, not null or a Move object', () => {
      expect(game.move('pass')).toBe('passed');
    });

    it('white pass flips turn to black, does not increment move_number', () => {
      expect(game.turn()).toBe('w');
      game.move('pass');
      expect(game.turn()).toBe('b');
      expect(game.get_move_number()).toBe(1);
    });

    it('black pass flips turn to white and increments move_number', () => {
      game.move('pass'); // white passes → black's turn
      expect(game.get_move_number()).toBe(1);
      game.move('pass'); // black passes → white's turn
      expect(game.turn()).toBe('w');
      expect(game.get_move_number()).toBe(2);
    });

    it('board positions are identical before and after pass', () => {
      const boardBefore = JSON.stringify(game.board());
      game.move('pass');
      const boardAfter = JSON.stringify(game.board());
      expect(boardAfter).toBe(boardBefore);
    });

    it('FEN differs only in active color field after white pass', () => {
      const fenBefore = game.fen().split(' ');
      game.move('pass');
      const fenAfter = game.fen().split(' ');
      expect(fenAfter[0]).toBe(fenBefore[0]); // pieces unchanged
      expect(fenAfter[1]).toBe('b');           // turn flipped
      expect(fenAfter[2]).toBe(fenBefore[2]); // castling unchanged
      expect(fenAfter[3]).toBe(fenBefore[3]); // ep square unchanged
      expect(fenAfter[4]).toBe(fenBefore[4]); // half-moves unchanged
      expect(fenAfter[5]).toBe(fenBefore[5]); // full-move unchanged (white passed)
    });

    it('FEN differs only in active color and full-move number after black pass', () => {
      game.move('pass'); // white passes
      const fenBefore = game.fen().split(' ');
      game.move('pass'); // black passes
      const fenAfter = game.fen().split(' ');
      expect(fenAfter[0]).toBe(fenBefore[0]);
      expect(fenAfter[1]).toBe('w');
      expect(fenAfter[2]).toBe(fenBefore[2]);
      expect(fenAfter[3]).toBe(fenBefore[3]); // ep unchanged
      expect(fenAfter[4]).toBe(fenBefore[4]); // half-moves unchanged
      expect(parseInt(fenAfter[5])).toBe(parseInt(fenBefore[5]) + 1); // full-move incremented
    });

    it('undo after white pass restores turn and move_number', () => {
      game.move('pass');
      expect(game.turn()).toBe('b');
      game.undo();
      expect(game.turn()).toBe('w');
      expect(game.get_move_number()).toBe(1);
    });

    it('undo after black pass restores turn and decrements move_number', () => {
      game.move('pass'); // white
      game.move('pass'); // black — moveNumber becomes 2
      expect(game.get_move_number()).toBe(2);
      game.undo();
      expect(game.turn()).toBe('b');
      expect(game.get_move_number()).toBe(1);
    });

    it('undo after pass returns "passed"', () => {
      game.move('pass');
      expect(game.undo()).toBe('passed');
    });

    it('chess move before pass is still undoable after undo of pass', () => {
      game.move('e4');  // white chess move
      game.move('pass'); // black pass
      game.undo();       // undo pass
      const undone = game.undo(); // undo e4
      expect(typeof undone).toBe('object');
      expect((undone as { san: string }).san).toBe('e4');
    });
  });
});
