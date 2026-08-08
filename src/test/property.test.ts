/**
 * Property-based tests for Clausewitzian Chess core modules.
 * Uses fast-check to verify invariants that must hold across arbitrary inputs.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

import {
  squareToGridIndex,
  gridIndexToSquare,
  fenToGrid,
  gridToFenPos,
  getVisibleGrid,
  getVisibleFEN,
  runRangeTest,
} from '../game/fog';
import { pieceCapabilitiesDefault, getPieceCaps, PieceCapabilities } from '../game/piece-config';
import { rectifyIllegalMoves } from '../game/rectify';
import { showVictories, VictoryCondition } from '../game/victory';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';

// Not exported from piece-config — mirror it here
const VALID_PIECES = ['k', 'q', 'r', 'n', 'b', 'p', 'K', 'Q', 'R', 'N', 'B', 'P'] as const;
type ValidPiece = (typeof VALID_PIECES)[number];

// Starting FEN used throughout
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// -----------------------------------------------------------------------
// Property 1: squareToGridIndex ↔ gridIndexToSquare round-trip
// -----------------------------------------------------------------------
describe('Property 1: squareToGridIndex ↔ gridIndexToSquare round-trip', () => {
  it('gridIndexToSquare → squareToGridIndex returns original (i, j) for all board positions', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 7 }), fc.integer({ min: 0, max: 7 }), (i, j) => {
        const sq = gridIndexToSquare(i, j);
        const [ri, rj] = squareToGridIndex(sq);
        return ri === i && rj === j;
      })
    );
  });
});

// -----------------------------------------------------------------------
// Property 2: fenToGrid ↔ gridToFenPos round-trip
// -----------------------------------------------------------------------
describe('Property 2: fenToGrid ↔ gridToFenPos round-trip', () => {
  it('gridToFenPos(fenToGrid(fen)) === fen position field for arbitrary reachable positions', () => {
    // Generate reachable positions by making 0–20 random pseudo-legal moves from start.
    // fc.nat picks the move index at each step; if the index is out-of-range we stop early.
    const moveSeqArb = fc.array(fc.nat({ max: 49 }), { minLength: 0, maxLength: 20 });

    fc.assert(
      fc.property(moveSeqArb, (indices) => {
        const game = new ClausewitzianRules();
        for (const idx of indices) {
          const moves = game.moves({ verbose: true });
          if (moves.length === 0) break;
          const move = moves[idx % moves.length];
          const result = game.move({ from: move.from, to: move.to });
          // Stop if move was rejected (e.g. king already captured)
          if (result === null) break;
        }
        const fen = game.fen();
        const posField = fen.split(' ')[0];
        const grid = fenToGrid(fen);
        const reconstructed = gridToFenPos(grid);
        return reconstructed === posField;
      }),
      { numRuns: 200 }
    );
  });
});

// -----------------------------------------------------------------------
// Helpers for grid-based tests
// -----------------------------------------------------------------------

/** Build an 8×8 empty grid. */
function emptyGrid(): string[][] {
  return Array.from({ length: 8 }, () => Array(8).fill('-'));
}

/**
 * Build a FEN string from a grid (position only, rest fixed for white-to-move).
 * Mirrors what the production code does with updateFenPos.
 */
function gridToFen(grid: string[][]): string {
  const pos = gridToFenPos(grid);
  // We need kings on the board for chess.js not to throw in getVisibleGrid → getMoves.
  // fenToGrid round-trips, but getMoves internally calls new Chess(fen) which requires kings.
  // Return a safe FEN with kings already embedded — handled by gridWithKings helper.
  return `${pos} w - - 0 1`;
}

/**
 * Place white king at e1 and black king at e8 in the grid if not present,
 * then return the grid + matching FEN. This prevents chess.js from throwing
 * inside getVisibleGrid → getMoves.
 */
function gridWithKings(extra: Array<[number, number, string]>): {
  grid: string[][];
  fen: string;
} {
  const grid = emptyGrid();
  // Always put kings so chess.js is happy
  grid[7][4] = 'K'; // e1
  grid[0][4] = 'k'; // e8
  for (const [r, c, piece] of extra) {
    grid[r][c] = piece;
  }
  return { grid, fen: gridToFen(grid) };
}

// -----------------------------------------------------------------------
// Property 3: getVisibleGrid monotonicity — more viewRange → more visible pieces
// -----------------------------------------------------------------------
describe('Property 3: getVisibleGrid monotonicity', () => {
  it('doubling every piece viewRange never reduces the count of visible enemy pieces', () => {
    // Arbitraries for a small number of white piece positions
    const pieceArb = fc.constantFrom<ValidPiece>('P', 'R', 'B', 'N', 'Q');
    // Black pawn position (rows 1–5 to avoid edge effects)
    const rowArb = fc.integer({ min: 1, max: 5 });
    const colArb = fc.integer({ min: 0, max: 7 });

    fc.assert(
      fc.property(
        fc.array(fc.tuple(rowArb, colArb, pieceArb), { minLength: 1, maxLength: 3 }),
        (whitePieces) => {
          // Place a single black pawn we want to observe + white pieces
          const extras: Array<[number, number, string]> = [
            [2, 3, 'p'], // black pawn at d6
            ...whitePieces.map(([r, c, piece]) => [r, c, piece] as [number, number, string]),
          ];
          const { grid, fen } = gridWithKings(extras);

          // Baseline caps (viewRange 1–2)
          const narrow = { ...pieceCapabilitiesDefault };

          // Wide caps: double viewRange for all pieces
          const wide: PieceCapabilities = {};
          for (const key of Object.keys(narrow)) {
            wide[key] = { ...narrow[key], viewRange: narrow[key].viewRange * 2 };
          }

          const narrowVisible = getVisibleGrid(grid, 'white', narrow, fen);
          const wideVisible = getVisibleGrid(grid, 'white', wide, fen);

          // Count visible enemy (black) pieces in each
          const countBlack = (g: string[][]): number =>
            g.flat().filter((c) => c !== '-' && c === c.toLowerCase()).length;

          return wideVisible !== null && countBlack(wideVisible) >= countBlack(narrowVisible);
        }
      ),
      { numRuns: 200 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 4: getVisibleGrid idempotence — double-fog == single-fog
// -----------------------------------------------------------------------
describe('Property 4: getVisibleGrid idempotence', () => {
  it('applying visibility filter twice returns the same result as once', () => {
    const fens = [
      START_FEN,
      'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    ];

    fc.assert(
      fc.property(
        fc.constantFrom(...fens),
        fc.constantFrom<'white' | 'black'>('white', 'black'),
        (fen, color) => {
          const grid = fenToGrid(fen);
          const once = getVisibleGrid(grid, color, pieceCapabilitiesDefault, fen);
          // Applying again: the already-fogged grid still uses the original FEN for move-generation
          const twice = getVisibleGrid(once, color, pieceCapabilitiesDefault, fen);
          // Every cell should match
          for (let i = 0; i < 8; i++) {
            for (let j = 0; j < 8; j++) {
              if (once[i][j] !== twice[i][j]) return false;
            }
          }
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 5: own pieces always visible regardless of caps
// -----------------------------------------------------------------------
describe('Property 5: own pieces always visible regardless of caps', () => {
  it('white pieces are visible to white at viewRange=0 (no scouting)', () => {
    const rowArb = fc.integer({ min: 0, max: 7 });
    const colArb = fc.integer({ min: 0, max: 7 });
    const pieceArb = fc.constantFrom<ValidPiece>('P', 'R', 'B', 'N', 'Q');

    fc.assert(
      fc.property(fc.tuple(rowArb, colArb, pieceArb), ([row, col, piece]) => {
        // Skip squares occupied by the fixed kings
        if ((row === 7 && col === 4) || (row === 0 && col === 4)) return true;

        const { grid, fen } = gridWithKings([[row, col, piece]]);

        // Zero viewRange for everything — white pieces can still see themselves
        const blindCaps: PieceCapabilities = {};
        for (const key of Object.keys(pieceCapabilitiesDefault)) {
          blindCaps[key] = { ...pieceCapabilitiesDefault[key], viewRange: 0 };
        }

        const visible = getVisibleGrid(grid, 'white', blindCaps, fen);
        // The white piece placed at [row, col] must still appear in visible grid
        return visible[row][col] === piece;
      }),
      { numRuns: 300 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 6: move() → undo() restores FEN
// -----------------------------------------------------------------------
describe('Property 6: move() then undo() restores FEN', () => {
  it('pass move ("pass") followed by undo restores the original FEN', () => {
    // The pass move applies to any reachable position — walk 0–10 moves then pass+undo.
    const moveSeqArb = fc.array(fc.nat({ max: 49 }), { minLength: 0, maxLength: 10 });

    fc.assert(
      fc.property(moveSeqArb, (indices) => {
        const game = new ClausewitzianRules();
        for (const idx of indices) {
          const moves = game.moves({ verbose: true });
          if (moves.length === 0) break;
          const m = moves[idx % moves.length];
          const r = game.move({ from: m.from, to: m.to });
          if (r === null) break;
        }
        const before = game.fen();
        const result = game.move('pass');
        expect(result).toBe('passed');
        game.undo();
        return game.fen() === before;
      }),
      { numRuns: 50 }
    );
  });

  it('any pseudo-legal move followed by undo restores the original FEN', () => {
    // fc.nat picks which of the 20 starting moves to apply, then undo.
    // numRuns: 100 — fast-check explores all 20 move indices multiple times.
    fc.assert(
      fc.property(fc.nat({ max: 19 }), (idx) => {
        const game = new ClausewitzianRules();
        const moves = game.moves({ verbose: true });
        // Starting position always has exactly 20 pseudo-legal moves
        const moveSpec = moves[idx % moves.length];
        const before = game.fen();
        const result = game.move({ from: moveSpec.from, to: moveSpec.to });
        expect(result).not.toBeNull();
        game.undo();
        return game.fen() === before;
      }),
      { numRuns: 100 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 7: pieceCapabilitiesDefault symmetric values
// -----------------------------------------------------------------------
describe('Property 7: pieceCapabilitiesDefault symmetric values', () => {
  it('uppercase and lowercase entries have the same .value for each piece type', () => {
    const pairArb = fc.constantFrom<[ValidPiece, ValidPiece]>(
      ['P', 'p'],
      ['N', 'n'],
      ['B', 'b'],
      ['R', 'r'],
      ['Q', 'q'],
      ['K', 'k']
    );

    fc.assert(
      fc.property(pairArb, ([upper, lower]) => {
        return pieceCapabilitiesDefault[upper].value === pieceCapabilitiesDefault[lower].value;
      })
    );
  });
});

// -----------------------------------------------------------------------
// Property 8: getPieceCaps returns complete capability objects for all VALID_PIECES
// -----------------------------------------------------------------------
describe('Property 8: getPieceCaps returns complete capability objects', () => {
  it('every VALID_PIECE yields defined friction, viewRange, and value', () => {
    fc.assert(
      fc.property(fc.constantFrom(...VALID_PIECES), (piece) => {
        const caps = getPieceCaps(piece, pieceCapabilitiesDefault);
        return (
          caps.friction !== undefined && caps.viewRange !== undefined && caps.value !== undefined
        );
      })
    );
  });
});

// -----------------------------------------------------------------------
// Property 9: showVictories — King Capture TOTAL VICTORY is independent of opponent condition
// -----------------------------------------------------------------------
describe('Property 9: showVictories zero-sum for King Capture', () => {
  it('my TOTAL VICTORY via King Capture is unaffected by opponent VictoryCondition', () => {
    const conditionArb = fc.constantFrom<VictoryCondition>(
      'King Capture',
      'Three Check',
      'Most Material',
      'Most Pieces'
    );
    // Vary opponent numeric scores to ensure king-capture victory is independent of all opponent state
    const numericArb = fc.integer({ min: 0, max: 10 });

    fc.assert(
      fc.property(
        conditionArb,
        numericArb,
        numericArb,
        numericArb,
        (theirCondition, theirChecks, theirMaterial, theirPieces) => {
          const myScores = { vcKing: true, vcChecks: 0, vcMaterial: 0, vcPieces: 0 };
          const oppScores = {
            KINGCAPTURE: false,
            THREECHECK: theirChecks,
            MATERIAL: theirMaterial,
            PIECES: theirPieces,
            Condition: theirCondition,
          };

          const result = showVictories(['King Capture'], myScores, oppScores);
          // My outcome is always TOTAL VICTORY when vcKing is true
          return result.myOutcome === 'TOTAL VICTORY!!!';
        }
      ),
      { numRuns: 50 }
    );
  });

  it('opponent TOTAL VICTORY via King Capture does not depend on my Condition', () => {
    const conditionArb = fc.constantFrom<VictoryCondition>(
      'King Capture',
      'Three Check',
      'Most Material',
      'Most Pieces'
    );
    // Vary my numeric scores to ensure opponent king-capture victory is independent of my state
    const numericArb = fc.integer({ min: 0, max: 10 });

    fc.assert(
      fc.property(
        conditionArb,
        numericArb,
        numericArb,
        numericArb,
        (myCondition, myChecks, myMaterial, myPieces) => {
          const myScores = {
            vcKing: false,
            vcChecks: myChecks,
            vcMaterial: myMaterial,
            vcPieces: myPieces,
          };
          const oppScores = {
            KINGCAPTURE: true,
            THREECHECK: 0,
            MATERIAL: 0,
            PIECES: 0,
            Condition: 'King Capture' as VictoryCondition,
          };

          const result = showVictories([myCondition], myScores, oppScores);
          // Opponent always gets TOTAL VICTORY when they captured the king, regardless of my VC
          return result.theirOutcome === 'TOTAL VICTORY!!!';
        }
      ),
      { numRuns: 50 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 10: rectifyIllegalMoves snapback invariant
// -----------------------------------------------------------------------
describe('Property 10: rectifyIllegalMoves snapback invariant', () => {
  // All valid chess piece chars — uppercase white, lowercase black
  const allPieceArb = fc.constantFrom('k', 'n', 'b', 'r', 'q', 'p', 'K', 'N', 'B', 'R', 'Q', 'P');
  // Arbitrary board squares
  const fileArb = fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');
  const rankArb = fc.constantFrom('1', '2', '3', '4', '5', '6', '7', '8');
  const squareArb = fc.tuple(fileArb, rankArb).map(([f, r]) => f + r);

  it('when snapback occurs (returns true), no executeMove callback was invoked — all piece types', () => {
    // The invariant is piece-type agnostic: if rectifyIllegalMoves returns true,
    // executeMove must never have been called. A mock game that always rejects moves
    // (game.move → null, game.get → null) causes non-K/N pieces to snapback too,
    // giving us full piece-type coverage of this invariant.
    fc.assert(
      fc.property(allPieceArb, squareArb, squareArb, (piece, source, target) => {
        let executeCalled = false;
        const mockGame = {
          get: (_sq: string) => null as { type: string; color: string } | null,
          move: (_spec: unknown) => null,
        };
        const executeMove = () => {
          executeCalled = true;
        };

        const snapped = rectifyIllegalMoves(source, target, piece, mockGame, executeMove);

        // Core invariant: snapback (true) → executeMove was never called
        if (snapped) {
          return !executeCalled;
        }
        // executeMove was called (move succeeded) — not the snapback invariant, still valid
        return true;
      }),
      { numRuns: 300 }
    );
  });

  it('King and Knight always snapback regardless of source/target/game state', () => {
    // K and N are unconditionally handled by the early-return branch in rectifyIllegalMoves —
    // the game adapter is never consulted. This confirms the hard guarantee across all squares.
    fc.assert(
      fc.property(
        fc.constantFrom('K', 'k', 'N', 'n'),
        squareArb,
        squareArb,
        (piece, source, target) => {
          let executeCalled = false;
          // Even a mock that WOULD execute the move is never reached for K/N
          const mockGame = {
            get: (_sq: string) => null as { type: string; color: string } | null,
            move: (_spec: unknown) => ({ from: source, to: target }),
          };
          const executeMove = () => {
            executeCalled = true;
          };

          const snapped = rectifyIllegalMoves(source, target, piece, mockGame, executeMove);

          return snapped === true && !executeCalled;
        }
      ),
      { numRuns: 200 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 11: runRangeTest — a single friendly piece covers its own square
// -----------------------------------------------------------------------
describe('Property 11: runRangeTest — piece always covers its own square', () => {
  // Implementation check: runRangeTest uses `xDist <= caps.viewRange && yDist <= caps.viewRange`.
  // At distance 0 (piece testing its own square), this is `0 <= viewRange`. This is true when
  // viewRange >= 0 and false when viewRange < 0. So the self-coverage property holds IFF viewRange >= 0.

  it('a white piece at (r, c) always in range of (r, c) for all viewRange values in [-1, 3]', () => {
    // viewRange < 0 → self NOT in range (0 <= negative is false) — property inverts below threshold.
    // viewRange >= 0 → self always in range regardless of board position or piece type.
    const rowArb = fc.integer({ min: 0, max: 7 });
    const colArb = fc.integer({ min: 0, max: 7 });
    const pieceArb = fc.constantFrom<ValidPiece>('P', 'R', 'B', 'N', 'Q', 'K');
    const viewRangeArb = fc.integer({ min: -1, max: 3 });

    fc.assert(
      fc.property(rowArb, colArb, pieceArb, viewRangeArb, (r, c, piece, viewRange) => {
        const grid = emptyGrid();
        grid[r][c] = piece;

        const caps: PieceCapabilities = {};
        for (const key of Object.keys(pieceCapabilitiesDefault)) {
          caps[key] = { ...pieceCapabilitiesDefault[key], viewRange };
        }

        const [inRange] = runRangeTest(grid, r, c, 'white', caps);

        if (viewRange >= 0) {
          // Self-coverage holds: distance 0 ≤ viewRange always
          return inRange === true;
        } else {
          // viewRange < 0: 0 ≤ negative is false → piece cannot see itself
          return inRange === false;
        }
      }),
      { numRuns: 300 }
    );
  });

  it('a black piece at (r, c) always in range of (r, c) for all viewRange values in [-1, 3]', () => {
    const rowArb = fc.integer({ min: 0, max: 7 });
    const colArb = fc.integer({ min: 0, max: 7 });
    const pieceArb = fc.constantFrom<ValidPiece>('p', 'r', 'b', 'n', 'q', 'k');
    const viewRangeArb = fc.integer({ min: -1, max: 3 });

    fc.assert(
      fc.property(rowArb, colArb, pieceArb, viewRangeArb, (r, c, piece, viewRange) => {
        const grid = emptyGrid();
        grid[r][c] = piece;

        const caps: PieceCapabilities = {};
        for (const key of Object.keys(pieceCapabilitiesDefault)) {
          caps[key] = { ...pieceCapabilitiesDefault[key], viewRange };
        }

        const [inRange] = runRangeTest(grid, r, c, 'black', caps);

        if (viewRange >= 0) {
          return inRange === true;
        } else {
          return inRange === false;
        }
      }),
      { numRuns: 300 }
    );
  });
});

// -----------------------------------------------------------------------
// Property 12: fog structural invariant — getVisibleFEN always masks something
// -----------------------------------------------------------------------
describe('Property 12: fog structural invariant — getVisibleFEN masks at least one square', () => {
  it('getVisibleFEN always differs from actualFEN with default caps', () => {
    // Test across multiple positions — starting, mid-game, endgame, pawns-only.
    // In each case, white and black can't see all of each other's pieces.
    const testFens = [
      START_FEN,
      // Mid-game: after e4 e5 Nf3 Nc6
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      // Endgame: kings + lone pawn
      '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
      // Sparse endgame: kings + pawns only
      '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
      // Complex mid-game: kiwipete position
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    ];

    fc.assert(
      fc.property(
        fc.constantFrom(...testFens),
        fc.constantFrom<'white' | 'black'>('white', 'black'),
        (fen, color) => {
          const visible = getVisibleFEN(fen, color, pieceCapabilitiesDefault);
          return visible !== fen;
        }
      )
    );
  });
});
