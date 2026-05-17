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
  runRangeTest,
} from '../game/fog';
import {
  pieceCapabilitiesDefault,
  getPieceCaps,
  PieceCapabilities,
} from '../game/piece-config';
import { rectifyIllegalMoves } from '../game/rectify';
import { showVictories, VictoryCondition } from '../game/victory';
import { ClausewitzianRules } from '../lib/clausewitzian-rules';

// Not exported from piece-config — mirror it here
const VALID_PIECES = ['k', 'q', 'r', 'n', 'b', 'p', 'K', 'Q', 'R', 'N', 'B', 'P'] as const;
type ValidPiece = typeof VALID_PIECES[number];

// Starting FEN used throughout
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// -----------------------------------------------------------------------
// Property 1: squareToGridIndex ↔ gridIndexToSquare round-trip
// -----------------------------------------------------------------------
describe('Property 1: squareToGridIndex ↔ gridIndexToSquare round-trip', () => {
  it('gridIndexToSquare → squareToGridIndex returns original (i, j) for all board positions', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 7 }),
        fc.integer({ min: 0, max: 7 }),
        (i, j) => {
          const sq = gridIndexToSquare(i, j);
          const [ri, rj] = squareToGridIndex(sq);
          return ri === i && rj === j;
        },
      ),
    );
  });
});

// -----------------------------------------------------------------------
// Property 2: fenToGrid ↔ gridToFenPos round-trip
// -----------------------------------------------------------------------
describe('Property 2: fenToGrid ↔ gridToFenPos round-trip', () => {
  it('gridToFenPos(fenToGrid(fen)) === fen position field for valid FENs', () => {
    // Use a small set of structurally valid FENs as the generator universe
    const validFens = [
      START_FEN,
      'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      '8/8/8/8/8/8/8/R3K2R w KQ - 0 1',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    ];

    fc.assert(
      fc.property(fc.constantFrom(...validFens), (fen) => {
        const posField = fen.split(' ')[0];
        const grid = fenToGrid(fen);
        const reconstructed = gridToFenPos(grid);
        return reconstructed === posField;
      }),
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
        },
      ),
      { numRuns: 200 },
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
        },
      ),
      { numRuns: 100 },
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
      fc.property(
        fc.tuple(rowArb, colArb, pieceArb),
        ([row, col, piece]) => {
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
        },
      ),
      { numRuns: 300 },
    );
  });
});

// -----------------------------------------------------------------------
// Property 6: move() → undo() restores FEN
// -----------------------------------------------------------------------
describe('Property 6: move() then undo() restores FEN', () => {
  it('pass move ("pass") followed by undo restores the original FEN', () => {
    fc.assert(
      fc.property(fc.constant(null), () => {
        const game = new ClausewitzianRules();
        const before = game.fen();
        const result = game.move('pass');
        expect(result).toBe('passed');
        game.undo();
        return game.fen() === before;
      }),
      { numRuns: 1 },
    );
  });

  it('any legal starting move followed by undo restores the original FEN', () => {
    // All 20 legal starting moves as source/target pairs
    const startingMoves = [
      { from: 'a2', to: 'a3' }, { from: 'a2', to: 'a4' },
      { from: 'b2', to: 'b3' }, { from: 'b2', to: 'b4' },
      { from: 'c2', to: 'c3' }, { from: 'c2', to: 'c4' },
      { from: 'd2', to: 'd3' }, { from: 'd2', to: 'd4' },
      { from: 'e2', to: 'e3' }, { from: 'e2', to: 'e4' },
      { from: 'f2', to: 'f3' }, { from: 'f2', to: 'f4' },
      { from: 'g2', to: 'g3' }, { from: 'g2', to: 'g4' },
      { from: 'h2', to: 'h3' }, { from: 'h2', to: 'h4' },
      { from: 'b1', to: 'a3' }, { from: 'b1', to: 'c3' },
      { from: 'g1', to: 'f3' }, { from: 'g1', to: 'h3' },
    ];

    fc.assert(
      fc.property(fc.constantFrom(...startingMoves), (moveSpec) => {
        const game = new ClausewitzianRules();
        const before = game.fen();
        const result = game.move(moveSpec);
        expect(result).not.toBeNull();
        game.undo();
        return game.fen() === before;
      }),
      { numRuns: 20 },
    );
  });
});

// -----------------------------------------------------------------------
// Property 7: pieceCapabilitiesDefault symmetric values
// -----------------------------------------------------------------------
describe('Property 7: pieceCapabilitiesDefault symmetric values', () => {
  it('uppercase and lowercase entries have the same .value for each piece type', () => {
    const pairArb = fc.constantFrom<[ValidPiece, ValidPiece]>(
      ['P', 'p'], ['N', 'n'], ['B', 'b'], ['R', 'r'], ['Q', 'q'], ['K', 'k'],
    );

    fc.assert(
      fc.property(pairArb, ([upper, lower]) => {
        return pieceCapabilitiesDefault[upper].value === pieceCapabilitiesDefault[lower].value;
      }),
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
          caps.friction !== undefined &&
          caps.viewRange !== undefined &&
          caps.value !== undefined
        );
      }),
    );
  });
});

// -----------------------------------------------------------------------
// Property 9: showVictories — King Capture TOTAL VICTORY is independent of opponent condition
// -----------------------------------------------------------------------
describe('Property 9: showVictories zero-sum for King Capture', () => {
  it('my TOTAL VICTORY via King Capture is unaffected by opponent VictoryCondition', () => {
    const conditionArb = fc.constantFrom<VictoryCondition>(
      'King Capture', 'Three Check', 'Most Material', 'Most Pieces',
    );

    fc.assert(
      fc.property(conditionArb, (theirCondition) => {
        const myScores = { vcKing: true, vcChecks: 0, vcMaterial: 0, vcPieces: 0 };
        const oppScores = {
          KINGCAPTURE: false,
          THREECHECK: 0,
          MATERIAL: 0,
          PIECES: 0,
          Condition: theirCondition,
        };

        const result = showVictories(myScores, oppScores, 'King Capture');
        // My outcome is always TOTAL VICTORY when vcKing is true
        return result.myOutcome === 'TOTAL VICTORY!!!';
      }),
    );
  });

  it('opponent TOTAL VICTORY via King Capture does not depend on my Condition', () => {
    const conditionArb = fc.constantFrom<VictoryCondition>(
      'King Capture', 'Three Check', 'Most Material', 'Most Pieces',
    );

    fc.assert(
      fc.property(conditionArb, (myCondition) => {
        const myScores = { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 };
        const oppScores = {
          KINGCAPTURE: true,
          THREECHECK: 0,
          MATERIAL: 0,
          PIECES: 0,
          Condition: 'King Capture' as VictoryCondition,
        };

        const result = showVictories(myScores, oppScores, myCondition);
        // Opponent always gets TOTAL VICTORY when they captured the king, regardless of my VC
        return result.theirOutcome === 'TOTAL VICTORY!!!';
      }),
    );
  });
});

// -----------------------------------------------------------------------
// Property 10: rectifyIllegalMoves snapback invariant
// -----------------------------------------------------------------------
describe('Property 10: rectifyIllegalMoves snapback invariant', () => {
  it('when snapback occurs (returns true), no executeMove callback was invoked', () => {
    // rectifyIllegalMoves returns true when it snaps back (no move executed).
    // We verify the executeMove callback is never called when return value is true.
    // Test with piece types that always snap back: King and Knight.
    const snapbackPieces = ['K', 'k', 'N', 'n'];
    const squareArb = fc.constantFrom('e1', 'e4', 'd4', 'a1', 'h8', 'c3');

    fc.assert(
      fc.property(
        fc.constantFrom(...snapbackPieces),
        squareArb,
        squareArb,
        (piece, source, target) => {
          let executeCalled = false;
          const mockGame = {
            get: (_sq: string) => null as { type: string; color: string } | null,
            move: (_spec: unknown) => null,
          };
          const executeMove = () => { executeCalled = true; };

          const snapped = rectifyIllegalMoves(source, target, piece, mockGame, executeMove);

          // For K and N, rectifyIllegalMoves always returns true (snapback)
          // and must never call executeMove
          if (snapped) {
            return !executeCalled;
          }
          // If somehow it didn't snap back, that's also fine — not our invariant here
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });

  it('when snapback occurs for pawn (null game.move), executeMove is never called', () => {
    // Pawn with a game that always rejects moves → snapback → executeMove never called
    fc.assert(
      fc.property(
        fc.constantFrom('P', 'p'),
        fc.constantFrom('e2', 'd3', 'f4', 'a5'),
        fc.constantFrom('e4', 'd5', 'f6', 'a7'),
        (piece, source, target) => {
          let executeCalled = false;
          const mockGame = {
            get: (_sq: string) => null as { type: string; color: string } | null,
            move: (_spec: unknown) => null, // always reject
          };
          const executeMove = () => { executeCalled = true; };

          const snapped = rectifyIllegalMoves(source, target, piece, mockGame, executeMove);

          if (snapped) {
            return !executeCalled;
          }
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});

// -----------------------------------------------------------------------
// Property 11: runRangeTest — a single friendly piece covers its own square
// -----------------------------------------------------------------------
describe('Property 11: runRangeTest — piece always covers its own square', () => {
  it('a piece at (r, c) is always in range of (r, c) with any viewRange ≥ 0', () => {
    // runRangeTest(grid, row, col, playerColor, caps) → [inRange, maxJamming]
    // If a white piece is at (r, c) and we test range from (r, c), distance is 0
    // → always in range regardless of viewRange (even 0).
    const rowArb = fc.integer({ min: 0, max: 7 });
    const colArb = fc.integer({ min: 0, max: 7 });
    const pieceArb = fc.constantFrom<ValidPiece>('P', 'R', 'B', 'N', 'Q', 'K');

    fc.assert(
      fc.property(rowArb, colArb, pieceArb, (r, c, piece) => {
        const grid = emptyGrid();
        grid[r][c] = piece; // white piece

        // Caps with viewRange = 0 — distance to self is always ≤ 0, so still in range
        const zeroCaps: PieceCapabilities = {};
        for (const key of Object.keys(pieceCapabilitiesDefault)) {
          zeroCaps[key] = { ...pieceCapabilitiesDefault[key], viewRange: 0 };
        }

        const [inRange] = runRangeTest(grid, r, c, 'white', zeroCaps);
        return inRange === true;
      }),
      { numRuns: 300 },
    );
  });

  it('black piece at (r, c) is always in range of (r, c) for black player with viewRange ≥ 0', () => {
    const rowArb = fc.integer({ min: 0, max: 7 });
    const colArb = fc.integer({ min: 0, max: 7 });
    const pieceArb = fc.constantFrom<ValidPiece>('p', 'r', 'b', 'n', 'q', 'k');

    fc.assert(
      fc.property(rowArb, colArb, pieceArb, (r, c, piece) => {
        const grid = emptyGrid();
        grid[r][c] = piece; // black piece

        const zeroCaps: PieceCapabilities = {};
        for (const key of Object.keys(pieceCapabilitiesDefault)) {
          zeroCaps[key] = { ...pieceCapabilitiesDefault[key], viewRange: 0 };
        }

        const [inRange] = runRangeTest(grid, r, c, 'black', zeroCaps);
        return inRange === true;
      }),
      { numRuns: 300 },
    );
  });
});
