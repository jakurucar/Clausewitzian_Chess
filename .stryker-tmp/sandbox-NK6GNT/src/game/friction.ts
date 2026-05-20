// @ts-nocheck
import { PieceCapabilities } from './piece-config';

export type FrictionPieceValue = 'Pawn' | 'Rook' | 'Bishop' | 'Knight' | 'Queen' | 'King';

const chessPieces: Record<string, FrictionPieceValue> = {
  p: 'Pawn', r: 'Rook', b: 'Bishop', n: 'Knight', q: 'Queen', k: 'King',
};

// _frictionRandom: overrideable RNG. Use setFrictionRandom() in tests (namespace imports
// are read-only under strict ESM — direct reassignment of the `let` binding fails).
export let _frictionRandom: () => number = Math.random;

export function setFrictionRandom(fn: () => number): void {
  _frictionRandom = fn;
}

export function resetFrictionRandom(): void {
  _frictionRandom = Math.random;
}

export function getNextFP(): FrictionPieceValue {
  const fpArray = Object.keys(chessPieces);
  const raw = Math.floor(_frictionRandom() * 6);
  // Clamp: Math.floor(1.0 * 6) === 6 is out-of-range.
  const index = raw >= 6 ? 5 : raw;
  return chessPieces[fpArray[index]];
}

export function getFrictionPieceByVal(val: FrictionPieceValue): string {
  return Object.keys(chessPieces).find(key => chessPieces[key] === val)!;
}

// FrictionState encapsulates per-game friction state so that multiple game instances
// in the same JS context do not share globals (ADV-D2 fix).
// Use createFrictionState() in tests and wherever game isolation is needed.
export class FrictionState {
  private currentPiece: FrictionPieceValue = 'Pawn';
  private nextPiece: FrictionPieceValue = 'Pawn';

  setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
    this.currentPiece = fp != null ? fp : getNextFP();
  }

  setNextFrictionPiece(fp?: FrictionPieceValue | null): void {
    this.nextPiece = fp != null ? fp : getNextFP();
  }

  getCurrentFrictionPiece(): FrictionPieceValue {
    return this.currentPiece;
  }

  getNextFrictionPiece(): FrictionPieceValue {
    return this.nextPiece;
  }

  resetFriction(): void {
    this.currentPiece = 'Pawn';
    this.nextPiece = 'Pawn';
  }

  isFrictionBlocked(
    source: string,
    playerColor: 'white' | 'black',
    pieceCapabilities: PieceCapabilities,
    game: { get(sq: string): { type: string; color: string } | null | undefined },
  ): boolean {
    const piece = game.get(source);
    if (!piece) return false;
    const sourceType = playerColor === 'white' ? piece.type.toUpperCase() : piece.type.toLowerCase();
    const frictionKey = getFrictionPieceByVal(this.currentPiece);
    if (sourceType.toLowerCase() === frictionKey) {
      const fpCap = pieceCapabilities[sourceType];
      if (!fpCap) return false;
      return fpCap.friction;
    }
    return false;
  }
}

// Factory for isolated instances — use in tests and future multi-game support.
export function createFrictionState(): FrictionState {
  return new FrictionState();
}

// Module-level default instance. All existing callers (Play.jsx, useGameEvents.js,
// GameOverModal.jsx) use these forwarding exports unchanged.
const _default = new FrictionState();

export function setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
  _default.setCurrentFrictionPiece(fp);
}
export function setNextFrictionPiece(fp?: FrictionPieceValue | null): void {
  _default.setNextFrictionPiece(fp);
}
export function getCurrentFrictionPiece(): FrictionPieceValue {
  return _default.getCurrentFrictionPiece();
}
export function getNextFrictionPiece(): FrictionPieceValue {
  return _default.getNextFrictionPiece();
}
export function resetFriction(): void {
  _default.resetFriction();
}
export function isFrictionBlocked(
  source: string,
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities,
  game: { get(sq: string): { type: string; color: string } | null | undefined },
): boolean {
  return _default.isFrictionBlocked(source, playerColor, pieceCapabilities, game);
}
