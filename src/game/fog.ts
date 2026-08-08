import { Chess, Move } from 'chess.js';
import { PieceCapabilities, getPieceCaps } from './piece-config';

export type { PieceCapabilities };
export { getPieceCaps };

export function fenToGrid(fen: string): string[][] {
  const fenLines = fen.split(' ')[0].split('/');
  if (fenLines.length !== 8) {
    throw new Error('Problem parsing FEN, not enough lines found.');
  }

  return fenLines.map((rank) => {
    const squares: string[] = [];
    for (const ch of rank) {
      const n = parseInt(ch, 10);
      if (isNaN(n)) {
        squares.push(ch);
      } else {
        for (let k = 0; k < n; k++) squares.push('-');
      }
    }
    if (squares.length !== 8) {
      throw new Error('Problem parsing FEN, failed to translate numbers correctly.');
    }
    return squares;
  });
}

export function gridToFenPos(grid: string[][]): string {
  if (grid.length !== 8 || grid[0].length !== 8) {
    throw new Error('Problem converting grid to fen, initial dim check on pos failed.');
  }

  return grid
    .map((rank) => {
      let result = '';
      let empty = 0;
      for (const sq of rank) {
        if (sq === '-') {
          empty++;
        } else {
          if (empty > 0) {
            result += empty.toString();
            empty = 0;
          }
          result += sq;
        }
      }
      if (empty > 0) result += empty.toString();
      return result;
    })
    .join('/');
}

export function updateFenPos(pos: string, originalFEN: string): string {
  const fields = originalFEN.split(' ');
  fields[0] = pos;
  return fields.join(' ');
}

export function gridIndexToSquare(i: number, j: number): string {
  if (i < 0 || i > 7 || j < 0 || j > 7) {
    throw new RangeError(`gridIndexToSquare: indices out of bounds (i=${i}, j=${j})`);
  }
  // Explicit tuple ensures exhaustive mapping; the RangeError above guarantees j+1 ∈ [1,8].
  const indMap: readonly string[] = ['', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const rank = (8 - i).toString();
  const file = indMap[j + 1] as string;
  return file + rank;
}

export function squareToGridIndex(sq: string): [number, number] {
  const fileMap: Record<string, number> = {
    a: 1,
    b: 2,
    c: 3,
    d: 4,
    e: 5,
    f: 6,
    g: 7,
    h: 8,
  };
  if (!sq || !(sq[0] in fileMap)) {
    throw new RangeError(`squareToGridIndex: invalid square "${sq}"`);
  }
  const rank = parseInt(sq[1], 10);
  if (isNaN(rank) || rank < 1 || rank > 8) {
    throw new RangeError(`squareToGridIndex: invalid rank in square "${sq}"`);
  }
  const col = fileMap[sq[0]] - 1;
  const row = 8 - rank;
  return [row, col];
}

export function getMoves(fen: string, color: 'w' | 'b'): InstanceType<typeof Move>[] {
  const fields = fen.split(' ');
  // Pad to 6 fields so index writes below never create sparse-array holes.
  // A bare position FEN ("rnbqkbnr/...") has only 1 field; even "... w KQkq -" has 4.
  while (fields.length < 6) fields.push('0');
  fields[1] = color;
  // castling disabled — custom setup means no guaranteed starting positions for king/rook
  fields[2] = '-';
  fields[3] = '-';
  // chess.js 1.4.0 accepts string digits for halfmove/fullmove clocks
  fields[4] = '0';
  const modifiedFen = fields.join(' ');

  try {
    const tempGame = new Chess(modifiedFen);
    const rawMoves: unknown = (tempGame as any)._moves({ legal: false });
    if (!Array.isArray(rawMoves))
      throw new Error('_moves() did not return an array — chess.js internal API changed');
    return (rawMoves as unknown[]).map((raw) => new Move(tempGame, raw as any));
  } catch (err) {
    console.warn(`getMoves: Chess() threw for FEN "${modifiedFen}":`, err);
    return [];
  }
}

export function runRangeTest(
  grid: string[][],
  row: number,
  col: number,
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities
): [boolean, number] {
  let inRange = false;
  let maxJamming = 0;

  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      if (grid[x][y] === '-') continue;

      const isFriendly =
        playerColor === 'white'
          ? grid[x][y] === grid[x][y].toUpperCase()
          : grid[x][y] === grid[x][y].toLowerCase();

      if (!isFriendly) continue;

      const xDist = Math.abs(x - row);
      const yDist = Math.abs(y - col);
      let caps: ReturnType<typeof getPieceCaps>;
      try {
        caps = getPieceCaps(grid[x][y], pieceCapabilities);
      } catch (err) {
        console.warn(`runRangeTest: getPieceCaps threw for piece "${grid[x][y]}":`, err);
        continue;
      }

      // Chebyshev distance — square visibility, not circular
      if (xDist <= caps.viewRange && yDist <= caps.viewRange) {
        inRange = true;
        maxJamming = Math.max(maxJamming, caps.jammingValue);
      }
    }
  }

  return [inRange, maxJamming];
}

// isThreatening: returns true if the opponent piece at currSquare has a capture move whose
// TARGET (a friendly piece) has showThreatening=true — i.e., the friendly piece opts in to
// revealing its attacker. The attacker is made visible because of the target's capability, not its own.
export function isThreatening(
  theirMoves: InstanceType<typeof Move>[],
  currSquare: string,
  pieceCapabilities: PieceCapabilities,
  game: { get(sq: string): { type: string; color: string } | null | undefined }
): boolean {
  for (const m of theirMoves) {
    if (m.captured !== undefined) {
      if (m.from === currSquare) {
        const attackedPiece = game.get(m.to);
        if (attackedPiece) {
          const apKey =
            attackedPiece.color === 'w'
              ? attackedPiece.type.toUpperCase()
              : attackedPiece.type.toLowerCase();
          const apCaps = getPieceCaps(apKey, pieceCapabilities);
          if (apCaps.showThreatening) return true;
        }
      }
    }
  }
  return false;
}

// isThreatened: returns true if a friendly piece at currSquare has a capture move that LANDS
// on an opponent piece with showThreatened=true — i.e., the opponent piece opts in to revealing
// itself when under attack. The attacker (friendly) is passed myMoves; currSquare is the TARGET.
// NOTE: both names read as "the piece at currSquare is X" — isThreatening means "this opponent
// piece is threatening someone who opted in"; isThreatened means "this opponent piece is being
// threatened by someone who opted in". See behavior-specs.md §fog for the authoritative definition.
export function isThreatened(
  myMoves: InstanceType<typeof Move>[],
  currSquare: string,
  pieceCapabilities: PieceCapabilities,
  game: { get(sq: string): { type: string; color: string } | null | undefined }
): boolean {
  for (const m of myMoves) {
    if (m.captured !== undefined) {
      if (m.to === currSquare) {
        const attackingPiece = game.get(m.from);
        if (attackingPiece) {
          const agKey =
            attackingPiece.color === 'w'
              ? attackingPiece.type.toUpperCase()
              : attackingPiece.type.toLowerCase();
          const agCaps = getPieceCaps(agKey, pieceCapabilities);
          if (agCaps.showThreatened) return true;
        }
      }
    }
  }
  return false;
}

export function getVisibleGrid(
  grid: string[][],
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities,
  fen: string
): string[][] {
  const vGrid: string[][] = grid.map((rank) => [...rank]);

  const myColor = playerColor[0].toLowerCase() as 'w' | 'b';
  const theirColor = myColor === 'w' ? 'b' : 'w';

  const allMyMoves = getMoves(fen, myColor);
  const allTheirMoves = getMoves(fen, theirColor);
  let tempGame: { get(sq: string): { type: string; color: string } | null | undefined };
  try {
    tempGame = new Chess(fen);
  } catch (err) {
    /* v8 ignore next */
    console.warn(
      `getVisibleGrid: Chess() threw for FEN "${fen}" — threat detection degraded:`,
      err
    );
    /* v8 ignore next */
    tempGame = { get: () => undefined };
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      if (grid[i][j] === '-') continue;

      const isOwn =
        playerColor === 'white'
          ? grid[i][j] === grid[i][j].toUpperCase()
          : grid[i][j] === grid[i][j].toLowerCase();

      if (isOwn) continue;

      let pCaps: ReturnType<typeof getPieceCaps>;
      try {
        pCaps = getPieceCaps(grid[i][j], pieceCapabilities);
      } catch (err) {
        console.warn(`getVisibleGrid: getPieceCaps threw for piece "${grid[i][j]}":`, err);
        vGrid[i][j] = '-';
        continue;
      }
      const [inRange, maxJamming] = runRangeTest(grid, i, j, playerColor, pieceCapabilities);

      if (inRange && pCaps.sightStrength >= maxJamming) continue;

      const currSquare = gridIndexToSquare(i, j);

      if (isThreatening(allTheirMoves, currSquare, pieceCapabilities, tempGame)) continue;
      if (isThreatened(allMyMoves, currSquare, pieceCapabilities, tempGame)) continue;

      vGrid[i][j] = '-';
    }
  }

  return vGrid;
}

export function getVisibleFEN(
  actualFEN: string,
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities
): string {
  const grid = fenToGrid(actualFEN);
  const vGrid = getVisibleGrid(grid, playerColor, pieceCapabilities, actualFEN);
  const visibleFENPos = gridToFenPos(vGrid);
  return updateFenPos(visibleFENPos, actualFEN);
}
