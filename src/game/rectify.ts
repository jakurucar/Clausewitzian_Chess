import { squareToGridIndex, gridIndexToSquare } from './fog';

// project-wide ambient declaration — TypeScript config excludes DOM/Node console global
declare const console: { warn: (...args: unknown[]) => void; error: (...args: unknown[]) => void };

type DiagonalDirection = 'ul' | 'ur' | 'dr' | 'dl';

interface GameAdapter {
  get(square: string): { type: string; color: string } | null | undefined;
  move(moveSpec: { from: string; to: string; promotion?: string }): unknown | null;
}

type MoveObject = { from: string; to: string; [key: string]: unknown };

export function relaxIllegalPawnMove(
  source: string,
  target: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);

  if (sourceIdx[1] !== targetIdx[1]) return true;

  const newTRowIdx = targetIdx[0] > sourceIdx[0] ? sourceIdx[0] + 1 : sourceIdx[0] - 1;
  if (newTRowIdx < 0 || newTRowIdx > 7) return true;
  const newTarget = gridIndexToSquare(newTRowIdx, sourceIdx[1]);

  const rank = newTarget[1];
  const moveSpec =
    rank === '1' || rank === '8'
      ? { from: source, to: newTarget, promotion: 'q' }
      : { from: source, to: newTarget };
  const move = game.move(moveSpec);
  if (move) {
    executeMove(move as MoveObject);
    return false;
  }
  return true;
}

export function relaxIllegalHorizontalMove(
  source: string,
  target: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);
  const step = targetIdx[1] > sourceIdx[1] ? 1 : -1;

  const colRange =
    step > 0
      ? Array.from({ length: 7 - sourceIdx[1] }, (_, i) => sourceIdx[1] + 1 + i)
      : Array.from({ length: sourceIdx[1] }, (_, i) => sourceIdx[1] - 1 - i);

  for (const col of colRange) {
    const sq = gridIndexToSquare(sourceIdx[0], col);
    if (sq === target) break;
    const piece = game.get(sq);
    if (piece !== null && piece !== undefined) {
      const backCol = col - step;
      const backSq = gridIndexToSquare(sourceIdx[0], backCol);
      if (backSq === source) return true;
      const move = game.move({ from: source, to: backSq });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
  }

  return true;
}

export function relaxIllegalVerticalMove(
  source: string,
  target: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);
  const step = targetIdx[0] > sourceIdx[0] ? 1 : -1;

  const rowRange =
    step > 0
      ? Array.from({ length: 7 - sourceIdx[0] }, (_, i) => sourceIdx[0] + 1 + i)
      : Array.from({ length: sourceIdx[0] }, (_, i) => sourceIdx[0] - 1 - i);

  for (const row of rowRange) {
    const sq = gridIndexToSquare(row, sourceIdx[1]);
    if (sq === target) break;
    const piece = game.get(sq);
    if (piece !== null && piece !== undefined) {
      const backRow = row - step;
      const backSq = gridIndexToSquare(backRow, sourceIdx[1]);
      if (backSq === source) return true;
      const move = game.move({ from: source, to: backSq });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
  }

  return true;
}

export function relaxIllegalDiagonalMove(
  source: string,
  target: string,
  direction: DiagonalDirection,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void
): boolean {
  const dirDeltas: Record<DiagonalDirection, [number, number]> = {
    ul: [-1, -1],
    ur: [-1, +1],
    dr: [+1, +1],
    dl: [+1, -1],
  };
  const [rowStep, colStep] = dirDeltas[direction];

  const sourceIdx = squareToGridIndex(source);

  const rowsToEdge = rowStep > 0 ? 7 - sourceIdx[0] : sourceIdx[0];
  const colsToEdge = colStep > 0 ? 7 - sourceIdx[1] : sourceIdx[1];
  const steps = Math.min(rowsToEdge, colsToEdge);

  const range = Array.from({ length: steps }, (_, i) => i + 1);

  for (const i of range) {
    const row = sourceIdx[0] + rowStep * i;
    const col = sourceIdx[1] + colStep * i;
    const sq = gridIndexToSquare(row, col);
    if (sq === target) break;
    const piece = game.get(sq);
    if (piece !== null && piece !== undefined) {
      const backRow = row - rowStep;
      const backCol = col - colStep;
      const backSq = gridIndexToSquare(backRow, backCol);
      if (backSq === source) return true;
      const move = game.move({ from: source, to: backSq });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
  }

  return true;
}

export function rectifyIllegalMoves(
  source: string,
  target: string,
  pieceType: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void
): boolean {
  const pt = pieceType.toLowerCase();

  if (pt === 'k' || pt === 'n') {
    // Stryker equivalent: string literal mutation (warn message → '') does not affect return value.
    /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
    console.warn(`rectifyIllegalMoves: anomalous piece type '${pieceType}' at ${source}`);
    return true;
  }

  if (pt === 'p') {
    return relaxIllegalPawnMove(source, target, game, executeMove);
  }

  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);
  const rowDiff = targetIdx[0] - sourceIdx[0];
  const colDiff = targetIdx[1] - sourceIdx[1];

  if (pt === 'r') {
    if (rowDiff === 0) {
      return relaxIllegalHorizontalMove(source, target, game, executeMove);
    }
    if (colDiff === 0) {
      return relaxIllegalVerticalMove(source, target, game, executeMove);
    }
    // Stryker equivalent: string literal mutation (error message → '') does not affect return value.
    /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
    console.error(
      `rectifyIllegalMoves: rook move ${source}→${target} is neither horizontal nor vertical`
    );
    return true;
  }

  if (pt === 'b') {
    if (rowDiff === 0 || colDiff === 0 || Math.abs(rowDiff) !== Math.abs(colDiff)) {
      // Stryker equivalent: string literal mutation (error message → '') does not affect return value.
      /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
      console.error(`rectifyIllegalMoves: bishop move ${source}→${target} is not diagonal`);
      return true;
    }
    const direction = diagonalDirection(rowDiff, colDiff);
    return relaxIllegalDiagonalMove(source, target, direction, game, executeMove);
  }

  if (pt === 'q') {
    if (rowDiff === 0) {
      return relaxIllegalHorizontalMove(source, target, game, executeMove);
    }
    if (colDiff === 0) {
      return relaxIllegalVerticalMove(source, target, game, executeMove);
    }
    if (Math.abs(rowDiff) !== Math.abs(colDiff)) return true;
    const direction = diagonalDirection(rowDiff, colDiff);
    return relaxIllegalDiagonalMove(source, target, direction, game, executeMove);
  }

  // Stryker equivalent: string literal mutation (warn message → '') does not affect return value.
  /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
  console.warn(`rectifyIllegalMoves: unhandled piece type '${pieceType}'`);
  return true;
}

function diagonalDirection(rowDiff: number, colDiff: number): DiagonalDirection {
  if (rowDiff < 0 && colDiff < 0) return 'ul';
  if (rowDiff < 0 && colDiff > 0) return 'ur';
  if (rowDiff > 0 && colDiff > 0) return 'dr';
  if (rowDiff > 0 && colDiff < 0) return 'dl';
  // Axis-aligned or same-square inputs are unreachable here: callers guard with
  // Math.abs(rowDiff) === Math.abs(colDiff) before calling this function.
  throw new Error(`diagonalDirection: degenerate input rowDiff=${rowDiff} colDiff=${colDiff}`);
}
