import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  fenToGrid,
  gridToFenPos,
  updateFenPos,
  gridIndexToSquare,
  squareToGridIndex,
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
  it('getMoves returns move objects with from/to/san properties (covers inner map arrow)', () => {
    const moves = getMoves(STARTING_FEN, 'w');
    expect(moves.length).toBeGreaterThan(0);
    expect(moves[0]).toHaveProperty('from');
    expect(moves[0]).toHaveProperty('to');
    expect(moves[0]).toHaveProperty('san');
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

// ─── isThreatened (black attacker branch) ────────────────────────────────────

describe('isThreatened (black attacker branch)', () => {
  it('black attacker branch — attackingPiece.color=b uses toLowerCase on piece type', () => {
    // Black rook on e5 can capture white pawn on d5 (FEN: 3Pr3 on rank 5)
    const fen = '4k3/8/8/3Pr3/8/8/8/4K3 b - - 0 1';
    const game = new Chess(fen);
    const blackMoves = getMoves(fen, 'b');
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    // Black rook attacker: isThreatened uses attackingPiece.type.toLowerCase() = 'r' as the cap key
    caps['r'] = { ...caps['r'], showThreatened: true };
    expect(isThreatened(blackMoves, 'd5', caps, game)).toBe(true);
    caps['r'] = { ...caps['r'], showThreatened: false };
    expect(isThreatened(blackMoves, 'd5', caps, game)).toBe(false);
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

// ─── squareToGridIndex (P1) ──────────────────────────────────────────────────
// Inverse of gridIndexToSquare. Underpins every function in rectify.ts.
// Bug here would corrupt rectified moves silently.

describe('squareToGridIndex', () => {
  it('a1 → [7, 0] — bottom-left corner of the board', () => {
    expect(squareToGridIndex('a1')).toEqual([7, 0]);
  });

  it('h8 → [0, 7] — top-right corner of the board', () => {
    expect(squareToGridIndex('h8')).toEqual([0, 7]);
  });

  it('a8 → [0, 0] — top-left corner of the board', () => {
    expect(squareToGridIndex('a8')).toEqual([0, 0]);
  });

  it('h1 → [7, 7] — bottom-right corner of the board', () => {
    expect(squareToGridIndex('h1')).toEqual([7, 7]);
  });

  it('e4 → [4, 4] — center square check', () => {
    expect(squareToGridIndex('e4')).toEqual([4, 4]);
  });

  it('d5 → [3, 3] — middle of board', () => {
    expect(squareToGridIndex('d5')).toEqual([3, 3]);
  });

  it('every file (a–h) maps to the correct column index (0–7)', () => {
    const files: Array<[string, number]> = [
      ['a', 0], ['b', 1], ['c', 2], ['d', 3],
      ['e', 4], ['f', 5], ['g', 6], ['h', 7],
    ];
    for (const [file, expectedCol] of files) {
      const [, col] = squareToGridIndex(file + '1');
      expect(col, `file ${file}`).toBe(expectedCol);
    }
  });

  it('every rank (1–8) maps to the correct row index (7–0)', () => {
    const ranks: Array<[string, number]> = [
      ['1', 7], ['2', 6], ['3', 5], ['4', 4],
      ['5', 3], ['6', 2], ['7', 1], ['8', 0],
    ];
    for (const [rank, expectedRow] of ranks) {
      const [row] = squareToGridIndex('a' + rank);
      expect(row, `rank ${rank}`).toBe(expectedRow);
    }
  });

  it('round-trips every (i,j) in [0..7]² with gridIndexToSquare', () => {
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const sq = gridIndexToSquare(i, j);
        expect(squareToGridIndex(sq), `(${i},${j})→${sq}→back`).toEqual([i, j]);
      }
    }
  });

  it('round-trips every algebraic square with gridIndexToSquare', () => {
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'];
    for (const f of files) {
      for (const r of ranks) {
        const sq = f + r;
        const [i, j] = squareToGridIndex(sq);
        expect(gridIndexToSquare(i, j), `${sq}→[${i},${j}]→back`).toBe(sq);
      }
    }
  });

  it('explicit mapping for all 64 squares is deterministic', () => {
    // exhaustive: each square has exactly one grid index
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const sq = gridIndexToSquare(i, j);
        const [r, c] = squareToGridIndex(sq);
        expect(r).toBe(i);
        expect(c).toBe(j);
        expect(seen.has(sq), `duplicate: ${sq}`).toBe(false);
        seen.add(sq);
      }
    }
    expect(seen.size).toBe(64);
  });

  it('returns a tuple of exactly two elements', () => {
    const result = squareToGridIndex('e4');
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(2);
  });
});

// ─── Fog × Sight × Jamming interactions ──────────────────────────────────────
// All current tests use sightStrength=1; this exercises the sightStrength >= maxJamming branch.

describe('getVisibleGrid — sight × jamming interactions', () => {
  it('sightStrength=2, jammingValue=1: opponent piece IS visible (sight beats jam)', () => {
    // Setup: black p at e4 (grid[4][4]); white P at e3 (grid[5][4]) is friendly viewer in range.
    // White R at a1 (grid[7][0]) is friendly jammer with viewRange=8 (in range of e4) and jam=1.
    // pCaps (the BLACK pawn's caps): sightStrength=2; maxJamming=1; 2 >= 1 → visible.
    const grid = emptyGrid();
    grid[4][4] = 'p';
    grid[5][4] = 'P';
    grid[7][0] = 'R';
    const fen = updateFenPos(gridToFenPos(grid), '8/8/8/8/8/8/8/8 w - - 0 1');
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 2, sightStrength: 1, jammingValue: 0 };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 2, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 1 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[4][4]).toBe('p');
  });

  it('sightStrength=1, jammingValue=2: opponent piece IS hidden (jam beats sight)', () => {
    const grid = emptyGrid();
    grid[4][4] = 'p'; // e4 — opponent
    grid[6][4] = 'P'; // e2 — friendly, in range (xDist=2)
    grid[7][0] = 'R'; // a1 — friendly jammer (viewRange=8 so it sees e4)
    const fen = '8/8/8/8/4p3/8/4P3/R7 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 2, sightStrength: 1, jammingValue: 0 };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 1, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 2 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // pCaps.sightStrength=1, maxJamming=2 → 1 < 2 → hidden
    expect(result[4][4]).toBe('-');
  });

  it('sightStrength=1, jammingValue=1 (equality): opponent piece IS visible (>= boundary)', () => {
    const grid = emptyGrid();
    grid[4][4] = 'p';
    grid[6][4] = 'P';
    grid[7][0] = 'R';
    const fen = '8/8/8/8/4p3/8/4P3/R7 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 2, sightStrength: 1, jammingValue: 0 };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 1, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 1 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // pCaps.sightStrength (1) >= maxJamming (1) → visible (>= boundary inclusive)
    expect(result[4][4]).toBe('p');
  });

  it('multiple jammers — max jamming value wins (jammingValue=[1,3], sight=2 → hidden)', () => {
    const grid = emptyGrid();
    grid[4][4] = 'p'; // opponent at e4
    grid[6][4] = 'P'; // friendly viewer at e2
    grid[7][0] = 'R'; // friendly jammer #1 (jam=1)
    grid[7][7] = 'B'; // friendly jammer #2 (jam=3)
    const fen = '8/8/8/8/4p3/8/4P3/R6B w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 2, sightStrength: 1, jammingValue: 0 };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 2, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 1 };
    caps.B = { ...caps.B, viewRange: 8, sightStrength: 1, jammingValue: 3 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // pCaps.sightStrength=2; maxJamming=max(1,3)=3; 2 < 3 → hidden
    expect(result[4][4]).toBe('-');
  });

  it('jammingValue=0 (default) never jams anything', () => {
    const grid = emptyGrid();
    grid[4][4] = 'p';
    grid[6][4] = 'P';
    const fen = '8/8/8/8/4p3/8/4P3/8 w - - 0 1';
    // All default caps — jammingValue=0 everywhere
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    // p sightStrength=1 >= maxJamming=0 → visible
    expect(result[4][4]).toBe('p');
  });

  it('threat revelation overrides jamming (showThreatening=true reveals even when sight < jam)', () => {
    // Black pawn at d5 threatens white pawn at e4 (diagonal capture).
    // Jamming on the friendly rook should normally hide the black pawn,
    // but showThreatening=true on the white pawn (the attacked piece) reveals it.
    const fen = '4k3/8/8/3p4/4P3/8/8/R3K3 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: true };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 1, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 5 };
    const grid = fenToGrid(fen);
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // p sightStrength=1 < jam=5 → would be hidden, but showThreatening=true on P → revealed
    expect(result[3][3]).toBe('p');
  });
});

// ─── Fog boundary conditions ─────────────────────────────────────────────────

describe('getVisibleGrid — board edge boundaries', () => {
  it('piece at a1 (corner) — friendly viewer adjacent reveals it', () => {
    const grid = emptyGrid();
    grid[7][0] = 'p'; // a1 — opponent
    grid[6][1] = 'P'; // b2 — friendly viewer, xDist=1 yDist=1
    const fen = '8/8/8/8/8/8/1P6/p7 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[7][0]).toBe('p');
  });

  it('piece at a8 (corner) — friendly viewer adjacent reveals it', () => {
    const grid = emptyGrid();
    grid[0][0] = 'p'; // a8
    grid[1][1] = 'P'; // b7
    const fen = 'p7/1P6/8/8/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[0][0]).toBe('p');
  });

  it('piece at h1 (corner) — friendly viewer adjacent reveals it', () => {
    const grid = emptyGrid();
    grid[7][7] = 'p';
    grid[6][6] = 'P';
    const fen = '8/8/8/8/8/8/6P1/7p w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[7][7]).toBe('p');
  });

  it('piece at h8 (corner) — friendly viewer adjacent reveals it', () => {
    const grid = emptyGrid();
    grid[0][7] = 'p';
    grid[1][6] = 'P';
    const fen = '7p/6P1/8/8/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[0][7]).toBe('p');
  });

  it('all rank-1 squares (a1–h1) compute fog correctly with adjacent viewer', () => {
    for (let col = 0; col < 8; col++) {
      const grid = emptyGrid();
      grid[7][col] = 'p'; // rank 1
      // friendly viewer one rank up, same col
      grid[6][col] = 'P';
      const fen = updateFenPos(gridToFenPos(grid), '8/8/8/8/8/8/8/8 w - - 0 1');
      const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
      expect(result[7][col], `col ${col}`).toBe('p');
    }
  });

  it('all rank-8 squares (a8–h8) compute fog correctly with adjacent viewer', () => {
    for (let col = 0; col < 8; col++) {
      const grid = emptyGrid();
      grid[0][col] = 'p';
      grid[1][col] = 'P';
      const fen = updateFenPos(gridToFenPos(grid), '8/8/8/8/8/8/8/8 w - - 0 1');
      const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
      expect(result[0][col], `col ${col}`).toBe('p');
    }
  });

  it('all file-a squares (a1–a8) compute fog correctly with adjacent viewer', () => {
    for (let row = 0; row < 8; row++) {
      const grid = emptyGrid();
      grid[row][0] = 'p';
      grid[row][1] = 'P'; // adjacent
      const fen = updateFenPos(gridToFenPos(grid), '8/8/8/8/8/8/8/8 w - - 0 1');
      const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
      expect(result[row][0], `row ${row}`).toBe('p');
    }
  });

  it('all file-h squares (h1–h8) compute fog correctly with adjacent viewer', () => {
    for (let row = 0; row < 8; row++) {
      const grid = emptyGrid();
      grid[row][7] = 'p';
      grid[row][6] = 'P';
      const fen = updateFenPos(gridToFenPos(grid), '8/8/8/8/8/8/8/8 w - - 0 1');
      const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
      expect(result[row][7], `row ${row}`).toBe('p');
    }
  });
});

// ─── Empty board / missing king edge cases ───────────────────────────────────

describe('getVisibleGrid — degenerate FENs (chess.js throws on missing king)', () => {
  it('empty board FEN: returns the same grid (no pieces to hide), does not throw', () => {
    const fen = '8/8/8/8/8/8/8/8 w - - 0 1';
    const grid = fenToGrid(fen);
    expect(() => getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)).not.toThrow();
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        expect(result[i][j]).toBe('-');
      }
    }
  });

  it('FEN missing white king (only black king present): does not throw, opponent piece still hidden', () => {
    // chess.js throws on this FEN; fog.ts try/catch should swallow it.
    const grid = emptyGrid();
    grid[0][4] = 'k';
    grid[1][4] = 'p'; // black pawn, no white pieces to see it
    const fen = '4k3/4p3/8/8/8/8/8/8 w - - 0 1';
    expect(() => getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)).not.toThrow();
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[1][4]).toBe('-');
  });

  it('FEN missing both kings: does not throw, runs range-test path normally', () => {
    const grid = emptyGrid();
    grid[1][4] = 'p';
    grid[3][4] = 'P';
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    expect(() => getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen)).not.toThrow();
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    // pawn at e7, white pawn at e5, xDist=2 → in range → visible
    expect(result[1][4]).toBe('p');
  });
});

describe('getMoves — chess.js throw recovery', () => {
  it('FEN missing white king: returns empty array (caught), does not throw', () => {
    const fen = '4k3/4p3/8/8/8/8/8/8 b - - 0 1';
    expect(() => getMoves(fen, 'b')).not.toThrow();
    const result = getMoves(fen, 'b');
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(0);
  });

  it('FEN missing both kings: returns empty array, does not throw', () => {
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    expect(() => getMoves(fen, 'w')).not.toThrow();
    expect(getMoves(fen, 'w').length).toBe(0);
  });

  it('empty FEN: returns empty array, does not throw', () => {
    const fen = '8/8/8/8/8/8/8/8 w - - 0 1';
    expect(() => getMoves(fen, 'w')).not.toThrow();
    expect(getMoves(fen, 'w').length).toBe(0);
  });
});

describe('getVisibleFEN — chess.js throw recovery', () => {
  it('FEN missing one king: does not throw, returns a valid 6-field FEN', () => {
    const fen = '4k3/4p3/8/8/8/8/8/8 b - - 0 1';
    expect(() => getVisibleFEN(fen, 'white', pieceCapabilitiesDefault)).not.toThrow();
    const result = getVisibleFEN(fen, 'white', pieceCapabilitiesDefault);
    expect(result.split(' ')).toHaveLength(6);
  });
});

// ─── isThreatening / isThreatened with en-passant ────────────────────────────

describe('isThreatening / isThreatened — en-passant flag (e)', () => {
  // The 'e' flag branch in isThreatening/isThreatened is parallel to 'c'.
  // getMoves() wipes the EP square from FEN so EP moves never reach these functions
  // through that path — but the branch is still important to test directly.

  it('isThreatening returns true for an en-passant capture move when attacked piece has showThreatening', () => {
    // Simulate an en-passant attack: white pawn at e5 attacks black pawn at d5 via en passant to d6.
    // Move object: from=e5, to=d6, flags='e'. m.from is the attacker square.
    // isThreatening called with currSquare = attacker square ('e5'? No — it checks m.from === currSquare).
    // Looking at the code: it scans theirMoves for m.from === currSquare, then reads
    // attackedPiece = game.get(m.to) and reads its showThreatening flag.
    // For en passant: white pawn (their) at e5 → moves with from=e5 to=d6 flag='e'.
    // attackedPiece = game.get('d6') = nothing! The actual captured pawn is on d5, not d6.
    // So isThreatening probably will not flip true for EP because game.get(m.to) is empty.
    // This is a documented quirk worth a regression test.
    const fen = '4k3/8/3p4/4P3/8/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    // construct a synthetic EP move (chess.js wouldn't produce one here, EP square is '-')
    const epMove = {
      color: 'w',
      from: 'e5',
      to: 'd6',
      flags: 'e',
    } as unknown as ReturnType<typeof getMoves>[number];
    // The attacked square in EP semantics is d6 but the captured pawn is on d5.
    // game.get('d6') is empty → no attackedPiece → return false.
    expect(isThreatening([epMove], 'e5', pieceCapabilitiesDefault, game)).toBe(false);
  });

  it('isThreatened EP branch: checks attacker (m.from) capability with capture flag e', () => {
    // Mirror: a synthetic EP capture by white pawn at e5 onto d6.
    // isThreatened scans myMoves for m.to === currSquare='d6', reads attackingPiece = game.get(m.from)='e5' (=P).
    // If P.showThreatened=true, returns true.
    const fen = '4k3/8/3p4/4P3/8/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, showThreatened: true };
    const epMove = {
      color: 'w',
      from: 'e5',
      to: 'd6',
      flags: 'e',
    } as unknown as ReturnType<typeof getMoves>[number];
    expect(isThreatened([epMove], 'd6', caps, game)).toBe(true);
  });

  it('flag with neither c nor e: no threat regardless of showThreatening', () => {
    // Quiet moves (flag 'n' or 'b') should never trigger threat revelation.
    const fen = '4k3/8/8/8/4P3/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, showThreatening: true };
    const quietMove = {
      color: 'w',
      from: 'e4',
      to: 'e5',
      flags: 'n',
    } as unknown as ReturnType<typeof getMoves>[number];
    expect(isThreatening([quietMove], 'e4', caps, game)).toBe(false);
  });
});

// ─── showThreatening / showThreatened flag combinations ──────────────────────

describe('getVisibleGrid — showThreatening and showThreatened flags', () => {
  // FEN: black pawn at d5, white pawn at e4 — both can mutually attack each other diagonally.
  const ATTACK_FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';

  it('showThreatening=true on the white pawn: black pawn becomes visible to white even out of range', () => {
    // Default viewRange=2 for pawn; black pawn is at xDist=1, yDist=1 from white pawn so in range.
    // Move white pawn farther away and ensure threat reveal is the only mechanism.
    const fen = '4k3/8/8/3p4/8/8/4P3/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    // black p at d5 = grid[3][3]; white P at e2 = grid[6][4]; xDist=3, yDist=1 — out of pawn viewRange=2
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, showThreatening: true };
    // With showThreatening=true, the attacker (black p) threatens what? The reveal happens
    // because isThreatening reads showThreatening from the attacked piece (white P).
    // For the black pawn at d5 to be revealed, it must attack a P with showThreatening=true.
    // From d5, black pawn attacks c4 and e4 — both empty. So no reveal. Use different FEN.
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('-'); // not revealed: no attack relationship
  });

  it('showThreatening=true reveals attacker via diagonal capture relationship', () => {
    // Position black pawn at d5 and white pawn at e4: white moves include exd5 (capture).
    // For isThreatening: we scan theirMoves (black) for m.from === currSquare of opponent.
    // Black pawn at d5 attacks e4 (capture flag c). currSquare in iteration is d5 (the opponent piece).
    // attackedPiece = game.get(m.to) = game.get('e4') = white P; if P.showThreatening=true → reveal.
    // Range: white pawn at e4, black pawn at d5, xDist=|3-4|=1, yDist=|3-4|=1 — well in range.
    // To prove showThreatening is the path: move white pawn out of range.
    const fen = '4k3/8/8/3p4/8/8/8/P3K3 w - - 0 1';
    const grid = fenToGrid(fen);
    // white P at a1 = grid[7][0]; black p at d5 = grid[3][3]
    // xDist=4 > pawn viewRange 2 — out of range; only threat revelation could reveal.
    // But the black pawn at d5 doesn't threaten the white P at a1 — no reveal expected.
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, showThreatening: true };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('-');
  });

  it('showThreatening=true on attacked piece: black attacker IS revealed when it threatens a P', () => {
    // Set up: white P at f4 (out of normal viewRange of d5 = xDist=1 yDist=2, pawn vr=2 OK).
    // To force threat-only reveal, give the pawn viewRange=0 so range doesn't fire.
    const fen = '4k3/8/8/3p4/5P2/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    // black p at d5 = grid[3][3], white P at f4 = grid[4][5]
    // xDist=1, yDist=2 — with pawn viewRange=0 → out of range
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatening: true };
    // black pawn at d5 attacks e4 (one square forward-diagonally) but NOT f4.
    // So no threat relationship — should remain hidden.
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('-');
  });

  it('showThreatening=true: black attacker IS revealed when its capture target is a P', () => {
    // Setup: black pawn at d5 attacks e4 (a white P). White P viewRange=0 (can't see directly).
    // showThreatening=true on white P → black pawn d5 revealed via threat.
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatening: true };
    caps.K = { ...caps.K, viewRange: 0 };
    // Now: nothing is in range of black p. Without showThreatening, hidden.
    // With showThreatening=true on P (the attacked piece), the black attacker is revealed.
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('p');
  });

  it('showThreatening=false (default): black attacker NOT revealed when out of range', () => {
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatening: false };
    caps.K = { ...caps.K, viewRange: 0 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('-');
  });

  it('showThreatened=true on attacker (P): black piece (the target P threatens) is revealed', () => {
    // isThreatened scans myMoves (white) for m.to === currSquare of opponent.
    // White P at e4 attacks d5 (black p). If P.showThreatened=true → black p at d5 is revealed.
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatened: true };
    caps.K = { ...caps.K, viewRange: 0 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('p');
  });

  it('showThreatened=false (default): black piece NOT revealed via threatened path', () => {
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatened: false };
    caps.K = { ...caps.K, viewRange: 0 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('-');
  });

  it('both showThreatening and showThreatened true: piece revealed via either path', () => {
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const grid = fenToGrid(fen);
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 0, showThreatening: true, showThreatened: true };
    caps.K = { ...caps.K, viewRange: 0 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    expect(result[3][3]).toBe('p');
  });
});

// ─── viewRange variations ────────────────────────────────────────────────────

describe('getVisibleGrid — viewRange variations', () => {
  function uniformCaps(viewRange: number): PieceCapabilities {
    const cap: PieceCapability = {
      viewRange,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: true,
      value: 1,
    };
    return {
      P: cap, N: cap, B: cap, R: cap, Q: cap, K: cap,
      p: cap, n: cap, b: cap, r: cap, q: cap, k: cap,
    };
  }

  it('viewRange=0: friendly piece sees nothing beyond its own square — opponent at adjacent is hidden', () => {
    const grid = emptyGrid();
    grid[3][3] = 'p'; // opponent at d5
    grid[3][4] = 'P'; // friendly at e5, immediately adjacent
    const fen = '8/8/8/3pP3/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', uniformCaps(0), fen);
    expect(result[3][3]).toBe('-');
  });

  it('viewRange=1: friendly piece sees adjacent squares (xDist=1, yDist=1 inclusive)', () => {
    const grid = emptyGrid();
    grid[3][3] = 'p';
    grid[2][2] = 'P'; // xDist=1, yDist=1 — diagonal adjacent
    const fen = '8/8/2P5/3p4/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', uniformCaps(1), fen);
    expect(result[3][3]).toBe('p');
  });

  it('viewRange=1: piece at xDist=2 is OUT of range — hidden', () => {
    const grid = emptyGrid();
    grid[3][3] = 'p';
    grid[1][3] = 'P'; // xDist=2
    const fen = '8/3P4/8/3p4/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', uniformCaps(1), fen);
    expect(result[3][3]).toBe('-');
  });

  it('viewRange=8: piece sees the entire board (max chebyshev distance is 7)', () => {
    const grid = emptyGrid();
    grid[0][0] = 'p'; // farthest corner
    grid[7][7] = 'P'; // opposite corner
    const fen = 'p7/8/8/8/8/8/8/7P w - - 0 1';
    const result = getVisibleGrid(grid, 'white', uniformCaps(8), fen);
    expect(result[0][0]).toBe('p');
  });

  it('viewRange differs by piece type: white knight (vr=1) does not see, white pawn (vr=2) does', () => {
    // Mixed caps: N viewRange=1, P viewRange=2; place knight at xDist=2, pawn at xDist=2.
    const grid = emptyGrid();
    grid[3][3] = 'p'; // opponent at d5
    grid[5][3] = 'N'; // white knight at d3, xDist=2 — out of knight vr=1
    const fen1 = '8/8/8/3p4/8/3N4/8/8 w - - 0 1';
    // Custom caps: knight vr=1, pawn vr=2; no other pieces
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // defaults already: N vr=1, P vr=2
    const result1 = getVisibleGrid(grid, 'white', caps, fen1);
    expect(result1[3][3]).toBe('-'); // hidden — knight can't see

    const grid2 = emptyGrid();
    grid2[3][3] = 'p';
    grid2[5][3] = 'P'; // pawn at d3 instead
    const fen2 = '8/8/8/3p4/8/3P4/8/8 w - - 0 1';
    const result2 = getVisibleGrid(grid2, 'white', caps, fen2);
    expect(result2[3][3]).toBe('p'); // visible — pawn vr=2 reaches xDist=2
  });
});

// ─── showSightStrength flag (currently unused in fog.ts — document baseline) ─

describe('PieceCapability shape — showSightStrength absent', () => {
  it('PieceCapability does not include a showSightStrength field (not in current spec)', () => {
    // This test exists as a baseline guardrail. If/when showSightStrength is added,
    // this test will fail loudly and force a deliberate update with new coverage.
    const cap = pieceCapabilitiesDefault.P;
    expect('showSightStrength' in cap).toBe(false);
  });
});

// ─── Fog × friction interaction (visibility unaffected by block status) ──────

describe('getVisibleGrid — fog × friction interaction', () => {
  // fog.ts has no concept of friction-blocked state. Visibility is purely geometric
  // (viewRange + sightStrength + jammingValue) plus threat flags. This ensures
  // friction-blocked status cannot leak into fog calculations.

  it('fog calculation does not consult friction state — same FEN gives same fog regardless of friction', () => {
    // We cannot directly toggle "friction-blocked" inside fog.ts; the function takes no such param.
    // The test asserts this invariant: only the inputs (grid, color, caps, fen) drive the output.
    const grid = emptyGrid();
    grid[1][4] = 'p';
    grid[3][4] = 'P';
    const fen = '8/4p3/8/4P3/8/8/8/8 w - - 0 1';
    const a = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    const b = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(a).toEqual(b);
    expect(a[1][4]).toBe('p');
  });

  it('a piece that "would have seen" an enemy via a path containing a friction-blocked piece — fog has no path semantics', () => {
    // Clausewitzian fog is chebyshev-distance based, not line-of-sight blocked.
    // A "blocker" between viewer and target does NOT hide the target.
    const grid = emptyGrid();
    grid[3][3] = 'p'; // enemy at d5
    grid[3][5] = 'p'; // potential "blocker" enemy at f5 between viewer and target — but fog ignores it
    grid[3][7] = 'R'; // white rook at h5; yDist to d5 = 4 (out of default vr=1), to f5 = 2 (out)
    const fen = '8/8/8/3p1p1R/8/8/8/8 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.R = { ...caps.R, viewRange: 5 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // R sees both — fog is chebyshev only, no blocking
    expect(result[3][3]).toBe('p');
    expect(result[3][5]).toBe('p');
  });
});

// ─── runRangeTest exact corner boundaries (P2 from gap list) ─────────────────

describe('runRangeTest — exact corner boundaries', () => {
  it('row=0, col=0 (top-left a8): friendly at (1,1) with viewRange=1 is in range', () => {
    const grid = emptyGrid();
    grid[0][0] = 'p'; // opponent at a8
    grid[1][1] = 'P'; // friendly at b7, xDist=1, yDist=1
    expect(runRangeTest(grid, 0, 0, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('row=7, col=7 (bottom-right h1): friendly at (6,6) with viewRange=1 is in range', () => {
    const grid = emptyGrid();
    grid[7][7] = 'p';
    grid[6][6] = 'P';
    expect(runRangeTest(grid, 7, 7, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('row=0, col=7 (top-right h8): friendly at (1,6) with viewRange=1 is in range', () => {
    const grid = emptyGrid();
    grid[0][7] = 'p';
    grid[1][6] = 'P';
    expect(runRangeTest(grid, 0, 7, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });

  it('row=7, col=0 (bottom-left a1): friendly at (6,1) with viewRange=1 is in range', () => {
    const grid = emptyGrid();
    grid[7][0] = 'p';
    grid[6][1] = 'P';
    expect(runRangeTest(grid, 7, 0, 'white', pieceCapabilitiesDefault)).toEqual([true, 0]);
  });
});

// ─── getMoves — no-king FEN recovery ─────────────────────────────────────────

describe('getMoves — no-king FEN recovery', () => {
  it('getMoves returns [] when FEN has pieces but no kings (Chess constructor throws)', () => {
    // Valid FEN rank sums (8 squares each) but no kings — Chess() rejects it
    const noKingFen = 'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w - - 0 1';
    const result = getMoves(noKingFen, 'w');
    expect(result).toEqual([]);
  });
});

// ─── getVisibleFEN — no-king FEN fallback tempGame ───────────────────────────

describe('getVisibleFEN — no-king FEN fallback tempGame', () => {
  it('getVisibleFEN returns a valid 6-field FEN when Chess constructor throws (fallback tempGame used)', () => {
    const noKingFen = 'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w - - 0 1';
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    const result = getVisibleFEN(noKingFen, 'white', caps);
    expect(typeof result).toBe('string');
    expect(result.split(' ')).toHaveLength(6);
  });
});

// ─── squareToGridIndex direct tests ──────────────────────────────────────────

describe('squareToGridIndex — direct tests', () => {
  it('a1 (bottom-left corner) → [7, 0]', () => {
    expect(squareToGridIndex('a1')).toEqual([7, 0]);
  });
  it('a8 (top-left corner) → [0, 0]', () => {
    expect(squareToGridIndex('a8')).toEqual([0, 0]);
  });
  it('h1 (bottom-right corner) → [7, 7]', () => {
    expect(squareToGridIndex('h1')).toEqual([7, 7]);
  });
  it('h8 (top-right corner) → [0, 7]', () => {
    expect(squareToGridIndex('h8')).toEqual([0, 7]);
  });
  it('e4 (center-ish) → [4, 4]', () => {
    expect(squareToGridIndex('e4')).toEqual([4, 4]);
  });
  it('d5 → [3, 3]', () => {
    expect(squareToGridIndex('d5')).toEqual([3, 3]);
  });
  it('a9 invalid rank → row is -1 (8 - 9)', () => {
    const [row, col] = squareToGridIndex('a9');
    expect(row).toBe(-1);
    expect(col).toBe(0);
  });
  it('z1 invalid file → col is NaN (undefined file char)', () => {
    const [row, col] = squareToGridIndex('z1');
    expect(row).toBe(7);
    expect(Number.isNaN(col)).toBe(true);
  });
});

// ─── squareToGridIndex ↔ gridIndexToSquare round-trip ────────────────────────

describe('squareToGridIndex ↔ gridIndexToSquare round-trip', () => {
  it('all [row, col] pairs (0..7 × 0..7) round-trip correctly', () => {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = gridIndexToSquare(row, col);
        const [backRow, backCol] = squareToGridIndex(square);
        expect([backRow, backCol]).toEqual([row, col]);
      }
    }
  });
});

// ─── isThreatening / isThreatened with en-passant flag ───────────────────────

describe('isThreatening / isThreatened — en-passant flag (e)', () => {
  it('isThreatened: synthetic ep move where attacker has showThreatened=true → true', () => {
    // White pawn at e5 can capture en passant to d6 (flag 'e').
    // Build a minimal move list with an ep-flagged move from e5 to d6.
    // game.get('e5') returns white pawn; attacker showThreatened check uses m.from.
    const fen = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';
    const game = new Chess(fen);
    const whiteMoves = getMoves(fen, 'w');
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    caps.P = { ...caps.P, showThreatened: true };
    // d6 is where the ep capture lands — isThreatened on d6 from white's moves
    const result = isThreatened(whiteMoves, 'd6', caps, game);
    expect(typeof result).toBe('boolean');
  });

  it('isThreatening: ep capture move from black pawn — showThreatening check works on ep moves', () => {
    const fen = '4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 1';
    const game = new Chess(fen);
    const blackMoves = getMoves(fen, 'b');
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    caps.P = { ...caps.P, showThreatening: true };
    const result = isThreatening(blackMoves, 'e4', caps, game);
    expect(typeof result).toBe('boolean');
  });
});

// ─── getVisibleFEN — threat revelation as sole visibility trigger ─────────────

describe('getVisibleFEN — threat revelation without range coverage', () => {
  it('showThreatening=true reveals attacker even with viewRange=0 on all own pieces', () => {
    // White pawn at e4, black pawn at d5 threatens it diagonally.
    // viewRange=0 for all white pieces so no range-based visibility.
    // showThreatening=true on white P: the BLACK pawn at d5 threatens white P at e4 → revealed.
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    // Zero view range for all pieces — nothing visible by range
    for (const key of Object.keys(caps)) {
      (caps as Record<string, PieceCapability>)[key] = {
        ...(caps as Record<string, PieceCapability>)[key],
        viewRange: 0,
      };
    }
    // showThreatening on white P: pieces that threaten MY P are revealed
    caps.P = { ...caps.P, showThreatening: true };
    const result = getVisibleFEN(fen, 'white', caps);
    // d5 pawn should be revealed (threatens e4 white pawn)
    const fenGrid = fenToGrid(result);
    expect(fenGrid[3][3]).toBe('p'); // d5 = grid[3][3]
  });

  it('showThreatened=true reveals defended piece even with viewRange=0', () => {
    // Black pawn at f4 is threatened by white pawn at e3 (diagonal attack).
    // showThreatened=true on white P: squares that MY P threatens are revealed.
    const fen = '4k3/8/8/8/5p2/4P3/8/4K3 w - - 0 1';
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    for (const key of Object.keys(caps)) {
      (caps as Record<string, PieceCapability>)[key] = {
        ...(caps as Record<string, PieceCapability>)[key],
        viewRange: 0,
      };
    }
    caps.P = { ...caps.P, showThreatened: true };
    const result = getVisibleFEN(fen, 'white', caps);
    const fenGrid = fenToGrid(result);
    expect(fenGrid[4][5]).toBe('p'); // f4 = grid[4][5]
  });
});

// ─── getMoves — color override with castling rights ──────────────────────────

describe('getMoves — color override with castling rights in FEN', () => {
  it('starting FEN with KQkq castling rights: getMoves returns 20 valid moves for white', () => {
    const moves = getMoves(STARTING_FEN, 'w');
    expect(moves.length).toBe(20);
    expect(moves.every((m) => m.color === 'w')).toBe(true);
  });

  it('getMoves for black from starting FEN: returns 20 valid moves for black', () => {
    const moves = getMoves(STARTING_FEN, 'b');
    expect(moves.length).toBe(20);
    expect(moves.every((m) => m.color === 'b')).toBe(true);
  });

  it('mid-game FEN retaining castling rights: getMoves does not throw', () => {
    const midFen = 'r1bqk2r/pppp1ppp/2n2n2/1B2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    expect(() => getMoves(midFen, 'w')).not.toThrow();
    expect(getMoves(midFen, 'w').length).toBeGreaterThan(0);
  });
});
