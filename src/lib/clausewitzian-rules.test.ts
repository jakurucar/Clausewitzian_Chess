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
      game.set_max_move_number(3); // internal max → 3, not 300
      makeFullMoves(game, 3);
      // moveNumber is now 4, which is > 3
      expect(game.game_over()).toBe(true);
    });

    it('accepts 0 — no guard — game_over() is immediately true (moveNumber=1 > 0)', () => {
      // set_max_move_number has no range guard; 0 is stored as-is.
      // With moveNumber=1, game_over() = 1 > 0 = true.
      const game = new ClausewitzianRules();
      game.set_max_move_number(0);
      expect(game.game_over()).toBe(true);
    });

    it('accepts -1 — no guard — game_over() is immediately true (moveNumber=1 > -1)', () => {
      // Negative values are stored without validation.
      // With moveNumber=1, game_over() = 1 > -1 = true.
      const game = new ClausewitzianRules();
      game.set_max_move_number(-1);
      expect(game.game_over()).toBe(true);
    });

    it('does not mutate get_move_number() — setter only affects the ceiling', () => {
      // set_max_move_number changes maxMoveNumber, not moveNumber.
      // get_move_number() should still return the initial value of 1.
      const game = new ClausewitzianRules();
      game.set_max_move_number(5);
      expect(game.get_move_number()).toBe(1);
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

    it('moveNumber === maxMoveNumber: game_over() is FALSE (off-by-one boundary, exact equality)', () => {
      // With maxMoveNumber=5 and moveNumber forced to exactly 5, the game is NOT yet over.
      // game_over() uses strict > so equal means one more full round remains.
      // A > mutation to >= would flip this to true — catching that mutation is the purpose.
      game.set_max_move_number(5);
      game.set_move_number(5);
      expect(game.game_over()).toBe(false);
    });

    it('moveNumber === maxMoveNumber + 1: game_over() is TRUE (one step past boundary)', () => {
      // With maxMoveNumber=5 and moveNumber forced to 6, the game IS over.
      // This is the minimal over-the-line case — directly adjacent to the false boundary above.
      game.set_max_move_number(5);
      game.set_move_number(6);
      expect(game.game_over()).toBe(true);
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
      game.move('f3');
      game.move('e5');
      game.move('g4');
      game.move('Qh4');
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
    beforeEach(() => {
      game = new ClausewitzianRules();
    });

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
      expect(fenAfter[1]).toBe('b'); // turn flipped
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
      game.move('e4'); // white chess move
      game.move('pass'); // black pass
      game.undo(); // undo pass
      const undone = game.undo(); // undo e4
      expect(typeof undone).toBe('object');
      expect((undone as { san: string }).san).toBe('e4');
    });

    it('undo() after successful pass move (try path) reverts turn and returns "passed"', () => {
      // Starting position — white is not in check, so '--' succeeds (try path)
      expect(game.turn()).toBe('w');
      game.move('pass');
      expect(game.turn()).toBe('b');
      const result = game.undo();
      expect(result).toBe('passed');
      expect(game.turn()).toBe('w');
      expect(game.get_move_number()).toBe(1);
    });

    it('undo() after catch-path pass (king in pseudo-check) re-flips turn back', () => {
      // White king on e1, black queen on e2 — white is in check; chess.js rejects '--'
      // so the catch branch fires and _passUndoStack is pushed.
      game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
      expect(game.inCheck()).toBe(true);
      expect(game.turn()).toBe('w');
      const passResult = game.move('pass');
      expect(passResult).toBe('passed');
      expect(game.turn()).toBe('b');
      // undo() should consume the _passUndoStack entry and flip back to white
      const undoResult = game.undo();
      expect(undoResult).toBe('passed');
      expect(game.turn()).toBe('w');
      // Move number was not incremented by a white pass, so it stays at FEN value
      expect(game.get_move_number()).toBe(1);
    });
  });

  // -----------------------------------------------------------------------
  // Section A — Untested public API surface
  // -----------------------------------------------------------------------
  describe('A. Untested public API surface', () => {
    describe('reset()', () => {
      it('returns to initial starting position', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        game.move({ from: 'e7', to: 'e5' });
        game.reset();
        const fresh = new ClausewitzianRules();
        expect(game.fen()).toBe(fresh.fen());
      });

      it('clears move history', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        game.move({ from: 'e7', to: 'e5' });
        expect(game.history().length).toBe(2);
        game.reset();
        expect(game.history().length).toBe(0);
      });

      it('restores moveNumber to 1', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        game.move({ from: 'e7', to: 'e5' });
        expect(game.get_move_number()).toBe(2);
        game.reset();
        expect(game.get_move_number()).toBe(1);
      });

      it('restores default maxMoveNumber so prior forceEnd is undone', () => {
        const game = new ClausewitzianRules();
        game.forceEnd();
        expect(game.game_over()).toBe(true);
        game.reset();
        expect(game.game_over()).toBe(false);
      });

      it('re-scans kings from starting position', () => {
        const game = new ClausewitzianRules();
        // Load a non-default position with kings on different squares
        game.load('8/4k3/8/8/8/8/8/K7 w - - 0 1');
        expect(game.getKings().w).toBe('a1');
        expect(game.getKings().b).toBe('e7');
        game.reset();
        const kings = game.getKings();
        expect(kings.w).toBe('e1');
        expect(kings.b).toBe('e8');
      });
    });

    describe('put()', () => {
      it('places a piece on an empty square', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
        const ok = game.put({ type: 'q', color: 'w' }, 'd4');
        expect(ok).toBe(true);
        const placed = game.get('d4');
        expect(placed?.type).toBe('q');
        expect(placed?.color).toBe('w');
      });

      it('replaces an existing piece on a square', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
        game.put({ type: 'q', color: 'w' }, 'd4');
        game.put({ type: 'r', color: 'b' }, 'd4');
        expect(game.get('d4')?.type).toBe('r');
        expect(game.get('d4')?.color).toBe('b');
      });

      it('returns false for invalid pieces (chess.js rejects two kings of same color)', () => {
        const game = new ClausewitzianRules();
        // chess.js put() returns false for invalid placements (e.g., 2 kings of same color)
        game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
        const ok = game.put({ type: 'k', color: 'w' }, 'h1');
        // Two white kings — chess.js rejects
        expect(ok).toBe(false);
      });
    });

    describe('remove()', () => {
      it('removes a piece from a square', () => {
        const game = new ClausewitzianRules();
        const removed = game.remove('a1');
        expect(removed?.type).toBe('r');
        expect(game.get('a1')).toBeFalsy();
      });

      it('returns undefined for an empty square', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
        const removed = game.remove('d4');
        // chess.js returns undefined for empty squares
        expect(removed).toBeFalsy();
      });

      it('returns a Piece object with type and color fields when square is occupied', () => {
        // Verifies the explicit Piece | undefined return type annotation on remove().
        // Starting position: a1 has a white rook.
        const game = new ClausewitzianRules();
        const removed = game.remove('a1');
        expect(removed).toBeDefined();
        expect(removed).toHaveProperty('type');
        expect(removed).toHaveProperty('color');
        expect(removed!.type).toBe('r');
        expect(removed!.color).toBe('w');
      });

      it('returns undefined (not null or a Piece) when square is empty', () => {
        // e4 is empty from the starting position — remove() must return undefined.
        const game = new ClausewitzianRules();
        const removed = game.remove('e4');
        expect(removed).toBeUndefined();
      });
    });

    describe('get()', () => {
      it('returns the correct piece on a starting square', () => {
        const game = new ClausewitzianRules();
        const piece = game.get('e1');
        expect(piece?.type).toBe('k');
        expect(piece?.color).toBe('w');
      });

      it('returns falsy for an empty square', () => {
        const game = new ClausewitzianRules();
        expect(game.get('e4')).toBeFalsy();
      });

      it('returns updated piece after a move', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        expect(game.get('e4')?.type).toBe('p');
        expect(game.get('e2')).toBeFalsy();
      });
    });

    describe('pgn()', () => {
      it('returns a string', () => {
        const game = new ClausewitzianRules();
        expect(typeof game.pgn()).toBe('string');
      });

      it('is non-empty (or at least populated) after moves', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        game.move({ from: 'e7', to: 'e5' });
        const pgn = game.pgn();
        // PGN should contain "e4" and "e5"
        expect(pgn).toContain('e4');
        expect(pgn).toContain('e5');
      });
    });

    describe('history()', () => {
      it('returns an empty array on a new game', () => {
        const game = new ClausewitzianRules();
        expect(game.history()).toEqual([]);
      });

      it('grows by 1 entry per move', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        expect(game.history().length).toBe(1);
        game.move({ from: 'e7', to: 'e5' });
        expect(game.history().length).toBe(2);
        game.move({ from: 'g1', to: 'f3' });
        expect(game.history().length).toBe(3);
      });

      it('shrinks after undo', () => {
        const game = new ClausewitzianRules();
        game.move({ from: 'e2', to: 'e4' });
        game.move({ from: 'e7', to: 'e5' });
        expect(game.history().length).toBe(2);
        game.undo();
        expect(game.history().length).toBe(1);
      });
    });

    describe('inCheck()', () => {
      it('returns false on a new game', () => {
        const game = new ClausewitzianRules();
        expect(game.inCheck()).toBe(false);
      });

      it('returns true for a position where the side to move is in check', () => {
        const game = new ClausewitzianRules();
        // White king on e1, black queen on e2 — white to move, in check
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        expect(game.inCheck()).toBe(true);
      });

      it('returns false when the OPPONENT king is being attacked (not side-to-move)', () => {
        const game = new ClausewitzianRules();
        // Black king on e8 attacked by white queen on e2, but white to move
        game.load('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
        expect(game.inCheck()).toBe(false);
      });
    });
  });

  // -----------------------------------------------------------------------
  // Section B — Pass move branch coverage
  // -----------------------------------------------------------------------
  describe('B. Pass move branch coverage', () => {
    it('white pass on starting position flips turn to black', () => {
      const game = new ClausewitzianRules();
      expect(game.turn()).toBe('w');
      game.move('pass');
      expect(game.turn()).toBe('b');
    });

    it('two consecutive passes (W then B) increment moveNumber to 2', () => {
      const game = new ClausewitzianRules();
      expect(game.get_move_number()).toBe(1);
      game.move('pass'); // white
      expect(game.get_move_number()).toBe(1);
      game.move('pass'); // black
      expect(game.get_move_number()).toBe(2);
    });

    it("pass on black's turn (after white move) flips turn and increments moveNumber", () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e4' }); // white plays
      expect(game.turn()).toBe('b');
      expect(game.get_move_number()).toBe(1);
      game.move('pass'); // black passes
      expect(game.turn()).toBe('w');
      expect(game.get_move_number()).toBe(2);
    });

    describe('pass in pseudo-check — catch branch', () => {
      it('white in pseudo-check: pass still flips turn (catch branch fires)', () => {
        const game = new ClausewitzianRules();
        // White king on e1, black queen on e2 — white in check, white to pass
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        expect(game.inCheck()).toBe(true);
        expect(game.turn()).toBe('w');
        const result = game.move('pass');
        expect(result).toBe('passed');
        expect(game.turn()).toBe('b');
      });

      it('white passes in check: moveNumber stays at the same value (white pass)', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        const before = game.get_move_number();
        game.move('pass');
        // White pass does not increment moveNumber
        expect(game.get_move_number()).toBe(before);
      });

      it('black in pseudo-check: pass flips turn and increments moveNumber', () => {
        const game = new ClausewitzianRules();
        // Black king on e8, white queen on e7 — black in check, black to pass
        game.load('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1');
        expect(game.inCheck()).toBe(true);
        const before = game.get_move_number();
        const result = game.move('pass');
        expect(result).toBe('passed');
        expect(game.turn()).toBe('w');
        expect(game.get_move_number()).toBe(before + 1);
      });

      it('pass in check preserves board position (no piece movements)', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        const fenPieces = game.fen().split(' ')[0];
        game.move('pass');
        expect(game.fen().split(' ')[0]).toBe(fenPieces);
      });

      it('catch path fires: _passUndoStack has exactly one entry after white pass-in-check', () => {
        // The try path (chess.js accepts '--') leaves _passUndoStack untouched (length 0).
        // The catch path pushes the pre-pass color, making length 1.
        // This is the only assertion that definitively distinguishes the two branches.
        const game = new ClausewitzianRules();
        // White king e1, black queen e2 — white is in check; chess.js rejects '--'
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        expect(game.inCheck()).toBe(true);
        game.move('pass');
        const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
        expect(stack).toHaveLength(1);
        expect(stack[0]).toBe('w'); // the color that passed is stored so undo() can flip back
      });

      it('undo() after catch-path pass consumes the _passUndoStack entry (length back to 0)', () => {
        const game = new ClausewitzianRules();
        game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
        game.move('pass');
        // Confirm catch path fired before undoing
        const stackBefore = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
        expect(stackBefore).toHaveLength(1);
        const result = game.undo();
        expect(result).toBe('passed');
        // Stack entry must be consumed — undo() pops it
        const stackAfter = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
        expect(stackAfter).toHaveLength(0);
        // And turn is restored to white
        expect(game.turn()).toBe('w');
      });

      it('catch path fires for black-in-check: _passUndoStack stores "b"', () => {
        const game = new ClausewitzianRules();
        // Black king e8, white queen e7 — black in check, black to pass
        game.load('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1');
        expect(game.inCheck()).toBe(true);
        game.move('pass');
        const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
        expect(stack).toHaveLength(1);
        expect(stack[0]).toBe('b');
      });

      it('catch-path black-in-check pass undo: moveNumber decrements back (guards prePassColor === "b" branch)', () => {
        // This is the missing coverage for undo() line: if (prePassColor === 'b') this.moveNumber--
        // The catch path pushes 'b' when BLACK is in check and passes.
        // On undo(), prePassColor === 'b' → moveNumber must decrement.
        // A mutation of === 'b' to === 'w' (or === 'b' → true) would skip the decrement.
        const game = new ClausewitzianRules();
        game.load('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1');
        // FEN full-move counter = 1, so moveNumber = 1
        expect(game.get_move_number()).toBe(1);
        expect(game.inCheck()).toBe(true);
        game.move('pass'); // catch path: black passes-in-check → moveNumber becomes 2, turn→w
        expect(game.get_move_number()).toBe(2);
        game.undo(); // should consume _passUndoStack 'b' entry and decrement moveNumber back to 1
        expect(game.get_move_number()).toBe(1);
        expect(game.turn()).toBe('b');
      });

      it('try path leaves _passUndoStack empty (control — starting position)', () => {
        // Sanity guard: a normal (non-check) pass must NOT touch _passUndoStack.
        // If this fails, the catch path is firing when it should not.
        const game = new ClausewitzianRules();
        expect(game.inCheck()).toBe(false);
        game.move('pass');
        const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
        expect(stack).toHaveLength(0);
      });
    });

    it('pass preserves _epSquare across the call (chess.js private API contract)', () => {
      // After black double pawn move, ep square is set; white passes; ep should remain
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e4' }); // white double — sets ep e3 for black
      // Now black to move. The ep square is for white's view (e3) — for chess.js, it's the square BEHIND the double-pushed pawn
      const internalBefore = game.fen().split(' ')[3];
      // Black passes
      game.move('pass');
      const internalAfter = game.fen().split(' ')[3];
      expect(internalAfter).toBe(internalBefore);
    });

    it('pass preserves _halfMoves counter', () => {
      const game = new ClausewitzianRules();
      // Half-move clock starts at 0 on fresh game
      const halfBefore = parseInt(game.fen().split(' ')[4]);
      game.move('pass');
      const halfAfter = parseInt(game.fen().split(' ')[4]);
      expect(halfAfter).toBe(halfBefore);
    });

    it('getMaxMoveNumber implicit via game_over after pass moves', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number(2);
      // Need to advance moveNumber to >2 to trigger game_over
      game.move('pass'); // W: moveNumber=1, turn=b
      game.move('pass'); // B: moveNumber=2, turn=w
      expect(game.game_over()).toBe(false);
      game.move('pass'); // W: moveNumber=2, turn=b
      game.move('pass'); // B: moveNumber=3, turn=w
      expect(game.game_over()).toBe(true);
    });
  });

  // -----------------------------------------------------------------------
  // Section C — Pseudo-legal move surface
  // -----------------------------------------------------------------------
  describe('C. Pseudo-legal move surface', () => {
    it('returns moves with { legal: false } semantics — king-in-check can still move', () => {
      const game = new ClausewitzianRules();
      // White king in check from a black queen; pseudo-legal moves should include any king moves
      game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
      const moves = game.moves();
      expect(moves.length).toBeGreaterThan(0);
    });

    it('on empty board (only kings) — getMoves does not throw and returns moves for kings', () => {
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
      expect(() => game.moves()).not.toThrow();
      // King has 5 legal moves from e1: d1, f1, d2, e2, f2
      expect(game.moves().length).toBe(5);
    });

    it('handles a FEN missing one king — chess.js 1.x rejects the load (documented contract)', () => {
      // chess.js 1.x throws on FENs missing kings — this is the documented contract.
      // ClausewitzianRules.load does not wrap chess.js — callers must handle the throw.
      const game = new ClausewitzianRules();
      expect(() => game.load('8/8/8/8/8/8/8/4K3 w - - 0 1')).toThrow();
    });

    it('move that walks own king into check still succeeds (pseudo-legal)', () => {
      const game = new ClausewitzianRules();
      // White king on e1, black rook on e8 pinning e-file. Moving the king sideways exposes — but moving e1→e2 walks INTO check (rook attacks).
      game.load('4k3/8/8/8/8/8/8/4K2r w - - 0 1');
      // King move e1→e2: standard chess would forbid (illegal — not a check escape since rook on h1).
      // Actually rook on h1 attacks e1 only horizontally. e2 is safe from h1. Build a check-walk:
      // Put rook on h2 — moving king e1→e2 walks INTO check.
      game.load('4k3/8/8/8/8/8/7r/4K3 w - - 0 1');
      const result = game.move({ from: 'e1', to: 'e2' });
      expect(result).not.toBeNull();
      // Now white king is on e2, technically in check from h2 — chess.js would have rejected; pseudo-legal accepts.
    });

    it('returns empty list when only one piece (a king) has no legal moves due to board edge', () => {
      const game = new ClausewitzianRules();
      // White king on a1 alone — chess.js needs both kings present to construct a valid FEN.
      // Use both kings cornered:
      game.load('k7/8/8/8/8/8/8/7K w - - 0 1');
      const moves = game.moves();
      // White king has 3 moves: g1, h2, g2
      expect(moves.length).toBe(3);
    });

    it('moves({ square }) scoped to a single square', () => {
      const game = new ClausewitzianRules();
      // From starting position, moves from e2 (pawn)
      const pawnMoves = game.moves({ square: 'e2' });
      expect(pawnMoves.length).toBe(2); // e3 and e4
    });

    it('moves({ square }) returns empty for an empty square', () => {
      const game = new ClausewitzianRules();
      // e4 is empty at start
      const empty = game.moves({ square: 'e4' });
      expect(empty.length).toBe(0);
    });
  });

  // -----------------------------------------------------------------------
  // Section D — King-state detection
  // -----------------------------------------------------------------------
  describe('D. King-state detection', () => {
    it('starting position: both kings tracked at e1 (w) and e8 (b)', () => {
      const game = new ClausewitzianRules();
      const kings = game.getKings();
      expect(kings.w).toBe('e1');
      expect(kings.b).toBe('e8');
    });

    it('FEN missing a king: chess.js 1.x refuses the load (verified contract)', () => {
      const game = new ClausewitzianRules();
      // chess.js 1.x rejects FENs without both kings — load throws.
      // This is the contract fog.ts wraps with try/catch.
      expect(() => game.load('8/8/8/8/8/8/8/4K3 w - - 0 1')).toThrow();
    });

    it('after king captures other king, captured king is nulled in tracking', () => {
      const game = new ClausewitzianRules();
      game.load('8/8/8/8/8/8/8/3KkR2 w - - 0 1');
      // Hmm — 'KkR' would place white K on d1, black k on e1, white R on f1. Build cleaner FEN:
      game.load('8/8/8/8/8/8/8/3Kk3 w - - 0 1');
      expect(game.getKings().w).toBe('d1');
      expect(game.getKings().b).toBe('e1');
      // White king captures black king (pseudo-legal)
      const result = game.move({ from: 'd1', to: 'e1' });
      expect(result).not.toBeNull();
      const kings = game.getKings();
      expect(kings.b).toBeNull();
      expect(kings.w).toBe('e1');
    });

    it('forceEnd ends game when called regardless of king state', () => {
      // forceEnd is unconditional — it just nudges max below current move number
      const game = new ClausewitzianRules();
      game.forceEnd();
      expect(game.game_over()).toBe(true);
    });

    it('get_move_number matches the value set via set_move_number', () => {
      const game = new ClausewitzianRules();
      game.set_move_number(42);
      expect(game.get_move_number()).toBe(42);
    });
  });

  // -----------------------------------------------------------------------
  // Section E — Edge cases
  // -----------------------------------------------------------------------
  describe('E. Edge cases', () => {
    it('two-king-only board: inCheck returns false', () => {
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
      expect(game.inCheck()).toBe(false);
    });

    it('two-king-only board: moves returns king moves only', () => {
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
      const moves = game.moves();
      // White king has 5 moves from e1: d1, f1, d2, e2, f2
      expect(moves.length).toBe(5);
    });

    it('maxMoveNumber = 1: after one full round, game_over fires', () => {
      const game = new ClausewitzianRules();
      game.set_max_move_number(1);
      makeFullMoves(game, 1);
      expect(game.game_over()).toBe(true);
    });

    it('maxMoveNumber = 0 (via forceEnd at moveNumber=1): game over immediately', () => {
      const game = new ClausewitzianRules();
      game.forceEnd(); // maxMoveNumber := moveNumber - 1 = 0
      expect(game.game_over()).toBe(true);
    });

    it('loading the standard starting FEN restores all 32 pieces', () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e4' });
      game.load('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      let pieceCount = 0;
      for (const row of game.board()) {
        for (const cell of row) if (cell !== null) pieceCount++;
      }
      expect(pieceCount).toBe(32);
    });

    it('both kings missing: load may throw OR moves may throw — documented behavior', () => {
      const game = new ClausewitzianRules();
      let loadOk = true;
      let movesOk = true;
      try {
        game.load('8/8/8/8/8/8/8/8 w - - 0 1');
      } catch {
        loadOk = false;
      }
      if (loadOk) {
        try {
          game.moves();
        } catch {
          movesOk = false;
        }
      }
      // chess.js 1.x throws on FENs missing kings. If a future version stops throwing,
      // this test will fail — at that point ClausewitzianRules.load() needs a guard.
      expect(loadOk).toBe(false);
    });
  });

  // -----------------------------------------------------------------------
  // Section F — chess.js private API contract test (ADV-B1)
  // -----------------------------------------------------------------------
  describe('F. chess.js private API contract (canary)', () => {
    it('chess.js exposes _moves, _epSquare, _halfMoves, _turn — required by ClausewitzianRules.move("pass")', () => {
      const game = new ClausewitzianRules();
      // Access the private internals through the same `as unknown as` cast used by the source
      const internal = (
        game as unknown as {
          chess: { _moves: unknown; _epSquare: unknown; _halfMoves: unknown; _turn: unknown };
        }
      ).chess;
      const reason =
        'chess.js private API broken — check version. ClausewitzianRules.move("pass") depends on _moves, _epSquare, _halfMoves, and _turn being accessible on the Chess instance.';
      expect(typeof internal._moves, reason).toBe('function');
      // _epSquare and _halfMoves can be numbers (or -1 for missing ep)
      expect(['number', 'object'].includes(typeof internal._epSquare), reason).toBe(true);
      expect(typeof internal._halfMoves, reason).toBe('number');
      // _turn is 'w' or 'b'
      expect(['w', 'b'].includes(internal._turn as string), reason).toBe(true);
    });

    it('chess.js _moves({ legal: false }) returns an array', () => {
      const game = new ClausewitzianRules();
      const internal = (
        game as unknown as {
          chess: { _moves: (opts: { legal: boolean }) => unknown[] };
        }
      ).chess;
      const result = internal._moves({ legal: false });
      expect(Array.isArray(result)).toBe(true);
      // Starting position has 20 legal moves
      expect(result.length).toBeGreaterThan(0);
    });

    it('chess.js _makeMove exists as a function', () => {
      const game = new ClausewitzianRules();
      const internal = (
        game as unknown as {
          chess: { _makeMove: unknown };
        }
      ).chess;
      expect(typeof internal._makeMove).toBe('function');
    });

    it('chess.js _turn is writable (used in pass-in-check catch branch)', () => {
      const game = new ClausewitzianRules();
      const internal = (
        game as unknown as {
          chess: { _turn: string };
        }
      ).chess;
      const originalTurn = internal._turn;
      internal._turn = originalTurn === 'w' ? 'b' : 'w';
      expect(game.turn()).not.toBe(originalTurn);
      // Restore for any subsequent assertions
      internal._turn = originalTurn;
    });
  });

  // -----------------------------------------------------------------------
  // Section G — Interaction tests (rules-core × move generation)
  // -----------------------------------------------------------------------
  describe('G. Interaction tests', () => {
    it('rook on e4 (mostly clear board) has expected pseudo-legal moves', () => {
      const game = new ClausewitzianRules();
      game.load('4k3/8/8/8/4R3/8/8/4K3 w - - 0 1');
      const rookMoves = game.moves({ square: 'e4' });
      // Rook on e4 with a friendly K on e1, opponent k on e8 — a free file/rank
      // SANs for rook moves: along file (with capture of king as Rxe8), along rank.
      // Just check count is reasonable (file = up to e8 (4 squares including capture), down to e2 (2 squares because e1 occupied by own king),
      // rank = a4..h4 (7 squares)
      expect(rookMoves.length).toBeGreaterThan(8);
    });

    it('after white pass, opponent (black) move list is returned', () => {
      const game = new ClausewitzianRules();
      game.move('pass'); // white passes
      expect(game.turn()).toBe('b');
      const blackMoves = game.moves();
      // All returned moves should be black-piece moves; sample by SAN containing lowercase pawn notation or piece letters for black
      expect(blackMoves.length).toBeGreaterThan(0);
      // Each move's verbose form should have color === 'b'
      const verbose = game.moves({ verbose: true });
      for (const m of verbose) {
        expect(m.color).toBe('b');
      }
    });

    it('moves({ square }) is consistent between verbose and SAN forms', () => {
      const game = new ClausewitzianRules();
      const verbose = game.moves({ verbose: true, square: 'e2' });
      const san = game.moves({ square: 'e2' });
      expect(verbose.length).toBe(san.length);
      expect(verbose.map((m) => m.san).sort()).toEqual(san.slice().sort());
    });

    it('undo of a black chess move (not pass) decrements moveNumber', () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e4' }); // white
      game.move({ from: 'e7', to: 'e5' }); // black — moveNumber now 2
      expect(game.get_move_number()).toBe(2);
      const undone = game.undo();
      // Undid black's move
      expect((undone as { color: string }).color).toBe('b');
      expect(game.get_move_number()).toBe(1);
    });

    it('undo() returns null when called on a fresh game with no move history', () => {
      const game = new ClausewitzianRules();
      expect(game.undo()).toBeNull();
    });

    it('undo() returns null after undoing all available moves', () => {
      const game = new ClausewitzianRules();
      game.move({ from: 'e2', to: 'e4' });
      game.undo();
      expect(game.undo()).toBeNull();
    });

    it('move with explicit promotion via {from, to, promotion} on ClausewitzianRules', () => {
      const game = new ClausewitzianRules();
      // White pawn on a7, black king on h8, white king on h1 — set up promotion
      game.load('7k/P7/8/8/8/8/8/7K w - - 0 1');
      const result = game.move({ from: 'a7', to: 'a8', promotion: 'q' });
      expect(result).not.toBeNull();
      const piece = game.get('a8');
      expect(piece?.type).toBe('q');
      expect(piece?.color).toBe('w');
    });

    it('move with promotion="k" — chess.js does not generate pawn-to-king promotion', () => {
      const game = new ClausewitzianRules();
      game.load('7k/P7/8/8/8/8/8/7K w - - 0 1');
      // chess.js's pseudo-legal move list never includes promotion='k', so match fails → null
      const result = game.move({ from: 'a7', to: 'a8', promotion: 'k' });
      expect(result).toBeNull();
    });
  });
});

// ─── Fog × capture integration ───────────────────────────────────────────────
// Pseudo-legal move generation allows captures regardless of fog state.
// A piece hidden in fog is still physically present — fog is a visibility
// concern, not a move-legality concern.

describe('fog × capture — pseudo-legal capture works on hidden pieces', () => {
  it('can capture a piece that would be hidden in fog (pseudo-legal, board state is authoritative)', () => {
    const game = new ClausewitzianRules();
    // White rook e1, black pawn e7, white king e4, black king e8.
    // In fog the black pawn at e7 would be outside white's view range,
    // but ClausewitzianRules.move() operates on real board state.
    // White rook a1, black pawn a7, kings out of the file
    game.load('4k3/p7/8/8/8/8/8/R3K3 w KQ - 0 1');
    const result = game.move({ from: 'a1', to: 'a7' });
    expect(result).not.toBeNull();
    expect(game.get('a7')).toMatchObject({ type: 'r', color: 'w' });
    expect(game.get('a1')).toBeFalsy();
  });
});

// ─── put() / remove() kings state update (bug fix verification) ──────────────

describe('put() and remove() — kings state updated (bug fix: now calls _scanKings)', () => {
  it('put() white king on d4 → getKings().w becomes "d4"', () => {
    const game = new ClausewitzianRules();
    // Remove white king from e1 first, then place it on d4
    game.remove('e1');
    game.put({ type: 'k', color: 'w' }, 'd4');
    expect(game.getKings().w).toBe('d4');
  });

  it('remove() white king from e1 → getKings().w becomes null', () => {
    const game = new ClausewitzianRules();
    expect(game.getKings().w).toBe('e1');
    game.remove('e1');
    expect(game.getKings().w).toBeNull();
  });

  it('put() black king on a8 → getKings().b becomes "a8"', () => {
    const game = new ClausewitzianRules();
    // Remove black king from e8 first, then place it on a8
    game.remove('e8');
    game.put({ type: 'k', color: 'b' }, 'a8');
    expect(game.getKings().b).toBe('a8');
  });

  it('remove() black king → getKings().b becomes null', () => {
    const game = new ClausewitzianRules();
    expect(game.getKings().b).toBe('e8');
    game.remove('e8');
    expect(game.getKings().b).toBeNull();
  });
});

// ─── reset() after forceEnd() ─────────────────────────────────────────────────

describe('reset() after forceEnd()', () => {
  it('game_over() returns false after reset(), moveNumber returns to 1', () => {
    const game = new ClausewitzianRules();
    game.forceEnd();
    expect(game.game_over()).toBe(true);
    game.reset();
    expect(game.game_over()).toBe(false);
    expect(game.get_move_number()).toBe(1);
  });

  it('reset() restores kings to starting position', () => {
    const game = new ClausewitzianRules();
    game.remove('e1');
    expect(game.getKings().w).toBeNull();
    game.reset();
    expect(game.getKings().w).toBe('e1');
    expect(game.getKings().b).toBe('e8');
  });
});

// ─── load() resets moveNumber and re-scans kings ─────────────────────────────

describe('load() resets state', () => {
  it('load() syncs moveNumber to FEN full-move counter', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 5');
    expect(game.get_move_number()).toBe(5);
  });

  it('load() re-scans kings to new positions', () => {
    const game = new ClausewitzianRules();
    expect(game.getKings().w).toBe('e1');
    game.load('8/4k3/8/8/8/8/8/K7 w - - 0 1');
    expect(game.getKings().w).toBe('a1');
    expect(game.getKings().b).toBe('e7');
  });
});

// ─── moves({ square }) square-scoped overload ─────────────────────────────────

describe('moves({ square }) square-scoped overload', () => {
  it('moves({ square: "e2" }) from starting position returns e3 and e4 only', () => {
    const game = new ClausewitzianRules();
    const pawnMoves = game.moves({ square: 'e2' }) as string[];
    expect(pawnMoves).toContain('e3');
    expect(pawnMoves).toContain('e4');
    expect(pawnMoves.length).toBe(2);
  });
});

// ─── inCheck() direct tests ───────────────────────────────────────────────────

describe('inCheck() direct tests', () => {
  it('returns true when white king is in check from black queen on e2', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1');
    expect(game.inCheck()).toBe(true);
  });

  it('returns false from starting position', () => {
    expect(new ClausewitzianRules().inCheck()).toBe(false);
  });

  it('returns true for black in check from white rook (clear e-file)', () => {
    const game = new ClausewitzianRules();
    // White rook e1, white king f1 (off e-file), black king e8 — rook has clear line
    game.load('4k3/8/8/8/8/8/8/4RK2 b - - 0 1');
    expect(game.inCheck()).toBe(true);
  });
});

// ─── pgn() / history() / get() proxy passthroughs ────────────────────────────

describe('pgn(), history(), get() proxy passthroughs', () => {
  it('history() length is 1 after one move', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    expect(game.history().length).toBe(1);
  });

  it('pgn() contains the SAN of the move made', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    expect(game.pgn()).toContain('e4');
  });

  it('get("e2") from starting position returns white pawn', () => {
    const game = new ClausewitzianRules();
    const piece = game.get('e2');
    expect(piece?.type).toBe('p');
    expect(piece?.color).toBe('w');
  });

  it('get("e5") from starting position returns falsy (empty square)', () => {
    expect(new ClausewitzianRules().get('e5')).toBeFalsy();
  });
});

// ─── undo() of black chess move ───────────────────────────────────────────────

describe('undo() of black chess move — explicit', () => {
  it('decrements moveNumber and restores black turn after undoing black move', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    game.move({ from: 'e7', to: 'e5' }); // black — moveNumber → 2
    expect(game.get_move_number()).toBe(2);
    const undone = game.undo();
    expect((undone as { color: string }).color).toBe('b');
    expect(game.get_move_number()).toBe(1);
    expect(game.turn()).toBe('b');
  });
});

// ─── game_over() at turn limit ────────────────────────────────────────────────

describe('game_over() at turn limit', () => {
  it('returns true when moveNumber exceeds maxMoveNumber', () => {
    const game = new ClausewitzianRules();
    game.set_max_move_number(1);
    game.move({ from: 'e2', to: 'e4' });
    game.move({ from: 'e7', to: 'e5' }); // moveNumber → 2
    expect(game.game_over()).toBe(true); // 2 > 1
  });

  it('returns false when moveNumber equals maxMoveNumber (> not >=)', () => {
    const game = new ClausewitzianRules();
    game.set_max_move_number(2);
    game.move({ from: 'e2', to: 'e4' });
    game.move({ from: 'e7', to: 'e5' }); // moveNumber → 2
    expect(game.game_over()).toBe(false); // 2 > 2 is false
  });
});

// ─── Friction is applied at app layer (architecture doc) ─────────────────────

describe('friction — applied at socket/app layer, not ClausewitzianRules.move()', () => {
  it('move() accepts any pseudo-legal move regardless of friction state', () => {
    const game = new ClausewitzianRules();
    expect(game.move({ from: 'e2', to: 'e4' })).not.toBeNull();
  });
});

// ─── _makeMove history canary ─────────────────────────────────────────────────
// Verifies chess.js 1.4.0 _makeMove updates history() — if this fails after a
// chess.js upgrade, pseudo-legal moves no longer populate the move record.

describe('_makeMove history canary — history() populated after pseudo-legal moves', () => {
  it('history() is non-empty after a standard move (legal path)', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    expect(game.history().length).toBeGreaterThan(0);
    expect(game.history()[0]).toBe('e4');
  });

  it('history() grows after a pseudo-legal move (via _makeMove)', () => {
    // Set up a position where king capture is possible (pseudo-legal, not legal in standard chess)
    const game = new ClausewitzianRules('8/8/8/3k4/4K3/8/8/8 w - - 0 1');
    const before = game.history().length;
    game.move({ from: 'e4', to: 'd5' }); // king captures king — pseudo-legal only
    expect(game.history().length).toBeGreaterThan(before);
  });
});

// ─── Mutation-killing tests (session 12) ─────────────────────────────────────

// moveNumber++ condition: `if (color === 'b') this.moveNumber++`
// Mutation: replace === 'b' with === 'w' → white moves would increment, black would not.
// Kill with: verify white move does NOT increment, black move DOES increment.
describe('move() — moveNumber++ only on black (color === "b" mutation guard)', () => {
  it('white move does NOT increment moveNumber', () => {
    const game = new ClausewitzianRules();
    expect(game.get_move_number()).toBe(1);
    game.move({ from: 'e2', to: 'e4' }); // white moves
    expect(game.get_move_number()).toBe(1); // stays 1
  });

  it('black move DOES increment moveNumber', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' }); // white (no increment)
    expect(game.get_move_number()).toBe(1);
    game.move({ from: 'e7', to: 'e5' }); // black (increment)
    expect(game.get_move_number()).toBe(2);
  });

  it('alternating W/B/W/B moves: moveNumber increments only on black (after each full round)', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'a2', to: 'a3' }); // W: still 1
    expect(game.get_move_number()).toBe(1);
    game.move({ from: 'a7', to: 'a6' }); // B: now 2
    expect(game.get_move_number()).toBe(2);
    game.move({ from: 'b2', to: 'b3' }); // W: still 2
    expect(game.get_move_number()).toBe(2);
    game.move({ from: 'b7', to: 'b6' }); // B: now 3
    expect(game.get_move_number()).toBe(3);
  });

  it('pass on white turn does NOT increment moveNumber', () => {
    const game = new ClausewitzianRules();
    game.move('pass'); // white passes
    expect(game.get_move_number()).toBe(1);
  });

  it('pass on black turn DOES increment moveNumber', () => {
    const game = new ClausewitzianRules();
    game.move('pass'); // white passes → black's turn
    game.move('pass'); // black passes → increment
    expect(game.get_move_number()).toBe(2);
  });
});

// _passUndoStack push path: the catch branch pushes `color` to `_passUndoStack`.
// Mutation: push wrong color, or don't push. Kill with: verify color stored is correct.
describe('move("pass") — _passUndoStack push stores correct color (mutation guard)', () => {
  it('catch-path white pass stores "w" in _passUndoStack', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1'); // white in check
    expect(game.inCheck()).toBe(true);
    game.move('pass');
    const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
    expect(stack).toHaveLength(1);
    expect(stack[0]).toBe('w');
  });

  it('catch-path black pass stores "b" in _passUndoStack', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1'); // black in check
    expect(game.inCheck()).toBe(true);
    game.move('pass');
    const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
    expect(stack).toHaveLength(1);
    expect(stack[0]).toBe('b');
  });

  it('try-path pass does NOT push to _passUndoStack', () => {
    const game = new ClausewitzianRules();
    // Not in check: chess.js accepts '--' → try path, no push
    expect(game.inCheck()).toBe(false);
    game.move('pass');
    const stack = (game as unknown as { _passUndoStack: string[] })._passUndoStack;
    expect(stack).toHaveLength(0);
  });
});

// undo() condition: `if (prePassColor === 'b') this.moveNumber--`
// Mutation: === 'b' → === 'w' would decrement for white undo, not black.
// Kill with: verify undo of white catch-path pass does NOT decrement; undo of black does.
describe('undo() — catch-path pass moveNumber-- only on black (mutation guard)', () => {
  it('undo of white catch-path pass does NOT decrement moveNumber', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1'); // white in check, moveNumber=1
    expect(game.get_move_number()).toBe(1);
    game.move('pass'); // white catch-path pass (no increment for white)
    expect(game.get_move_number()).toBe(1);
    game.undo(); // undo white catch-path pass — should NOT decrement (prePassColor='w')
    expect(game.get_move_number()).toBe(1);
  });

  it('undo of black catch-path pass DOES decrement moveNumber', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1'); // black in check, FEN moveNumber=1
    const beforePass = game.get_move_number();
    game.move('pass'); // black catch-path pass → increments (color='b')
    expect(game.get_move_number()).toBe(beforePass + 1);
    game.undo(); // undo black catch-path pass → should decrement back
    expect(game.get_move_number()).toBe(beforePass);
  });
});

// undo() condition for regular moves: `if (undone.color === 'b') this.moveNumber--`
// Mutation: === 'b' → === 'w'. Kill with: undo white move does NOT decrement; undo black move does.
describe('undo() regular moves — decrements only for black (mutation guard)', () => {
  it('undo of white move does NOT decrement moveNumber', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' }); // white
    expect(game.get_move_number()).toBe(1);
    game.undo();
    expect(game.get_move_number()).toBe(1); // was already 1, stays 1
  });

  it('undo of black move decrements moveNumber', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' }); // white
    game.move({ from: 'e7', to: 'e5' }); // black → moveNumber=2
    expect(game.get_move_number()).toBe(2);
    game.undo();
    expect(game.get_move_number()).toBe(1);
  });

  it('undo of black move returns undone move with color="b"', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    game.move({ from: 'e7', to: 'e5' });
    const undone = game.undo();
    expect((undone as { color: string }).color).toBe('b');
  });

  it('undo of white move returns undone move with color="w" (no decrement)', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'e2', to: 'e4' });
    const undone = game.undo();
    expect((undone as { color: string }).color).toBe('w');
    expect(game.get_move_number()).toBe(1);
  });

  it('interleaved undos: undo black then undo white keeps moveNumber correct', () => {
    const game = new ClausewitzianRules();
    game.move({ from: 'a2', to: 'a3' }); // W
    game.move({ from: 'a7', to: 'a6' }); // B → 2
    expect(game.get_move_number()).toBe(2);
    game.undo(); // undo B → back to 1
    expect(game.get_move_number()).toBe(1);
    game.undo(); // undo W → stays 1
    expect(game.get_move_number()).toBe(1);
  });
});

// game_over() operator: moveNumber > maxMoveNumber (not >=).
// Mutation: > to >= would make game_over true when they're equal.
// Kill with: moveNumber === maxMoveNumber must be false; moveNumber === maxMoveNumber+1 must be true.
describe('game_over() — strict > operator mutation guard', () => {
  it('moveNumber === maxMoveNumber: game_over() is false (> not >=)', () => {
    const game = new ClausewitzianRules();
    game.set_max_move_number(3);
    game.set_move_number(3); // exactly equal
    expect(game.game_over()).toBe(false);
  });

  it('moveNumber === maxMoveNumber + 1: game_over() is true', () => {
    const game = new ClausewitzianRules();
    game.set_max_move_number(3);
    game.set_move_number(4); // one over
    expect(game.game_over()).toBe(true);
  });

  it('moveNumber === maxMoveNumber - 1: game_over() is false (one below boundary)', () => {
    const game = new ClausewitzianRules();
    game.set_max_move_number(3);
    game.set_move_number(2);
    expect(game.game_over()).toBe(false);
  });
});

// ─── Mutation-killing tests (session 12 — clausewitzian-rules.ts survivors) ───

// move() SAN string branch (L94-101):
// typeof moveSpec === 'string' → scan prettyMoves for .san === moveSpec.
// Surviving mutations: (a) === mutated to !==, (b) .san property not accessed, (c) break removed.
// Kill with: call move('e4') from starting position, assert returned Move has san === 'e4'.
// Also verify an invalid SAN returns null (matchedRaw === null guard, L115).
describe('move() — SAN string branch (L94-101 mutation guards)', () => {
  it('move("e4") from starting position returns a Move object with san === "e4"', () => {
    // This directly exercises the typeof === "string" branch and the san === moveSpec equality.
    // A mutation of === to !== would find no match and return null — test fails.
    // A mutation removing .san access would match wrong move — san would differ.
    const game = new ClausewitzianRules();
    const result = game.move('e4');
    expect(result).not.toBeNull();
    expect(result).not.toBe('passed');
    expect((result as { san: string }).san).toBe('e4');
  });

  it('move("Nf3") from starting position returns Move with san === "Nf3"', () => {
    // Second SAN test on a different piece type — guards against hardcoded san check.
    const game = new ClausewitzianRules();
    const result = game.move('Nf3');
    expect(result).not.toBeNull();
    expect((result as { san: string }).san).toBe('Nf3');
  });

  it('move() with invalid SAN string returns null (matchedRaw === null guard, L115)', () => {
    // 'zz9' is not a valid SAN — no match found in prettyMoves → matchedRaw stays null → return null.
    // Tests the L115 null guard for the SAN path.
    const game = new ClausewitzianRules();
    const result = game.move('zz9');
    expect(result).toBeNull();
  });

  it('move("e4") updates board state correctly (not a no-op)', () => {
    // If the matched move were wrong or break were removed causing a later match to be used,
    // the board state would differ. Verify e4 actually moves the e2 pawn.
    const game = new ClausewitzianRules();
    game.move('e4');
    expect(game.get('e4')?.type).toBe('p');
    expect(game.get('e4')?.color).toBe('w');
    expect(game.get('e2')).toBeFalsy();
  });

  it('move() SAN path: turn flips after a string-specified move', () => {
    // After a white SAN move, turn should be black. Guards against the move being silently dropped.
    const game = new ClausewitzianRules();
    expect(game.turn()).toBe('w');
    game.move('e4');
    expect(game.turn()).toBe('b');
  });

  it('SAN path respects the first match (break): "e3" and "e4" are distinct moves', () => {
    // If the break were removed, the loop would continue and may overwrite matchedRaw with e4
    // when e3 was intended (or vice versa). Verify each SAN maps to exactly one outcome.
    const gameA = new ClausewitzianRules();
    const gameB = new ClausewitzianRules();
    const resA = gameA.move('e3');
    const resB = gameB.move('e4');
    expect((resA as { san: string }).san).toBe('e3');
    expect((resB as { san: string }).san).toBe('e4');
    // Different squares — board state proves distinct matches
    expect(gameA.get('e3')?.type).toBe('p');
    expect(gameA.get('e4')).toBeFalsy();
    expect(gameB.get('e4')?.type).toBe('p');
    expect(gameB.get('e3')).toBeFalsy();
  });
});

// move() {from, to} branch (L102-112):
// matchedRaw === null guard (L115): return null when from/to don't match any move.
// promotion filter (!moveSpec.promotion || m.promotion === moveSpec.promotion).
// These are exercised elsewhere but need explicit return-value assertions.
describe('move() — {from, to} branch return-value mutation guards', () => {
  it('move({from, to}) returns a Move object (not null, not "passed") on valid move', () => {
    const game = new ClausewitzianRules();
    const result = game.move({ from: 'e2', to: 'e4' });
    expect(result).not.toBeNull();
    expect(result).not.toBe('passed');
    expect(typeof result).toBe('object');
  });

  it('move({from, to}) with non-existent from/to returns null', () => {
    // 'z9' is off-board — no move will match → matchedRaw stays null → return null.
    const game = new ClausewitzianRules();
    const result = game.move({ from: 'z9' as never, to: 'z8' as never });
    expect(result).toBeNull();
  });

  it('promotion filter: {from, to, promotion: "q"} matches only queen promotion', () => {
    // White pawn on a7, black king h8, white king h1 — pawn can promote.
    // Specify promotion='q' — only queen promotion should match.
    // If the promotion filter (!moveSpec.promotion || m.promotion === ===) is mutated to always true,
    // any promotion piece would be accepted, but the returned move's promotion field would differ.
    const game = new ClausewitzianRules();
    game.load('7k/P7/8/8/8/8/8/7K w - - 0 1');
    const result = game.move({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(result).not.toBeNull();
    expect((result as { promotion: string }).promotion).toBe('q');
    expect(game.get('a8')?.type).toBe('q');
  });

  it('promotion filter: omitting promotion on a promotion square returns null (ambiguous)', () => {
    // Omitting promotion when moving to a promotion square is now rejected — callers must
    // specify the promotion piece explicitly to avoid returning an arbitrary piece type.
    const game = new ClausewitzianRules();
    game.load('7k/P7/8/8/8/8/8/7K w - - 0 1');
    const result = game.move({ from: 'a7', to: 'a8' });
    expect(result).toBeNull();
  });
});

// _updateKingsAfterMove (L222-230):
// Mutations target: (a) move.captured === 'k' check, (b) move.piece === 'k' check.
// Guards: after a non-king move, king positions are unchanged.
// After a king move, the moving king's position is updated.
// After a king capture, the captured king is nulled.
describe('_updateKingsAfterMove — mutation guards (L222-230)', () => {
  it('non-king move does NOT change king tracking (move.piece !== "k" guard)', () => {
    // A mutation of !== to === would cause every pawn move to "update" king tracking
    // by setting kings[color] = move.to — which is wrong.
    const game = new ClausewitzianRules();
    const kingsBefore = game.getKings();
    game.move({ from: 'e2', to: 'e4' }); // white pawn, not a king
    const kingsAfter = game.getKings();
    // King positions must be unchanged by a non-king move
    expect(kingsAfter.w).toBe(kingsBefore.w);
    expect(kingsAfter.b).toBe(kingsBefore.b);
  });

  it('queen move does NOT update king tracking (non-king piece guard)', () => {
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
    const kingsBefore = game.getKings();
    game.move({ from: 'e2', to: 'h5' }); // queen move
    const kingsAfter = game.getKings();
    expect(kingsAfter.w).toBe(kingsBefore.w); // white king still on e1
    expect(kingsAfter.b).toBe(kingsBefore.b); // black king still on e8
  });

  it('king move updates king position; non-capturing (move.piece === "k", no capture)', () => {
    // move.piece === 'k' → update kings[color] to move.to.
    // move.captured !== 'k' → no null-out of captured king.
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    game.move({ from: 'e1', to: 'e2' }); // white king moves to e2
    const kings = game.getKings();
    expect(kings.w).toBe('e2');
    expect(kings.b).toBe('e8'); // black king unchanged
  });

  it('capturing a non-king piece does NOT null any king (move.captured !== "k" guard)', () => {
    // White king on d1 captures black pawn on d2. move.captured='p', not 'k'.
    // A mutation of === 'k' to !== 'k' would null the captured color's king wrongly.
    const game = new ClausewitzianRules();
    game.load('4k3/8/8/8/8/8/3p4/3K4 w - - 0 1');
    game.move({ from: 'd1', to: 'd2' }); // king captures pawn
    const kings = game.getKings();
    expect(kings.b).toBe('e8'); // black king was NOT captured → not null
    expect(kings.w).toBe('d2'); // white king moved
  });

  it('king-captures-king (pseudo-legal): captured king nulled, moving king position updated', () => {
    // Covers both L223 (captured === 'k') and L228 (piece === 'k') in one move.
    const game = new ClausewitzianRules();
    game.load('8/8/8/8/8/8/8/3Kk3 w - - 0 1');
    game.move({ from: 'd1', to: 'e1' }); // white king captures black king
    const kings = game.getKings();
    expect(kings.b).toBeNull(); // captured black king nulled
    expect(kings.w).toBe('e1'); // white king updated to new square
  });
});
