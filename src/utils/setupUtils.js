/**
 * Pure helper functions for Setup piece placement logic.
 * No React, no side effects, no store access.
 */

/**
 * Returns true if `square` is within `playerColor`'s setup zone.
 * White zone: ranks 1–2. Black zone: ranks 7–8.
 *
 * @param {string} square - Algebraic square, e.g. 'e2'
 * @param {'white'|'black'} playerColor
 * @returns {boolean}
 */
export function isMyZone(square, playerColor) {
  const rank = parseInt(square[1], 10);
  return playerColor === 'white' ? rank <= 2 : rank >= 7;
}

/**
 * Checks whether placing `piece` on `square` is allowed given current state.
 *
 * Rules checked (in order):
 * 1. Zone — square must be in playerColor's setup zone.
 * 2. King uniqueness — only one king of a given color may exist; a king being
 *    dragged onto the square it already occupies is allowed (replace-in-place).
 * 3. Budget — (currentBudget - costOfExistingPieceOnSquare + costOfNewPiece) ≤ maxBudget.
 * 4. Piece count — replacing keeps count the same; adding a new piece must not
 *    push count above 16.
 *
 * @param {string} piece - Piece code, e.g. 'wQ'
 * @param {string} square - Target square, e.g. 'e2'
 * @param {Object.<string,string>} position - Current board position map
 * @param {'white'|'black'} playerColor
 * @param {number} budget - Current total cost of all placed pieces
 * @param {number} maxBudget
 * @param {number} pieceCount - Current count of placed pieces
 * @param {function(string): number} getPieceValue - Returns point cost for a piece code
 * @returns {{ ok: boolean, reason?: 'zone'|'budget'|'king'|'limit' }}
 */
export function canPlacePiece(
  piece,
  square,
  position,
  playerColor,
  budget,
  maxBudget,
  pieceCount,
  getPieceValue
) {
  if (!isMyZone(square, playerColor)) {
    return { ok: false, reason: 'zone' };
  }

  const typeChar = piece[1];
  if (typeChar === 'K') {
    const colorPrefix = piece[0];
    const kingCode = `${colorPrefix}K`;
    const existingKingSquare = Object.keys(position).find((sq) => position[sq] === kingCode);
    // Reject if a king already exists somewhere other than the target square
    if (existingKingSquare && existingKingSquare !== square) {
      return { ok: false, reason: 'king' };
    }
  }

  const cost = getPieceValue(piece);
  const existingCost = position[square] ? getPieceValue(position[square]) : 0;
  if (budget - existingCost + cost > maxBudget) {
    return { ok: false, reason: 'budget' };
  }

  // Replacing an existing piece on the square doesn't increase the count
  const newCount = position[square] ? pieceCount : pieceCount + 1;
  if (newCount > 16) {
    return { ok: false, reason: 'limit' };
  }

  return { ok: true };
}

/**
 * Derives budget total and piece count from a position map.
 *
 * @param {Object.<string,string>} position - Current board position map
 * @param {function(string): number} getPieceValue - Returns point cost for a piece code
 * @returns {{ budget: number, pieceCount: number }}
 */
export function computeBudget(position, getPieceValue) {
  let budget = 0;
  let pieceCount = 0;
  for (const code of Object.values(position)) {
    budget += getPieceValue(code);
    pieceCount += 1;
  }
  return { budget, pieceCount };
}
