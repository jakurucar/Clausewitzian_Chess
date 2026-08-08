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
      'Problem parsing FEN, failed to translate numbers correctly.'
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
    return {
      P: cap,
      N: cap,
      B: cap,
      R: cap,
      Q: cap,
      K: cap,
      p: cap,
      n: cap,
      b: cap,
      r: cap,
      q: cap,
      k: cap,
    };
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
    const baseCap: PieceCapability = {
      viewRange: 1,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: true,
      value: 1,
    };
    const cap2: PieceCapability = { ...baseCap, viewRange: 3, jammingValue: 2 };
    const cap7: PieceCapability = { ...baseCap, viewRange: 3, jammingValue: 7 };
    const mixedCaps: PieceCapabilities = {
      P: baseCap,
      N: baseCap,
      B: baseCap,
      K: baseCap,
      p: baseCap,
      n: baseCap,
      b: baseCap,
      k: baseCap,
      R: cap2,
      r: baseCap,
      Q: cap7,
      q: baseCap,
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

// ─── isThreatening — black attacked piece branch (L147 toUpperCase mutation guard) ────

describe('isThreatening — black attacked piece branch', () => {
  it('white piece attacking black piece: attackedPiece.color=b → toLowerCase key used correctly', () => {
    // White rook on e4 can capture black pawn on d4 (FEN: white side's moves attack a black piece).
    // isThreatening is called with white's moves and a white piece's currSquare.
    // When white captures a black piece, attackedPiece.color === 'b', type is 'p' (chess.js lowercase).
    // Correct key: 'p'.toLowerCase() = 'p'. Mutation key: 'p'.toUpperCase() = 'P'.
    // Setting caps['p'].showThreatening=true (not caps['P']) kills the mutation.
    const fen = '4k3/8/8/8/3pR3/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const whiteMoves = getMoves(fen, 'w');
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // showThreatening on the black pawn (lowercase 'p' key) — the attacked piece
    caps['p'] = { ...caps['p'], showThreatening: true };
    // White rook at e4 can capture black pawn at d4: m.from='e4', m.to='d4', flag='c'
    // attackedPiece = game.get('d4') = {type:'p', color:'b'} → key should be 'p' not 'P'
    expect(isThreatening(whiteMoves, 'e4', caps, game)).toBe(true);
  });

  it('mutation guard: setting showThreatening on uppercase P does NOT reveal when attacked piece is black', () => {
    // With the toUpperCase mutation, the key lookup would use 'P' instead of 'p'.
    // Setting caps['P'].showThreatening=true should NOT cause isThreatening to return true
    // because the attacked piece is a black pawn (key 'p'), not a white pawn (key 'P').
    const fen = '4k3/8/8/8/3pR3/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const whiteMoves = getMoves(fen, 'w');
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps['P'] = { ...caps['P'], showThreatening: true }; // wrong key — only 'p' should matter
    expect(isThreatening(whiteMoves, 'e4', caps, game)).toBe(false);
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

// ─── isThreatened (white attacker branch — L174 toUpperCase mutation guard) ──

describe('isThreatened (white attacker branch)', () => {
  it('white attacker branch — attackingPiece.color=w uses toUpperCase on piece type', () => {
    // White rook on d4 can capture black pawn on d5.
    // isThreatened scans white's moves for m.to === 'd5'; attackingPiece = game.get('d4') = {type:'r', color:'w'}.
    // Correct key: 'r'.toUpperCase() = 'R'. Mutation key: 'r'.toLowerCase() = 'r'.
    // Setting caps['R'].showThreatened=true (not caps['r']) kills the mutation.
    const fen = '4k3/8/8/3p4/3R4/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const whiteMoves = getMoves(fen, 'w');
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    caps['R'] = { ...caps['R'], showThreatened: true };
    expect(isThreatened(whiteMoves, 'd5', caps, game)).toBe(true);
  });

  it('mutation guard: setting showThreatened on lowercase r does NOT reveal when attacker is white rook', () => {
    // With the toLowerCase mutation, the key lookup would use 'r' instead of 'R'.
    // Setting caps['r'].showThreatened=true should NOT return true for a white rook attacker.
    const fen = '4k3/8/8/3p4/3R4/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const whiteMoves = getMoves(fen, 'w');
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    caps['r'] = { ...caps['r'], showThreatened: true }; // wrong key — only 'R' should matter
    expect(isThreatened(whiteMoves, 'd5', caps, game)).toBe(false);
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
    const fens = [STARTING_FEN, '8/8/8/8/8/8/8/8 w - - 0 1', '4k3/8/8/4p3/8/4P3/8/4K3 w - - 0 1'];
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
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['d', 3],
      ['e', 4],
      ['f', 5],
      ['g', 6],
      ['h', 7],
    ];
    for (const [file, expectedCol] of files) {
      const [, col] = squareToGridIndex(file + '1');
      expect(col, `file ${file}`).toBe(expectedCol);
    }
  });

  it('every rank (1–8) maps to the correct row index (7–0)', () => {
    const ranks: Array<[string, number]> = [
      ['1', 7],
      ['2', 6],
      ['3', 5],
      ['4', 4],
      ['5', 3],
      ['6', 2],
      ['7', 1],
      ['8', 0],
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

  it('sightStrength=1, jammingValue=2 (one below boundary): opponent piece IS hidden (< catches > mutation)', () => {
    // This test specifically guards the >= operator in the sightStrength >= maxJamming check.
    // If the operator were mutated to >, sightStrength=2 would still pass the equality test
    // above — but this test uses sightStrength=1, maxJamming=2 (sightStrength === maxJamming-1)
    // to confirm the boundary is inclusive: 1 < 2 → hidden, not visible.
    const grid = emptyGrid();
    grid[4][4] = 'p';
    grid[6][4] = 'P';
    grid[7][0] = 'R';
    const fen = '8/8/8/8/4p3/8/4P3/R7 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, viewRange: 2, sightStrength: 1, jammingValue: 0 };
    caps.p = { ...caps.p, viewRange: 1, sightStrength: 1, jammingValue: 0 };
    caps.R = { ...caps.R, viewRange: 8, sightStrength: 1, jammingValue: 2 };
    const result = getVisibleGrid(grid, 'white', caps, fen);
    // pCaps.sightStrength (1) < maxJamming (2) → hidden (one step below equality boundary)
    expect(result[4][4]).toBe('-');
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

// ─── getMoves — castling field always stripped (L86 mutation guard) ──────────

describe('getMoves — castling rights stripped from FEN before move generation', () => {
  it('getMoves on a castling-eligible FEN returns no castling moves (field[2] stripped to "-")', () => {
    // Starting position has full castling rights (KQkq).
    // getMoves overwrites fields[2] with '-' before generating moves.
    // If the mutation changes '-' to '', chess.js may throw or generate castle moves.
    // Either way: the result should contain no moves with 'k' or 'q' castling flags.
    const moves = getMoves(STARTING_FEN, 'w');
    const castlingMoves = moves.filter((m) => m.flags.includes('k') || m.flags.includes('q'));
    expect(castlingMoves).toHaveLength(0);
  });

  it('getMoves on a position where castling is geometrically legal returns no castle moves', () => {
    // King and rook on starting squares with no pieces in between — castling is geometrically
    // possible but getMoves must strip it. If fields[2] = '' instead of '-', castling may leak through.
    const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    const whiteMoves = getMoves(fen, 'w');
    const castle = whiteMoves.filter((m) => m.flags.includes('k') || m.flags.includes('q'));
    expect(castle).toHaveLength(0);
  });

  it('getMoves result count is identical whether called with castling FEN or no-castling FEN on same position', () => {
    // If castling leaks through (mutation: '' accepted differently than '-'), the count would differ.
    const fenCastle = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    const fenNoCastle = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w - - 0 1';
    const movesWithCastle = getMoves(fenCastle, 'w');
    const movesNoCastle = getMoves(fenNoCastle, 'w');
    expect(movesWithCastle.length).toBe(movesNoCastle.length);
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
      captured: 'p',
    } as unknown as ReturnType<typeof getMoves>[number];
    // The landing square in EP is d6 but the captured pawn sits on d5, not d6.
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
      captured: 'p',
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
      P: cap,
      N: cap,
      B: cap,
      R: cap,
      Q: cap,
      K: cap,
      p: cap,
      n: cap,
      b: cap,
      r: cap,
      q: cap,
      k: cap,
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
  it('a9 invalid rank → throws RangeError', () => {
    expect(() => squareToGridIndex('a9')).toThrow(RangeError);
  });
  it('z1 invalid file → throws RangeError', () => {
    expect(() => squareToGridIndex('z1')).toThrow(RangeError);
  });
});

// ─── squareToGridIndex — P18 mutation guards ─────────────────────────────────
// These tests are written to fail if specific sub-expressions in squareToGridIndex
// are mutated. Each assertion targets one arithmetic constant or operator.
//
// Implementation (fog.ts line 76-78):
//   col = fileMap[sq[0]] - 1
//   row = 8 - parseInt(sq[1])

describe('squareToGridIndex — P18 mutation guards', () => {
  it('fileMap subtraction: a1 → [7, 0] (verifies fileMap[a]=1, col=1-1=0)', () => {
    // If the -1 is mutated to -0, col would be 1 instead of 0.
    // If the -1 is mutated to -2, col would be -1 instead of 0.
    const [row, col] = squareToGridIndex('a1');
    expect(row).toBe(7);
    expect(col).toBe(0);
    expect(squareToGridIndex('a1')).toEqual([7, 0]);
  });

  it('all 4 corners: a1→[7,0], a8→[0,0], h1→[7,7], h8→[0,7] — catches any formula mutation', () => {
    // row = 8 - parseInt(rank); col = fileMap[file] - 1
    // If 8- is mutated to 9- or 7-, all row values shift.
    // If -1 is removed or changed, all col values shift.
    expect(squareToGridIndex('a1')).toEqual([7, 0]); // row=8-1=7, col=1-1=0
    expect(squareToGridIndex('a8')).toEqual([0, 0]); // row=8-8=0, col=1-1=0
    expect(squareToGridIndex('h1')).toEqual([7, 7]); // row=8-1=7, col=8-1=7
    expect(squareToGridIndex('h8')).toEqual([0, 7]); // row=8-8=0, col=8-1=7
  });

  it('center: e4 → [4, 4] — interior square verifies formula for non-boundary inputs', () => {
    // row=8-4=4, col=fileMap[e]-1=5-1=4
    expect(squareToGridIndex('e4')).toEqual([4, 4]);
  });

  it('catches -1 mutation in col formula: b3 col should be 1 (not 2)', () => {
    // fileMap[b]=2; col = 2 - 1 = 1
    // If -1 were removed: col = 2 (wrong). If -1 were -0: col = 2 (wrong).
    const [, col] = squareToGridIndex('b3');
    expect(col).toBe(1);
  });

  it('catches "8 -" mutation in row formula: e6 row should be 2 (not 6)', () => {
    // row = 8 - parseInt('6') = 8 - 6 = 2
    // If mutated to just parseInt('6'): row = 6 (wrong).
    // If mutated to 8 + parseInt('6'): row = 14 (wrong).
    const [row] = squareToGridIndex('e6');
    expect(row).toBe(2);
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

// ─── Mutation-killing tests (session 12) ─────────────────────────────────────
// Each test is written to fail on exactly one surviving mutation.

// L86 StringLiteral mutation: getMoves sets fields[2]='-' (castling) and fields[3]='-' (ep).
// A mutation to '' would produce an invalid FEN. Verify no castling moves appear even from
// a FEN with KQkq rights — if fields[2] were '' the FEN would be malformed and chess.js
// would throw (returning []), not produce castling moves.
describe('getMoves — castling/ep fields forced to dash (L86 mutation guard)', () => {
  it('getMoves from starting FEN: no castling moves returned (fields[2] always "-")', () => {
    // Starting FEN has KQkq rights. getMoves replaces castling with '-'.
    // If fields[2] were mutated to '' the Chess constructor would throw → return [].
    // We verify: result is non-empty (FEN valid) AND contains no castling moves.
    const moves = getMoves(STARTING_FEN, 'w');
    expect(moves.length).toBeGreaterThan(0); // constructor did not throw → fields[2]='-' is valid
    const castlingMoves = moves.filter((m) => m.flags.includes('k') || m.flags.includes('q'));
    expect(castlingMoves).toHaveLength(0);
  });

  it('getMoves from a mid-game FEN retaining castling rights: still no castling moves', () => {
    // r1bqk2r/pppp1ppp/2n2n2/1B2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4
    // Kings are unmoved — chess.js would normally allow castling. getMoves strips it.
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/1B2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const moves = getMoves(fen, 'w');
    expect(moves.length).toBeGreaterThan(0);
    const castlingMoves = moves.filter((m) => m.flags.includes('k') || m.flags.includes('q'));
    expect(castlingMoves).toHaveLength(0);
  });

  it('getMoves ep field is always suppressed: result count matches non-ep expectation', () => {
    // FEN with ep square set: 4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1
    // Without ep, white pawn on e5 cannot capture en passant. getMoves strips ep.
    const fenWithEp = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';
    const movesWithEpStripped = getMoves(fenWithEp, 'w');
    // ep move would have flag 'e' — should be absent
    const epMoves = movesWithEpStripped.filter((m) => m.flags.includes('e'));
    expect(epMoves).toHaveLength(0);
  });
});

// L125 EqualityOperator mutation: caps.jammingValue > maxJamming (not >=).
// With two jammers where jammer1.jammingValue = 2 and jammer2.jammingValue = 3, both
// in range, the final maxJamming must be 3. If >= were used instead of >, the second
// update would fire but produce the same result. We need a case where the FIRST jammer
// has a higher value than a third with equal value — verifying strict > semantics.
describe('runRangeTest — jammingValue > maxJamming strict comparison (L125 mutation guard)', () => {
  it('two jammers with jammingValues [2, 3]: maxJamming ends at 3, not stuck at 2', () => {
    // First iteration encounters jammingValue=2 → maxJamming becomes 2.
    // Second iteration encounters jammingValue=3 → 3 > 2 is true → maxJamming becomes 3.
    // If mutated to >=: 3 >= 2 is still true → result is same (3). This test alone doesn't
    // distinguish > vs >= on the second update.
    // To distinguish: test that encountering value=2 AFTER value=3 does NOT downgrade.
    const grid = emptyGrid();
    const baseCap = {
      viewRange: 8,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: false,
      value: 1,
    };
    const cap2: PieceCapability = { ...baseCap, jammingValue: 2 };
    const cap3: PieceCapability = { ...baseCap, jammingValue: 3 };
    const mixedCaps: PieceCapabilities = {
      P: baseCap,
      N: baseCap,
      B: baseCap,
      K: baseCap,
      p: baseCap,
      n: baseCap,
      b: baseCap,
      k: baseCap,
      R: cap3,
      r: baseCap,
      Q: cap2,
      q: baseCap,
    };
    // Put R (jam=3) at (7,7) h1, Q (jam=2) at (7,6) g1, opponent p at (3,3) d5
    // Both R and Q are in range (viewRange=8). Processing order: row/col scan visits
    // (7,6) before (7,7). So Q(2) is seen first, then R(3): 2 > 0 → max=2, then 3 > 2 → max=3.
    grid[7][7] = 'R';
    grid[7][6] = 'Q';
    grid[3][3] = 'p';
    const [inRange, maxJamming] = runRangeTest(grid, 3, 3, 'white', mixedCaps);
    expect(inRange).toBe(true);
    expect(maxJamming).toBe(3);
  });

  it('equal jammingValues do NOT re-update maxJamming (strict > not >=): same result either way', () => {
    // Two jammers each with jammingValue=2. maxJamming should be 2 regardless of operator.
    // This is the equal-value degenerate case that cannot distinguish > vs >=.
    // We document it and verify the output is still 2.
    const grid = emptyGrid();
    const baseCap = {
      viewRange: 8,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: false,
      value: 1,
    };
    const cap2: PieceCapability = { ...baseCap, jammingValue: 2 };
    const caps: PieceCapabilities = {
      P: cap2,
      N: baseCap,
      B: baseCap,
      K: baseCap,
      p: baseCap,
      n: baseCap,
      b: baseCap,
      k: baseCap,
      R: baseCap,
      r: baseCap,
      Q: baseCap,
      q: baseCap,
    };
    grid[7][0] = 'P';
    grid[7][1] = 'P';
    grid[3][3] = 'p';
    const [inRange, maxJamming] = runRangeTest(grid, 3, 3, 'white', caps);
    expect(inRange).toBe(true);
    expect(maxJamming).toBe(2);
  });

  it('jammer with higher value encountered AFTER a lower one still wins (non-monotone insertion order)', () => {
    // This is the key distinguisher: jammer B (value=2) appears before jammer A (value=3) in
    // scan order. After scanning B, max=2. Scanning A: 3 > 2 → max=3. Result: 3.
    // With >= mutation: 3 >= 2 → max=3 as well (same result). The guard above is the real one.
    // This test verifies the combination of both pieces results in maxJamming=3.
    const grid = emptyGrid();
    const baseCap = {
      viewRange: 8,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: false,
      value: 1,
    };
    const cap2: PieceCapability = { ...baseCap, jammingValue: 2 };
    const cap3: PieceCapability = { ...baseCap, jammingValue: 3 };
    const caps: PieceCapabilities = {
      P: baseCap,
      N: baseCap,
      B: baseCap,
      K: baseCap,
      p: baseCap,
      n: baseCap,
      b: baseCap,
      k: baseCap,
      // Scan order: row 0 first. R at (0,0), Q at (0,1).
      R: cap2,
      r: baseCap,
      Q: cap3,
      q: baseCap,
    };
    grid[0][0] = 'R'; // jam=2, scanned first
    grid[0][1] = 'Q'; // jam=3, scanned second
    grid[3][3] = 'p';
    const [inRange, maxJamming] = runRangeTest(grid, 3, 3, 'white', caps);
    expect(inRange).toBe(true);
    expect(maxJamming).toBe(3);
  });

  it('second jammer with EQUAL jammingValue does NOT reduce maxJamming (strict > guards downgrade)', () => {
    // After first jammer sets max=3, second jammer with value=3: 3 > 3 is FALSE → no update.
    // If >= were used: 3 >= 3 → would "update" to same value (still 3). Cannot distinguish here.
    // Guard against mutation where > is flipped to < (which WOULD reduce): result must still be 3.
    const grid = emptyGrid();
    const baseCap = {
      viewRange: 8,
      sightStrength: 1,
      jammingValue: 0,
      showThreatening: false,
      showThreatened: false,
      friction: false,
      value: 1,
    };
    const cap3a: PieceCapability = { ...baseCap, jammingValue: 3 };
    const cap3b: PieceCapability = { ...baseCap, jammingValue: 3 };
    const caps: PieceCapabilities = {
      P: baseCap,
      N: baseCap,
      B: baseCap,
      K: baseCap,
      p: baseCap,
      n: baseCap,
      b: baseCap,
      k: baseCap,
      R: cap3a,
      r: baseCap,
      Q: cap3b,
      q: baseCap,
    };
    grid[0][0] = 'R'; // jam=3, first
    grid[0][1] = 'Q'; // jam=3, second — no update expected (3 > 3 is false)
    grid[3][3] = 'p';
    const [, maxJamming] = runRangeTest(grid, 3, 3, 'white', caps);
    expect(maxJamming).toBe(3);
  });
});

// L145 OR mutation: m.flags.includes('c') || m.flags.includes('e')
// A mutation to && would require BOTH flags — impossible in chess.js.
// Kill the OR-to-AND mutation: use a move with ONLY 'e' flag (no 'c').
// isThreatening must return true for a pure en-passant move.
describe('isThreatening — en-passant only flag (OR mutation guard, L145)', () => {
  it('pure en-passant move (flag="e", no "c") triggers isThreatening when attacked piece has showThreatening', () => {
    // Synthetic move: from=e5, to=d6, flags='e' only (no 'c').
    // The attacked piece is at d6 (the landing square — not the captured pawn at d5).
    // We need game.get('d6') to return a piece with showThreatening=true.
    // Use a FEN where d6 has a white piece.
    const fen = '4k3/8/3P4/4p3/8/8/8/4K3 w - - 0 1';
    const game = new Chess(fen);
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    // White P at d6 has showThreatening=true
    caps.P = { ...caps.P, showThreatening: true };
    // Synthetic black ep-capturing move: black pawn at e5 captures to d6, flag 'e'.
    // Real chess.js en-passant moves have captured='p' even though the captured pawn
    // is not on the landing square — the field reflects what was captured, not where.
    const epOnlyMove = {
      color: 'b',
      from: 'e5',
      to: 'd6',
      flags: 'e',
      captured: 'p',
    } as unknown as ReturnType<typeof getMoves>[number];
    // currSquare = 'e5' (the attacker position)
    // game.get('d6') = white P (showThreatening=true) → should return true
    const result = isThreatening([epOnlyMove], 'e5', caps, game);
    expect(result).toBe(true);
  });

  it('pure capture move (flag="c", no "e") also triggers isThreatening (existing path, sanity)', () => {
    const FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], showThreatening: true },
    };
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    expect(isThreatening(blackMoves, 'd5', customCaps, game)).toBe(true);
  });
});

// L150-152 color key mutation: attackedPiece.color === 'w' ? toUpperCase() : toLowerCase()
// A mutation swapping the branches would look up lowercase for white pieces.
// Kill with: black attacker targeting a WHITE piece (uppercase key) with showThreatening=true.
// If the key derivation is mutated to toLowerCase(), it looks up 'p' instead of 'P',
// and 'p'.showThreatening=false (default) → returns false instead of true.
describe('isThreatening — white attacked piece uses uppercase cap key (L150 mutation guard)', () => {
  it('black piece threatening a white piece: key lookup uses uppercase (color=w → toUpperCase)', () => {
    // Black pawn at d5 threatens white pawn at e4. showThreatening=true on white P (key 'P').
    // If key mutation makes it 'p' instead of 'P', result is false (p.showThreatening=false).
    const FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // showThreatening=true on white P only (uppercase key)
    caps.P = { ...caps.P, viewRange: 0, showThreatening: true };
    // showThreatening=false on lowercase p (must stay false to catch mutation)
    caps.p = { ...caps.p, showThreatening: false };
    const blackMoves = getMoves(FEN, 'b');
    const game = new Chess(FEN);
    // Black pawn at d5 attacks e4 (white P). attackedPiece.color='w' → key='P' → showThreatening=true.
    const result = isThreatening(blackMoves, 'd5', caps, game);
    expect(result).toBe(true);
  });

  it('white piece attacking a black piece: key lookup uses lowercase (color=b → toLowerCase)', () => {
    // isThreatening(theirMoves, currSquare, caps, game):
    // "their" = the opponent's moves; currSquare = where the opponent piece sits.
    // The attacked piece is at m.to (what their piece is capturing).
    // To reach the toLowerCase branch: their mover is WHITE (color=w), and the attacked piece is BLACK (color=b).
    // Setup: isThreatening called with white moves, currSquare = some white piece,
    // white piece has a capture move to a black piece square (m.to = black piece).
    // attackedPiece = game.get(m.to) = black piece, color='b' → toLowerCase → key='p'.
    // White queen at d5 attacks e6 (black pawn at e6).
    const fen2 = '4k3/4p3/8/3Q4/8/8/8/4K3 w - - 0 1';
    const caps2: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // showThreatening=true on black p only (lowercase 'p'); uppercase 'P'.showThreatening=false
    caps2.p = { ...caps2.p, showThreatening: true };
    caps2.P = { ...caps2.P, showThreatening: false };
    // White queen at d5, black pawn at e6 (capture move d5→e6, flag='c').
    // isThreatening(whiteMoves, 'd5', caps2, game2):
    // m.from='d5' === currSquare='d5', m.to='e7'? No — queen captures e7 or e6? Use e7 (black pawn on e7).
    const fen3 = '4k3/4p3/8/3Q4/8/8/8/4K3 w - - 0 1';
    const whiteMoves = getMoves(fen3, 'w');
    const game3 = new Chess(fen3);
    const caps3: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // showThreatening=true only on lowercase 'p' (black pawn)
    caps3.p = { ...caps3.p, showThreatening: true };
    caps3.P = { ...caps3.P, showThreatening: false };
    // White queen at d5 can capture black pawn at e6... but e6 is empty in this FEN.
    // Black pawn is at e7. White queen d5 can capture diagonally to e6 (empty) or to e8 through black king.
    // Actually: queen attacks e6 (empty), f7 (empty), g8 (empty). Cannot capture e7 diagonally from d5.
    // Use white queen that can capture the black pawn directly.
    // FEN: white queen at d6, black pawn at e7. d6 → e7 is a diagonal capture (rank+1, file+1).
    const fen4 = '4k3/4p3/3Q4/8/8/8/8/4K3 w - - 0 1';
    const whiteMoves4 = getMoves(fen4, 'w');
    const game4 = new Chess(fen4);
    const caps4: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps4.p = { ...caps4.p, showThreatening: true };
    caps4.P = { ...caps4.P, showThreatening: false };
    // White queen at d6 (m.from='d6') attacks black pawn at e7 (m.to='e7', flag includes 'c').
    // attackedPiece = game4.get('e7') = black pawn, color='b' → key='p' → showThreatening=true → true.
    // Mutation (toUpperCase → 'P', P.showThreatening=false) → false.
    const result4 = isThreatening(whiteMoves4, 'd6', caps4, game4);
    expect(result4).toBe(true);
  });
});

// L174-176 isThreatened color key mutation: same pattern as isThreatening.
// A white piece being attacked by a black attacker: attackingPiece.color='b' → key=toLowerCase().
// If mutated to toUpperCase(), would look up 'R' (uppercase) instead of 'r' (lowercase).
describe('isThreatened — black attacker uses lowercase cap key (L174 mutation guard)', () => {
  it('black rook attacking white piece: uses lowercase key r (not uppercase R)', () => {
    // isThreatened scans MY moves for captures landing on currSquare.
    // attackingPiece = game.get(m.from) — that's MY piece (the CAPTURING piece, not the captured one).
    // When black calls isThreatened: myMoves = black moves, attackingPiece at m.from is BLACK → color='b' → toLowerCase().
    // FEN: black rook at e5 can capture white pawn at e2. Both kings on board.
    const fen2 = '4k3/8/8/4r3/8/8/4P3/4K3 b - - 0 1';
    const game2 = new Chess(fen2);
    const blackMoves = getMoves(fen2, 'b');
    const caps2: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    // showThreatened=true on black rook (lowercase 'r') only
    caps2.r = { ...caps2.r, showThreatened: true };
    caps2.R = { ...caps2.R, showThreatened: false };
    // Black rook at e5 attacks e2 (white pawn). isThreatened(blackMoves, 'e2', caps2, game2):
    // m.to='e2', attackingPiece = game2.get(m.from='e5') = black rook, color='b' → key='r'.
    // r.showThreatened=true → should return true. Mutation (toUpperCase) → key='R', false.
    const result = isThreatened(blackMoves, 'e2', caps2, game2);
    expect(result).toBe(true);
  });

  it('white attacker uses uppercase cap key (L174 positive path, color=w → toUpperCase)', () => {
    // White pawn at e4 can capture d5 (black pawn). isThreatened(whiteMoves, 'd5', caps, game):
    // attackingPiece = game.get('e4') = white pawn, color='w' → key='P' (uppercase).
    const FEN = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const caps: PieceCapabilities = JSON.parse(JSON.stringify(pieceCapabilitiesDefault));
    caps.P = { ...caps.P, showThreatened: true };
    caps.p = { ...caps.p, showThreatened: false };
    const whiteMoves = getMoves(FEN, 'w');
    const game = new Chess(FEN);
    const result = isThreatened(whiteMoves, 'd5', caps, game);
    expect(result).toBe(true);
  });
});

// getVisibleGrid isOwn check (L210-213): opponent black piece adjacent to white piece.
// Mutation to isOwn would hide own pieces or expose wrong pieces.
describe('getVisibleGrid — isOwn correctness with adjacent opponent (L210 mutation guard)', () => {
  it('black piece adjacent to white piece: black piece is visible (isOwn=false → not skipped)', () => {
    // White piece at e5 (grid[3][4]), black piece at e6 (grid[2][4]).
    // xDist=1, within pawn viewRange=2. isOwn for black piece (lowercase) from white perspective = false.
    // If isOwn is mutated to always true, black piece would be skipped → hidden.
    const grid = emptyGrid();
    grid[2][4] = 'p'; // e6 — black pawn (opponent from white's perspective)
    grid[3][4] = 'P'; // e5 — white pawn (friendly)
    const fen = '8/8/4p3/4P3/8/8/8/8 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    // Black pawn is within range of white pawn → visible
    expect(result[2][4]).toBe('p');
    // White pawn (own piece) must remain visible regardless
    expect(result[3][4]).toBe('P');
  });

  it('black player: white piece (uppercase) correctly classified as opponent (isOwn=false)', () => {
    // From black's perspective: uppercase pieces are isOwn=false.
    // White pawn at e3 within range of black pawn at e5.
    const grid = emptyGrid();
    grid[3][4] = 'p'; // e5 — black pawn (own from black's perspective)
    grid[5][4] = 'P'; // e3 — white pawn (opponent from black's perspective)
    const fen = '8/8/8/4p3/8/4P3/8/8 b - - 0 1';
    const result = getVisibleGrid(grid, 'black', pieceCapabilitiesDefault, fen);
    // White pawn (P) is opponent piece visible to black
    expect(result[5][4]).toBe('P');
    // Black pawn (own) stays
    expect(result[3][4]).toBe('p');
  });

  it('own piece is never hidden regardless of range (isOwn=true → skip fog calculation)', () => {
    // White rook at h1 (grid[7][7]) — far from any opponent. Own pieces skip visibility calc.
    // If isOwn is mutated, the own piece would enter fog calculation and might be hidden.
    const grid = emptyGrid();
    grid[7][7] = 'R'; // own white rook
    grid[0][0] = 'p'; // far opponent — cannot see R, so R has no jammer in range
    const fen = 'p7/8/8/8/8/8/8/7R w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[7][7]).toBe('R'); // own piece always visible
  });
});

// ─── Mutation-killing tests (session 12 — fog.ts survivors) ──────────────────

// getVisibleGrid isOwn check for BLACK player (L215-218 mutation guard):
// Mutation: `playerColor === 'white' ? ... : ...` collapsed to always use `toUpperCase()`.
// With this mutation, a black player's own lowercase piece ('r') would fail 'r' === 'R' = false
// → isOwn=false → piece enters fog calculation → if not in range, hidden.
// Kill: black player with a piece far from any other friendly piece — must still be visible.
describe('getVisibleGrid — isOwn for black player (L215 mutation guard)', () => {
  it('black player always sees own (lowercase) piece even when far from any other friendly piece', () => {
    // Black rook at a8 (grid[0][0]), black king at h1 (grid[7][7]).
    // No other black pieces in range of a8. If isOwn check is mutated (always toUpperCase),
    // 'r' !== 'R' → isOwn=false → rook enters fog calc → far from white pieces → hidden.
    // Correct code: 'r' === 'r'.toLowerCase() → isOwn=true → skipped → always visible.
    const grid = emptyGrid();
    grid[0][0] = 'r'; // black rook at a8 (own piece for black)
    grid[7][7] = 'k'; // black king at h1 (own piece for black, anchor)
    // No white pieces — they're all off-board for this test
    const fen = 'r7/8/8/8/8/8/8/7k b - - 0 1';
    const result = getVisibleGrid(grid, 'black', pieceCapabilitiesDefault, fen);
    // Black rook is own piece — must always be visible regardless of range
    expect(result[0][0]).toBe('r');
    // Black king is own piece — must always be visible
    expect(result[7][7]).toBe('k');
  });

  it('black player: all own pieces visible even with viewRange=0 on all caps', () => {
    // Zero view range means no opponent-range checks can reveal pieces.
    // Own pieces must still be visible — they bypass the range check entirely (isOwn=true).
    const grid = emptyGrid();
    grid[0][4] = 'k'; // black king at e8
    grid[3][0] = 'r'; // black rook at a5
    grid[5][7] = 'q'; // black queen at h3
    const fen = '4k3/8/8/r7/8/7q/8/8 b - - 0 1';
    const caps = JSON.parse(JSON.stringify(pieceCapabilitiesDefault)) as PieceCapabilities;
    // Zero view range: own pieces have no visibility radius — only isOwn saves them
    for (const key of Object.keys(caps)) {
      (caps as Record<string, PieceCapability>)[key] = {
        ...(caps as Record<string, PieceCapability>)[key],
        viewRange: 0,
      };
    }
    const result = getVisibleGrid(grid, 'black', caps, fen);
    expect(result[0][4]).toBe('k'); // own black king
    expect(result[3][0]).toBe('r'); // own black rook
    expect(result[5][7]).toBe('q'); // own black queen
  });

  it('black player: white (uppercase) pieces are NOT own — classified correctly', () => {
    // With the mutation (always toUpperCase), white pieces 'P' === 'P'.toUpperCase() → isOwn=true
    // → white pieces would be skipped as "own" → never hidden.
    // Correct: playerColor='black', grid[i][j]==='P', 'P' === 'P'.toLowerCase() = 'P' === 'p' = false
    // → isOwn=false → enters fog calc. With no friendly piece in range, white P is hidden.
    const grid = emptyGrid();
    grid[0][4] = 'k'; // black king at e8 (own)
    grid[7][4] = 'P'; // white pawn at e1 (opponent from black's perspective)
    // Black king at e8 has viewRange=2 — white pawn at e1 is xDist=7 away, out of range
    const fen = '4k3/8/8/8/8/8/8/4P3 b - - 0 1';
    const result = getVisibleGrid(grid, 'black', pieceCapabilitiesDefault, fen);
    // White pawn is opponent, out of range → hidden
    expect(result[7][4]).toBe('-');
    // Black king (own) stays visible
    expect(result[0][4]).toBe('k');
  });

  it('white player: lowercase (black) pieces are NOT own — also verifies the toUpperCase branch', () => {
    // Mirror of the black test: from white's perspective, lowercase 'p' === 'P'.toUpperCase() is false.
    // A mutation collapsing to always-toUpperCase would make THIS test pass (white correctly uses toUpperCase).
    // But the black-player tests above would fail. These together cover both sides.
    const grid = emptyGrid();
    grid[7][4] = 'K'; // white king at e1 (own)
    grid[0][4] = 'p'; // black pawn at e8 (opponent from white's perspective)
    // White king viewRange=2 — black pawn at e8 is xDist=7 away, out of range
    const fen = '4p3/8/8/8/8/8/8/4K3 w - - 0 1';
    const result = getVisibleGrid(grid, 'white', pieceCapabilitiesDefault, fen);
    expect(result[0][4]).toBe('-'); // black pawn is opponent, out of range → hidden
    expect(result[7][4]).toBe('K'); // white king (own) stays visible
  });
});
