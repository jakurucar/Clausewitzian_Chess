import { PieceCapabilities, ChessPiece } from './piece-config';

export type FrictionOutcome = 'normal' | 'deviated' | 'blocked';

export interface FrictionResult {
  outcome: FrictionOutcome;
  /** Only set when outcome === 'deviated'. */
  actualMove?: { from: string; to: string };
  frictionPiece: FrictionPieceValue | null;
}

export type FrictionPieceValue = 'Pawn' | 'Rook' | 'Bishop' | 'Knight' | 'Queen' | 'King';

const chessPieces: Record<string, FrictionPieceValue> = {
  p: 'Pawn',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  q: 'Queen',
  k: 'King',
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
  // Clamp: Math.floor(1.0 * 6) === 6 is out-of-range.
  const index = Math.min(Math.floor(_frictionRandom() * 6), 5);
  return chessPieces[fpArray[index]];
}

export function getFrictionPieceByVal(val: FrictionPieceValue): string {
  const key = Object.keys(chessPieces).find((k) => chessPieces[k] === val);
  if (key === undefined) {
    throw new TypeError(
      `getFrictionPieceByVal: no chess key found for FrictionPieceValue "${val}"`
    );
  }
  return key;
}

// FrictionState encapsulates per-game friction state so that multiple game instances
// in the same JS context do not share globals (ADV-D2 fix).
// Use createFrictionState() in tests and wherever game isolation is needed.
export class FrictionState {
  private currentPiece: FrictionPieceValue | null = 'Pawn';
  private nextPiece: FrictionPieceValue = 'Pawn';

  // Pass null to enter sticky-disabled mode: currentPiece stays null until explicitly
  // set to a real piece. Pass undefined (or omit) to pick a random piece via getNextFP().
  setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
    if (fp === null) {
      this.currentPiece = null;
    } else {
      this.currentPiece = fp != null ? fp : getNextFP();
    }
  }

  // Pass a FrictionPieceValue to pin the next piece. Omit (or pass undefined) to
  // pick randomly via getNextFP(). null is not accepted — use setCurrentFrictionPiece(null)
  // for sticky-disabled mode.
  setNextFrictionPiece(fp?: FrictionPieceValue): void {
    this.nextPiece = fp !== undefined ? fp : getNextFP();
  }

  getCurrentFrictionPiece(): FrictionPieceValue | null {
    return this.currentPiece;
  }

  getNextFrictionPiece(): FrictionPieceValue {
    return this.nextPiece;
  }

  // Advance friction: rotate nextPiece → currentPiece, randomize next.
  // No-ops when currentPiece is null (sticky-disabled mode set via setCurrentFrictionPiece(null)).
  advanceFriction(): void {
    if (this.currentPiece === null) return;
    this.currentPiece = this.nextPiece;
    this.nextPiece = getNextFP();
  }

  resetFriction(): void {
    this.currentPiece = 'Pawn';
    this.nextPiece = 'Pawn';
  }

  isFrictionBlocked(
    source: string,
    playerColor: 'white' | 'black',
    pieceCapabilities: PieceCapabilities,
    game: { get(sq: string): { type: string; color: string } | null | undefined }
  ): boolean {
    if (this.currentPiece === null) return false;
    const piece = game.get(source);
    if (!piece) return false;
    const sourceType =
      playerColor === 'white' ? piece.type.toUpperCase() : piece.type.toLowerCase();
    const frictionKey = getFrictionPieceByVal(this.currentPiece);
    if (sourceType.toLowerCase() === frictionKey) {
      const fpCap = pieceCapabilities[sourceType as ChessPiece];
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

// Module-level default instance. Callers (Play.jsx, useGameEvents.js) use these forwarding exports.
const _default = new FrictionState();

export function setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
  _default.setCurrentFrictionPiece(fp);
}
export function setNextFrictionPiece(fp?: FrictionPieceValue): void {
  _default.setNextFrictionPiece(fp);
}
export function getCurrentFrictionPiece(): FrictionPieceValue | null {
  return _default.getCurrentFrictionPiece();
}
export function advanceFriction(): void {
  _default.advanceFriction();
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
  game: { get(sq: string): { type: string; color: string } | null | undefined }
): boolean {
  return _default.isFrictionBlocked(source, playerColor, pieceCapabilities, game);
}

type GameWithMoves = {
  get(sq: string): { type: string; color: string } | null | undefined;
  moves(options: { verbose: true; square: string }): Array<{ from: string; to: string }>;
};

/**
 * Three-state friction resolution. Called client-side before a move is submitted.
 *
 * If friction does not apply to the moving piece, returns outcome 'normal'.
 * If friction applies, rolls _frictionRandom():
 *   < 1/3  → normal
 *   1/3–2/3 → deviated (random legal destination ≠ intendedTo; falls back to blocked if none)
 *   ≥ 2/3  → blocked
 */
export function resolveFriction(
  from: string,
  playerColor: 'white' | 'black',
  pieceCapabilities: PieceCapabilities,
  game: GameWithMoves,
  intendedTo?: string,
  state?: FrictionState
): FrictionResult {
  const frictionPiece = (state ?? _default).getCurrentFrictionPiece();

  if (!(state ?? _default).isFrictionBlocked(from, playerColor, pieceCapabilities, game)) {
    return { outcome: 'normal', frictionPiece };
  }

  const roll = _frictionRandom();

  if (roll < 1 / 3) {
    return { outcome: 'normal', frictionPiece };
  }

  if (roll < 2 / 3) {
    const candidates = game
      .moves({ verbose: true, square: from })
      .filter((m) => m.to !== intendedTo);

    if (candidates.length === 0) {
      return { outcome: 'blocked', frictionPiece };
    }

    const pick =
      candidates[
        Math.min(Math.floor(_frictionRandom() * candidates.length), candidates.length - 1)
      ];
    return { outcome: 'deviated', actualMove: { from, to: pick.to }, frictionPiece };
  }

  return { outcome: 'blocked', frictionPiece };
}
