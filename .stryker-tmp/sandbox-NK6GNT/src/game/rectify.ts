// @ts-nocheck
import { squareToGridIndex, gridIndexToSquare } from './fog';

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
  executeMove: (move: MoveObject) => void,
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);

  const newTRowIdx = targetIdx[0] > sourceIdx[0] ? sourceIdx[0] + 1 : sourceIdx[0] - 1;
  const newTarget = gridIndexToSquare(newTRowIdx, sourceIdx[1]);

  // Stryker equivalent: this guard is dead code in any reachable execution.
  // newTRowIdx is always sourceIdx[0] ± 1, so newTarget can only equal source when
  // source and target share the same row — impossible for a pawn move (vertical only).
  /* v8 ignore next */
  /* Stryker disable next-line EqualityOperator,BlockStatement -- dead code, v8 ignore applies */
  if (newTarget === source) return true;

  const rank = newTarget[1];
  const moveSpec = (rank === '1' || rank === '8')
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
  executeMove: (move: MoveObject) => void,
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);
  const step = targetIdx[1] > sourceIdx[1] ? 1 : -1;

  let newCol = sourceIdx[1] + step;
  // stopper: safety guard against infinite loops, not the primary termination condition
  let stopper = 0;
  let newTarget = gridIndexToSquare(sourceIdx[0], newCol);

  // Stryker equivalent: stopper < 8 — max valid horizontal path is 7 steps (a→h), so stopper
  // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
  // produce identical behaviour and cannot be killed by any reachable board position.
  /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
  while (newTarget !== target && stopper < 8) {
    if (newCol < 0 || newCol > 7) break;
    if (game.get(newTarget) !== null && game.get(newTarget) !== undefined) {
      const backCol = newCol - step;
      newTarget = gridIndexToSquare(sourceIdx[0], backCol);
      if (newTarget === source) return true;
      const move = game.move({ from: source, to: newTarget });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
    newCol += step;
    stopper++;
    newTarget = gridIndexToSquare(sourceIdx[0], newCol);
  }

  return true;
}

export function relaxIllegalVerticalMove(
  source: string,
  target: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void,
): boolean {
  const sourceIdx = squareToGridIndex(source);
  const targetIdx = squareToGridIndex(target);
  const step = targetIdx[0] > sourceIdx[0] ? 1 : -1;

  let newRow = sourceIdx[0] + step;
  // stopper: safety guard against infinite loops, not the primary termination condition
  let stopper = 0;
  let newTarget = gridIndexToSquare(newRow, sourceIdx[1]);

  // Stryker equivalent: stopper < 8 — max valid vertical path is 7 steps (rank 1→8), so stopper
  // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
  // produce identical behaviour and cannot be killed by any reachable board position.
  /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
  while (newTarget !== target && stopper < 8) {
    if (newRow < 0 || newRow > 7) break;
    if (game.get(newTarget) !== null && game.get(newTarget) !== undefined) {
      const backRow = newRow - step;
      newTarget = gridIndexToSquare(backRow, sourceIdx[1]);
      if (newTarget === source) return true;
      const move = game.move({ from: source, to: newTarget });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
    newRow += step;
    stopper++;
    newTarget = gridIndexToSquare(newRow, sourceIdx[1]);
  }

  return true;
}

export function relaxIllegalDiagonalMove(
  source: string,
  target: string,
  direction: DiagonalDirection,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void,
): boolean {
  const dirDeltas: Record<DiagonalDirection, [number, number]> = {
    ul: [-1, -1],
    ur: [-1, +1],
    dr: [+1, +1],
    dl: [+1, -1],
  };
  const [rowStep, colStep] = dirDeltas[direction];

  const sourceIdx = squareToGridIndex(source);

  let newRow = sourceIdx[0] + rowStep;
  let newCol = sourceIdx[1] + colStep;
  // stopper: safety guard against infinite loops, not the primary termination condition
  let stopper = 0;
  let newTarget = gridIndexToSquare(newRow, newCol);

  // Stryker equivalent: stopper < 8 — longest diagonal is 7 steps (a1→h8), so stopper
  // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
  // produce identical behaviour and cannot be killed by any reachable board position.
  /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
  while (newTarget !== target && stopper < 8) {
    if (newRow < 0 || newRow > 7 || newCol < 0 || newCol > 7) break;
    if (game.get(newTarget) !== null && game.get(newTarget) !== undefined) {
      const backRow = newRow - rowStep;
      const backCol = newCol - colStep;
      newTarget = gridIndexToSquare(backRow, backCol);
      if (newTarget === source) return true;
      const move = game.move({ from: source, to: newTarget });
      if (move) {
        executeMove(move as MoveObject);
        return false;
      }
      return true;
    }
    newRow += rowStep;
    newCol += colStep;
    stopper++;
    newTarget = gridIndexToSquare(newRow, newCol);
  }

  return true;
}

export function rectifyIllegalMoves(
  source: string,
  target: string,
  pieceType: string,
  game: GameAdapter,
  executeMove: (move: MoveObject) => void,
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
    console.error(`rectifyIllegalMoves: rook move ${source}→${target} is neither horizontal nor vertical`);
    return true;
  }

  if (pt === 'b') {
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
  return 'dl';
}
