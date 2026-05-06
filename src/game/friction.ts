import { PieceCapabilities } from './piece-config';

export type FrictionPieceValue = 'Pawn' | 'Rook' | 'Bishop' | 'Knight' | 'Queen' | 'King';

const chessPieces: Record<string, FrictionPieceValue> = {
  p: 'Pawn', r: 'Rook', b: 'Bishop', n: 'Knight', q: 'Queen', k: 'King',
};

let currentFrictionPiece: FrictionPieceValue = 'Pawn';
let nextFrictionPiece: FrictionPieceValue = 'Pawn';

// _frictionRandom can be overridden in tests to produce deterministic friction pieces.
// In production this is always Math.random.
export let _frictionRandom: () => number = Math.random;

export function getNextFP(): FrictionPieceValue {
  const fpArray = Object.keys(chessPieces);
  const index = Math.floor(_frictionRandom() * 6);
  return chessPieces[fpArray[index]];
}

export function getFrictionPieceByVal(val: FrictionPieceValue): string {
  return Object.keys(chessPieces).find(key => chessPieces[key] === val)!;
}

export function setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
  if (fp != null) {
    currentFrictionPiece = fp;
  } else {
    currentFrictionPiece = getNextFP();
  }
}

export function setNextFrictionPiece(fp?: FrictionPieceValue | null): void {
  if (fp != null) {
    nextFrictionPiece = fp;
  } else {
    nextFrictionPiece = getNextFP();
  }
}

export function getCurrentFrictionPiece(): FrictionPieceValue {
  return currentFrictionPiece;
}

export function getNextFrictionPiece(): FrictionPieceValue {
  return nextFrictionPiece;
}

export function resetFriction(): void {
  currentFrictionPiece = 'Pawn';
  nextFrictionPiece = 'Pawn';
}

export function isFrictionBlocked(
  source: string,
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities,
  game: { get(sq: string): { type: string; color: string } | null | undefined },
): boolean {
  const piece = game.get(source);
  if (!piece) return false;

  const sourceType = playerColor === 'white' ? piece.type.toUpperCase() : piece.type.toLowerCase();
  const frictionKey = getFrictionPieceByVal(currentFrictionPiece);

  if (sourceType.toLowerCase() === frictionKey) {
    const fpCap = pieceCapabilities[sourceType.toUpperCase()];
    if (!fpCap) return false;
    return fpCap.friction;
  }

  return false;
}
