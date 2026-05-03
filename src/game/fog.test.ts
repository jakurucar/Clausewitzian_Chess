import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  fenToGrid,
  gridToFenPos,
  updateFenPos,
  gridIndexToSquare,
  getMoves,
  runRangeTest,
  isThreatening,
  isThreatened,
  getVisibleGrid,
  getVisibleFEN,
} from './fog';
import { pieceCapabilitiesDefault, PieceCapabilities, PieceCapability } from './piece-config';

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const STARTING_POS = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

function emptyGrid(): string[][] {
  return Array.from({ length: 8 }, () => Array(8).fill('-'));
}

// ─── fenToGrid ───────────────────────────────────────────────────────────────

describe('fenToGrid', () => {
  it('starting position: grid[0][0] is "r" (a8)', () => {
    const grid = fenToGrid(STARTING_FEN);
    expect(grid[0][0]).toBe('r');
  });

  it('starting position: grid[7][7] is "R" (h1)', () => {
    const grid = fenToGrid(STARTING_FEN);
    expect(grid[7][7]).toBe('R');
  });

  it('starting position: empty squares on ranks 3-6 are "-"', () => {
    const grid = fenToGrid(STARTING_FEN);
    for (let row = 2; row <= 5; row++) {
      for (let col = 0; col < 8; col++) {
        expect(grid[row][col], `grid[${row}][${col}]`).toBe('-');
      }
    }
  });

  it('expands digit runs: rank "8" becomes eight "-" entries', () => {
    const fen = '8/8/8/8/8/8/8/8 w - - 0 1';
    const grid = fenToGrid(fen);
    for (let row = 0; row < 8; row++) {
      expect(grid[row].length).toBe(8);
      for (let col = 0; col < 8; col++) {
        expect(grid[row][col]).toBe('-');
      }
    }
  });

  it('throws "Problem parsing FEN, not enough lines found." for FEN with < 8 ranks', () => {
    const badFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1';
    expect(() => fenToGrid(badFen)).toThrow('Problem parsing FEN, not enough lines found.');
  });

  it('throws "Problem parsing FEN, failed to translate numbers correctly." for invalid rank', () => {
    const badFen = 'rnbqkbnrr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(() => fenToGrid(badFen)).toThrow(
      'Problem parsing FEN, failed to translate numbers correctly.',
    );
  });
});

// ─── gridToFenPos ────────────────────────────────────────────────────────────

describe('gridToFenPos', () => {
  it('round-trips starting position FEN position field', () => {
    const grid = fenToGrid(STARTING_FEN);
    const pos = gridToFenPos(grid);
    expect(pos).toBe(STARTING_POS);
  });

  it('collapses consecutive "-" entries: ["-","-","-","P","-","-","-","-"] → "3P4"', () => {
    const grid: string[][] = Array.from({ length: 8 }, () => Array(8).fill('-'));
    grid[0] = ['-', '-', '-', 'P', '-', '-', '-', '-'];
    const pos = gridToFenPos(grid);
    const firstRank = pos.split('/')[0];
    expect(firstRank).toBe('3P4');
  });

  it('no trailing slash in output', () => {
    const grid = fenToGrid(STARTING_FEN);
    const pos = gridToFenPos(grid);
    expect(pos.endsWith('/')).toBe(false);
  });

  it('throws for non-8x8 grid', () => {
    const badGrid: string[][] = Array.from({ length: 7 }, () => Array(8).fill('-'));
    expect(() => gridToFenPos(badGrid)).toThrow();
  });
});

// ─── updateFenPos ────────────────────────────────────────────────────────────

describe('updateFenPos', () => {
  it('replaces only field 0, preserves fields 1-5', () => {
    const newPos = '8/8/8/8/8/8/8/8';
    const updated = updateFenPos(newPos, STARTING_FEN);
    const fields = updated.split(' ');
    expect(fields[0]).toBe(newPos);
    expect(fields[1]).toBe('w');
    expect(fields[2]).toBe('KQkq');
    expect(fields[3]).toBe('-');
    expect(fields[4]).toBe('0');
    expect(fields[5]).toBe('1');
  });

  it('output is a valid FEN string with correct field count', () => {
    const newPos = '8/8/8/8/4P3/8/8/8';
    const updated = updateFenPos(newPos, STARTING_FEN);
    const fields = updated.split(' ');
    expect(fields.length).toBe(6);
    expect(fields[0]).toBe(newPos);
  });
});

// ─── gridIndexToSquare ───────────────────────────────────────────────────────

describe('gridIndexToSquare', () => {
  it('(0, 0) → "a8" — top-left of grid is rank 8, file a', () => {
    expect(gridIndexToSquare(0, 0)).toBe('a8');
  });

  it('(7, 7) → "h1" — bottom-right of grid is rank 1, file h', () => {
    expect(gridIndexToSquare(7, 7)).toBe('h1');
  });

  it('(0, 7) → "h8" — top-right of grid is rank 8, file h', () => {
    expect(gridIndexToSquare(0, 7)).toBe('h8');
  });

  it('(7, 0) → "a1" — bottom-left of grid is rank 1, file a', () => {
    expect(gridIndexToSquare(7, 0)).toBe('a1');
  });

  it('(0, 4) → "e8" — top row, fifth column is e8', () => {
    expect(gridIndexToSquare(0, 4)).toBe('e8');
  });

  it('(7, 4) → "e1" — bottom row, fifth column is e1', () => {
    expect(gridIndexToSquare(7, 4)).toBe('e1');
  });

  it('(3, 3) → "d5" — middle of board maps correctly', () => {
    expect(gridIndexToSquare(3, 3)).toBe('d5');
  });
});

// ─── getMoves ────────────────────────────────────────────────────────────────

describe('getMoves', () => {
  const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 0 3';
  const BLACK_TO_MOVE_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  const CAPTURE_AVAILABLE_FEN = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

  it('returns pseudo-legal moves for white from starting position', () => {
    const moves = getMoves(STARTING_FEN, 'w');
    expect(moves.length).toBe(20);
  });

  it('returns pseudo-legal moves for black from starting position', () => {
    const moves = getMoves(STARTING_FEN, 'b');
    expect(moves.length).toBe(20);
  });

  it('returns moves even in checkmate (legal moves = 0, pseudo-legal > 0)', () => {
    const moves = getMoves(CHECKMATE_FEN, 'w');
    expect(moves.length).toBeGreaterThan(0);
  });

  it('returns moves for the requested color regardless of whose turn it is in the FEN', () => {
    const whiteMoves = getMoves(BLACK_TO_MOVE_FEN, 'w');
    expect(whiteMoves.length).toBeGreaterThan(0);
    for (const m of whiteMoves) {
      expect(m.color).toBe('w');
    }
  });

  it('all returned move objects have a flags property', () => {
    const moves = getMoves(STARTING_FEN, 'w');
    for (const m of moves) {
      expect(typeof m.flags).toBe('string');
    }
  });

  it('capture moves have flags including "c"', () => {
    const moves = getMoves(CAPTURE_AVAILABLE_FEN, 'w');
    const captures = moves.filter((m) => m.flags.includes('c'));
    expect(captures.length).toBeGreaterThan(0);
    const exd5 = captures.find((m) => m.from === 'e4' && m.to === 'd5');
    expect(exd5).toBeDefined();
  });
});

// ─── runRangeTest ────────────────────────────────────────────────────────────

describe('runRangeTest', () => {
  function jammingCaps(jammingValue: number, viewRange = 2): PieceCapabilities {
    const cap: PieceCapability = {
      viewRange,
      sightStrength: 1,
      jammingValue,
      showThreatening: false,
      showThreatened: false,
      friction: true,
      value: 1,
    };
    return { P: cap, N: cap, B: cap, R: cap, Q: cap, K: cap, p: cap, n: cap, b: cap, r: cap, q: cap, k: cap };
  }

  it('returns [false, 0] when grid has no pieces at all (empty grid)', () => {
    expect(runRangeTest(emptyGrid(), 3, 3, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('returns [false, 0] when the only piece present is the opponent piece being tested', () => {
    const grid = emptyGrid();
    grid[3][3] = 'p';
    expect(runRangeTest(grid, 3, 3, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('returns [false, 0] when only enemy pieces exist (none are friendly)', () => {
    const grid = emptyGrid();
    grid[2][2] = 'p';
    grid[4][4] = 'r';
    expect(runRangeTest(grid, 3, 3, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('white pawn P at (5,3), opponent at (3,3): xDist=2, yDist=0; pawn viewRange=2 → [true, 0]', () => {
    const grid = emptyGrid();
    grid[5][3] = 'P';
    grid[3][3] = 'p';
    expect(runRangeTest(grid, 3, 3, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('friendly with viewRange=1, jammingValue=5 at (3,4), opponent at (3,3): xDist=0, yDist=1 → [true, 5]', () => {
    const grid = emptyGrid();
    const caps = jammingCaps(5, 1);
    grid[3][4] = 'R';
    grid[3][3] = 'p';
    expect(runRangeTest(grid, 3, 3, 'white', caps)).toEqual([true, 5]);
  });

  it('friendly with viewRange=1 at (1,1), opponent at (4,4): xDist=3, yDist=3; 3>1 → [false, 0]', () => {
    const grid = emptyGrid();
    grid[1][1] = 'R';
    grid[4][4] = 'p';
    expect(runRangeTest(grid, 4, 4, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('two friendly pieces in range with jammingValues 2 and 7 → [true, 7] (max wins)', () => {
    const grid = emptyGrid();
    const baseCap: PieceCapability = { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 };
    const cap2: PieceCapability = { ...baseCap, viewRange: 3, jammingValue: 2 };
    const cap7: PieceCapability = { ...baseCap, viewRange: 3, jammingValue: 7 };
    const mixedCaps: PieceCapabilities = {
      P: baseCap, N: baseCap, B: baseCap, K: baseCap,
      p: baseCap, n: baseCap, b: baseCap, k: baseCap,
      R: cap2, r: baseCap, Q: cap7, q: baseCap,
    };
    grid[4][4] = 'R';
    grid[4][6] = 'Q';
    grid[4][3] = 'p';
    expect(runRangeTest(grid, 4, 3, 'white', mixedCaps)).toEqual([true, 7]);
  });

  it('friendly pawn exactly at boundary (xDist === viewRange) is counted as in range', () => {
    const grid = emptyGrid();
    grid[5][3] = 'P';
    grid[3][3] = 'p';
    expect(runRangeTest(grid, 3, 3, 'white', pieceCapabilitiesDefault)[0]).toBe(true);
  });

  it('friendly piece one step outside boundary is NOT counted', () => {
    const grid = emptyGrid();
    grid[6][3] = 'P';
    grid[3][3] = 'p';
    expect(runRangeTest(grid, 3, 3, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('diagonal: both xDist and yDist must be ≤ viewRange — (2,2) vs (4,4) with pawn viewRange=2 → in range', () => {
    const grid = emptyGrid();
    grid[2][2] = 'P';
    grid[4][4] = 'p';
    expect(runRangeTest(grid, 4, 4, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('diagonal: if yDist exceeds viewRange, out of range even if xDist is fine', () => {
    const grid = emptyGrid();
    grid[4][2] = 'N';
    grid[4][5] = 'p';
    expect(runRangeTest(grid, 4, 5, 'white', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('black player: lowercase pieces are friendly, uppercase are enemy', () => {
    const grid = emptyGrid();
    grid[3][4] = 'p';
    grid[3][3] = 'P';
    expect(runRangeTest(grid, 3, 3, 'black', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('black player: uppercase pieces do not count as friendly', () => {
    const grid = emptyGrid();
    grid[3][4] = 'P';
    grid[3][3] = 'K';
    expect(runRangeTest(grid, 3, 3, 'black', pieceCapabilitiesDefault)).toEqual([false, 0]);
  });

  it('returns a tuple of exactly two elements', () => {
    const result = runRangeTest(emptyGrid(), 4, 4, 'white', pieceCapabilitiesDefault);
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(2);
  });
});

// ─── isThreatening ───────────────────────────────────────────────────────────

describe('isThreatening', () => {
  const FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';

  it('returns false when showThreatening is false on the attacked piece (default caps)', () => {
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    expect(isThreatening(blackMoves, 'd5', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('returns true when showThreatening is true on the attacked piece (custom caps)', () => {
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], showThreatening: true },
    };
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    expect(isThreatening(blackMoves, 'd5', customCaps, game)).toBe(true);
  });

  it('returns false when the opponent piece has no capture moves from its square', () => {
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    expect(isThreatening(blackMoves, 'e8', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('returns false when theirMoves is empty', () => {
    const game = new Chess(FEN);
    expect(isThreatening([], 'd5', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('checks showThreatening on the attacked piece, not on the attacker', () => {
    // showThreatening: true only on the attacker (p), not the attacked piece (P)
    // must still return false — the flag is read from the attacked piece
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      p: { ...pieceCapabilitiesDefault['p'], showThreatening: true },
    };
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    expect(isThreatening(blackMoves, 'd5', customCaps, game)).toBe(false);
  });
});

// ─── isThreatened ────────────────────────────────────────────────────────────

describe('isThreatened', () => {
  const FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';

  it('returns false when showThreatened is false on the attacking piece (default caps)', () => {
    const whiteMoves = getMoves(FEN, 'w');
    const game = new Chess(FEN);
    expect(isThreatened(whiteMoves, 'd5', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('returns true when showThreatened is true on the attacking piece (custom caps)', () => {
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], showThreatened: true },
    };
    const whiteMoves = getMoves(FEN, 'w');
    const game = new Chess(FEN);
    expect(isThreatened(whiteMoves, 'd5', customCaps, game)).toBe(true);
  });

  it('returns false when no friendly piece is attacking the target square', () => {
    const whiteMoves = getMoves(FEN, 'w');
    const game = new Chess(FEN);
    expect(isThreatened(whiteMoves, 'e8', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('returns false when myMoves is empty', () => {
    const game = new Chess(FEN);
    expect(isThreatened([], 'd5', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('checks showThreatened on the attacker (m.from piece), not on the target', () => {
    // showThreatened: true only on the target (p at d5), not the attacker (P at e4)
    // must still return false — the flag is read from the attacker
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      p: { ...pieceCapabilitiesDefault['p'], showThreatened: true },
    };
    const whiteMoves = getMoves(FEN, 'w');
    const game = new Chess(FEN);
    expect(isThreatened(whiteMoves, 'd5', customCaps, game)).toBe(false);
  });
});

// ─── getVisibleGrid ──────────────────────────────────────────────────────────

describe('getVisibleGrid', () => {
  it('single black pawn at e7, white pawn at e5 — black pawn is visible', () => {
    const grid = emptyGrid();
    grid[1][4] = 'p'; // e7
    grid[3][4] = 'P'; // e5
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    expect(getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)[1][4]).toBe('p');
  });

  it('single black pawn at e7, no white pieces — black pawn is hidden', () => {
    const grid = emptyGrid();
    grid[1][4] = 'p'; // e7, no white pieces
    const fen = '8/4p3/8/8/8/8/8/8 w - - 0 1';
    expect(getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)[1][4]).toBe('-');
  });

  it('black rook at h8, white pawn at g6 (xDist=2, yDist=1) — black rook is visible', () => {
    const grid = emptyGrid();
    grid[0][7] = 'r'; // h8
    grid[2][6] = 'P'; // g6
    const fen = '7r/8/6P1/8/8/8/8/8 w - - 0 1';
    expect(getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)[0][7]).toBe('r');
  });

  it('black rook at h8, white pawn at e5 (xDist=3, yDist=3) — black rook is hidden', () => {
    const grid = emptyGrid();
    grid[0][7] = 'r'; // h8
    grid[3][4] = 'P'; // e5
    const fen = '7r/8/8/4P3/8/8/8/8 w - - 0 1';
    expect(getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)[0][7]).toBe('-');
  });

  it('own pieces are never hidden — white player always sees all white pieces', () => {
    const grid = emptyGrid();
    grid[7][4] = 'K';
    grid[6][4] = 'P';
    grid[7][3] = 'Q';
    const fen = '8/8/8/8/8/8/4P3/3QK3 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[7][4]).toBe('K');
    expect(result[6][4]).toBe('P');
    expect(result[7][3]).toBe('Q');
  });

  it('empty squares remain empty in the output', () => {
    const grid = emptyGrid();
    grid[7][4] = 'K';
    grid[0][4] = 'k';
    const fen = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        if (grid[i][j] === '-') expect(result[i][j]).toBe('-');
      }
    }
  });

  it('input grid is not mutated', () => {
    const grid = emptyGrid();
    grid[1][4] = 'p';
    grid[3][4] = 'P';
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    const before = JSON.stringify(grid);
    getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(JSON.stringify(grid)).toBe(before);
  });

  it('output is a deep copy — modifying it does not affect the input grid', () => {
    const grid = emptyGrid();
    grid[1][4] = 'p';
    grid[3][4] = 'P';
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    result[3][4] = 'Q';
    expect(grid[3][4]).toBe('P');
  });
});

// ─── getVisibleFEN ───────────────────────────────────────────────────────────

describe('getVisibleFEN', () => {
  it('starting position — white player sees own pieces, all black pieces hidden', () => {
    const result = getVisibleFEN(STARTING_FEN, 'white', pieceCapabilitiesDefault);
    expect(result.split(' ')[0]).toBe('8/8/8/8/8/8/PPPPPPPP/RNBQKBNR');
  });

  it('fields 2-6 of the FEN are unchanged in the output', () => {
    const result = getVisibleFEN(STARTING_FEN, 'white', pieceCapabilitiesDefault);
    const fields = result.split(' ');
    const original = STARTING_FEN.split(' ');
    for (let i = 1; i <= 5; i++) {
      expect(fields[i]).toBe(original[i]);
    }
  });

  it('starting position — black player sees own pieces, all white pieces hidden', () => {
    const result = getVisibleFEN(STARTING_FEN, 'black', pieceCapabilitiesDefault);
    expect(result.split(' ')[0]).toBe('rnbqkbnr/pppppppp/8/8/8/8/8/8');
  });

  it('empty board FEN returns the same position field', () => {
    const emptyFEN = '8/8/8/8/8/8/8/8 w - - 0 1';
    const result = getVisibleFEN(emptyFEN, 'white', pieceCapabilitiesDefault);
    expect(result.split(' ')[0]).toBe('8/8/8/8/8/8/8/8');
  });

  it('piece in range — white pawn at e3, black pawn at e5: black pawn visible to white', () => {
    // P at grid[5][4] = e3; p at grid[3][4] = e5
    // xDist = |5-3| = 2 <= pawn viewRange 2 → in range → p visible
    const fen = '4k3/8/8/4p3/8/4P3/8/4K3 w - - 0 1';
    const result = getVisibleFEN(fen, 'white', pieceCapabilitiesDefault);
    const ranks = result.split(' ')[0].split('/');
    expect(ranks[3]).toBe('4p3'); // rank 5, index 3 in position string
  });

  it('output is always a valid FEN string with 6 space-separated fields', () => {
    const fens = [
      STARTING_FEN,
      '8/8/8/8/8/8/8/8 w - - 0 1',
      '4k3/8/8/4p3/8/4P3/8/4K3 w - - 0 1',
    ];
    for (const fen of fens) {
      const result = getVisibleFEN(fen, 'white', pieceCapabilitiesDefault);
      const fields = result.split(' ');
      expect(fields).toHaveLength(6);
      expect(fields[0]).toMatch(/^[rnbqkpRNBQKP1-8/]+$/);
    }
  });
});
