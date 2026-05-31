'use strict';

// Piece values for material scoring (king not counted — captured separately)
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0, P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

/**
 * Replay a stored move list through a fresh ClausewitzianRules instance and
 * compute score metrics for server-side validation.
 *
 * @param {Array} moves - Array of { from, to, san, captured?, friction? } or { pass: true, friction? }
 * @param {Function} ClausewitzianRules - Constructor loaded from dist/
 * @returns {{ threeCheck: { white: number, black: number }, kingCapture: boolean,
 *             material: { white: number, black: number }, pieces: { white: number, black: number } }}
 */
function replayAndValidate(moves, ClausewitzianRules) {
  const rules = new ClausewitzianRules();
  const checks = { white: 0, black: 0 };
  const material = { white: 0, black: 0 };
  let kingCapture = false;

  for (const entry of moves) {
    if (!entry || typeof entry !== 'object') continue;

    const isPass = entry.pass === true;

    if (isPass) {
      try { rules.move('pass'); } catch { /* ignore — pass may not be legal in replay */ }
      continue;
    }

    if (!entry.from || !entry.to) continue;

    // Track king capture before applying the move (captured field from stored record)
    if (entry.captured === 'k' || entry.captured === 'K') {
      kingCapture = true;
    }

    // Track material from stored captured field
    if (entry.captured && PIECE_VALUES[entry.captured] !== undefined) {
      // The side that just moved captures — determine from turn before move
      const movingSide = rules.turn() === 'w' ? 'white' : 'black';
      material[movingSide] += PIECE_VALUES[entry.captured];
    }

    let result = null;
    try {
      result = rules.move({ from: entry.from, to: entry.to });
    } catch {
      // Move illegal in replay (can happen with deviated moves in king-missing FENs)
    }

    if (!result) continue;

    // After the move, check if the side to move is in check (opponent just delivered check)
    try {
      if (rules.inCheck()) {
        const checkedSide = rules.turn() === 'w' ? 'white' : 'black';
        checks[checkedSide]++;
      }
    } catch { /* ignore */ }
  }

  // Surviving pieces: parse final FEN piece placement
  const pieces = { white: 0, black: 0 };
  try {
    const fen = rules.fen();
    const placement = fen.split(' ')[0];
    for (const ch of placement) {
      if (ch >= 'A' && ch <= 'Z') pieces.white++;
      else if (ch >= 'a' && ch <= 'z') pieces.black++;
    }
  } catch { /* ignore */ }

  return { threeCheck: checks, kingCapture, material, pieces };
}

/**
 * Compare server-replayed scores against client-reported scores.
 * Returns an array of mismatch descriptions. Empty array = all match.
 *
 * @param {{ threeCheck, kingCapture, material, pieces }} replayed
 * @param {{ KINGCAPTURE, THREECHECK, MATERIAL, PIECES, pColor }} reported
 * @returns {string[]}
 */
function detectMismatches(replayed, reported) {
  const mismatches = [];
  const color = reported.pColor; // 'white' | 'black'

  if (reported.KINGCAPTURE !== undefined && reported.KINGCAPTURE !== null) {
    // Client sends boolean; older clients may send 0/1. Normalize both to boolean.
    const clientKC = typeof reported.KINGCAPTURE === 'boolean' ? reported.KINGCAPTURE : reported.KINGCAPTURE !== 0;
    if (replayed.kingCapture !== clientKC) {
      mismatches.push(`KINGCAPTURE: client=${reported.KINGCAPTURE} server=${replayed.kingCapture}`);
    }
  }

  if (typeof reported.THREECHECK === 'number' && color) {
    const replayedChecks = replayed.threeCheck[color] ?? 0;
    if (Math.abs(replayedChecks - reported.THREECHECK) > 1) {
      // Allow ±1 tolerance — check detection after deviated moves may drift by one
      mismatches.push(`THREECHECK: client=${reported.THREECHECK} server=${replayedChecks} color=${color}`);
    }
  }

  if (typeof reported.MATERIAL === 'number' && color) {
    const replayedMat = replayed.material[color] ?? 0;
    if (Math.abs(replayedMat - reported.MATERIAL) > 2) {
      // Allow ±2 tolerance — deviated captures may differ
      mismatches.push(`MATERIAL: client=${reported.MATERIAL} server=${replayedMat} color=${color}`);
    }
  }

  if (typeof reported.PIECES === 'number' && color) {
    const replayedPieces = replayed.pieces[color] ?? 0;
    if (Math.abs(replayedPieces - reported.PIECES) > 1) {
      mismatches.push(`PIECES: client=${reported.PIECES} server=${replayedPieces} color=${color}`);
    }
  }

  return mismatches;
}

module.exports = { replayAndValidate, detectMismatches };
