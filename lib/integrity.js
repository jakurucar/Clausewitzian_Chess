'use strict';

const { Chess } = require('chess.js');

/**
 * Replay a game's move list through chess.js and report whether every move
 * was legal according to standard chess rules.
 *
 * Clausewitz-specific handling:
 *   - Pass moves ('--') are skipped (no chess.js equivalent, always legal by rule).
 *   - King-capture end states produce a kingless FEN — chess.js throws on load.
 *     We guard that and return 'unverifiable' so the record is honest.
 *   - Friction-blocked moves are never added to game.moves, so they don't appear.
 *   - Fog does not affect move legality.
 *
 * @param {string|null} startFen  FEN string for the initial board position.
 * @param {string[]}    moves     SAN move list in order (e.g. ['e4', 'd5', ...]).
 * @returns {{ integrity: 'valid'|'suspicious'|'unverifiable', failedAt?: string, reason?: string }}
 */
function validateMoveIntegrity(startFen, moves) {
    if (!startFen || typeof startFen !== 'string') {
        return { integrity: 'unverifiable', reason: 'no_start_fen' };
    }
    if (!Array.isArray(moves) || moves.length === 0) {
        return { integrity: 'unverifiable', reason: 'no_moves' };
    }

    let chess;
    try {
        chess = new Chess(startFen);
    } catch {
        // King-capture games end with a kingless FEN — chess.js throws on load.
        return { integrity: 'unverifiable', reason: 'fen_load_failed' };
    }

    for (const move of moves) {
        if (move === '--') {
            // Pass move — flip the active color by rebuilding the Chess instance
            // from a modified FEN. Recreating avoids chess.js 1.x API ambiguity
            // around load() vs constructor; both paths reach the same state.
            const parts = chess.fen().split(' ');
            parts[1] = parts[1] === 'w' ? 'b' : 'w';
            if (parts[1] === 'w') parts[5] = String(parseInt(parts[5], 10) + 1);
            try { chess = new Chess(parts.join(' ')); } catch { /* unloadable position */ }
            continue;
        }
        try {
            const result = chess.move(move, { strict: false });
            if (!result) {
                return { integrity: 'suspicious', failedAt: move };
            }
        } catch {
            return { integrity: 'suspicious', failedAt: move };
        }
    }

    return { integrity: 'valid' };
}

module.exports = { validateMoveIntegrity };
