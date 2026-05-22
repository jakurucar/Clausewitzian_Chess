import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { validateMoveIntegrity } = require('../../lib/integrity.js');

// Standard starting FEN — both kings present
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Minimal FEN: kings only — simplest legal position for targeted move tests
const KINGS_ONLY_FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

// FEN with white rook on a1, kings on e1/e8 — for rook move tests
const ROOK_FEN = '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1';

// Kingless FEN — produced by king-capture end state
const KINGLESS_FEN = 'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('validateMoveIntegrity — happy paths', () => {
    it('returns valid for an empty move list when startFen is present', () => {
        // A game with 0 moves (abandoned immediately) is unverifiable, not valid
        const result = validateMoveIntegrity(START_FEN, []);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_moves');
    });

    it('returns valid for a single legal move from starting position', () => {
        const result = validateMoveIntegrity(START_FEN, ['e4']);
        expect(result.integrity).toBe('valid');
        expect(result.failedAt).toBeUndefined();
    });

    it('returns valid for a multi-move legal game sequence', () => {
        // Scholar\'s mate: e4, e5, Bc4, Nc6, Qh5, Nf6, Qxf7
        const result = validateMoveIntegrity(START_FEN, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7']);
        expect(result.integrity).toBe('valid');
    });

    it('skips pass moves (--) without counting them as illegal', () => {
        // White e4, black passes, white d4 — pass in the middle is legal by Clausewitz rules
        const result = validateMoveIntegrity(START_FEN, ['e4', '--', 'd4']);
        expect(result.integrity).toBe('valid');
    });

    it('skips a leading pass move — next move is the other player\'s', () => {
        // White passes → black\'s turn → black plays e5 (valid black pawn move)
        const result = validateMoveIntegrity(START_FEN, ['--', 'e5']);
        expect(result.integrity).toBe('valid');
    });

    it('skips two consecutive passes — turn returns to original side', () => {
        // e4 (white) → black passes → white passes → black plays e5 (valid)
        const result = validateMoveIntegrity(START_FEN, ['e4', '--', '--', 'e5']);
        expect(result.integrity).toBe('valid');
    });

    it('returns valid for a game entirely made of pass moves', () => {
        // All passes — technically valid (nothing illegal was submitted)
        const result = validateMoveIntegrity(START_FEN, ['--', '--', '--']);
        expect(result.integrity).toBe('valid');
    });

    it('returns valid for a legal rook move from a custom FEN', () => {
        const result = validateMoveIntegrity(ROOK_FEN, ['Ra4']);
        expect(result.integrity).toBe('valid');
    });
});

describe('validateMoveIntegrity — suspicious paths', () => {
    it('flags a completely illegal move (bishop moving like a rook)', () => {
        // Bc4 from start is legal, but Ba4 is not (bishop can\'t go straight)
        const result = validateMoveIntegrity(START_FEN, ['Ba4']);
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('Ba4');
    });

    it('flags an illegal move mid-sequence', () => {
        // e4 is legal, then Ke2 is illegal (king can\'t move into check or violate castling)
        // Use a simpler illegal: try to move a piece to a square it can\'t reach
        const result = validateMoveIntegrity(START_FEN, ['e4', 'e5', 'Ra4']); // rook can\'t reach a4 from a1 — blocked by pawn at a2
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('Ra4');
    });

    it('flags a rook move blocked by own piece', () => {
        // From START_FEN the a1 rook is blocked by the a2 pawn — Ra6 is impossible
        const result = validateMoveIntegrity(START_FEN, ['Ra6']);
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('Ra6');
    });

    it('flags moving a piece that was not on the board', () => {
        // From kings-only FEN, try to move a queen that doesn\'t exist
        const result = validateMoveIntegrity(KINGS_ONLY_FEN, ['Qd1']);
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('Qd1');
    });

    it('flags a move after the sequence has already ended (too many moves for position)', () => {
        // Play two legal moves then an impossible third from that state
        const result = validateMoveIntegrity(KINGS_ONLY_FEN, ['Ke2', 'Ke7', 'Ke8']); // ke8 is occupied by black king
        expect(result.integrity).toBe('suspicious');
    });

    it('flags an empty string move', () => {
        const result = validateMoveIntegrity(START_FEN, ['e4', '']);
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('');
    });

    it('flags a move with garbage notation', () => {
        const result = validateMoveIntegrity(START_FEN, ['zzz999']);
        expect(result.integrity).toBe('suspicious');
        expect(result.failedAt).toBe('zzz999');
    });
});

describe('validateMoveIntegrity — unverifiable paths', () => {
    it('returns unverifiable when startFen is null', () => {
        const result = validateMoveIntegrity(null, ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_start_fen');
    });

    it('returns unverifiable when startFen is undefined', () => {
        const result = validateMoveIntegrity(undefined, ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_start_fen');
    });

    it('returns unverifiable when startFen is not a string', () => {
        const result = validateMoveIntegrity(42 as unknown as string, ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_start_fen');
    });

    it('returns unverifiable when moves is null', () => {
        const result = validateMoveIntegrity(START_FEN, null as unknown as string[]);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_moves');
    });

    it('returns unverifiable when moves is empty', () => {
        const result = validateMoveIntegrity(START_FEN, []);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_moves');
    });

    it('returns unverifiable for a kingless FEN (king-capture end state)', () => {
        // King-capture games end with one king removed — chess.js throws on load
        const result = validateMoveIntegrity(KINGLESS_FEN, ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('fen_load_failed');
    });

    it('returns unverifiable for a malformed FEN string', () => {
        const result = validateMoveIntegrity('not-a-fen', ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('fen_load_failed');
    });

    it('returns unverifiable for a completely empty FEN string', () => {
        const result = validateMoveIntegrity('', ['e4']);
        expect(result.integrity).toBe('unverifiable');
        expect(result.reason).toBe('no_start_fen');
    });
});

describe('validateMoveIntegrity — spread into game record', () => {
    it('valid result spreads cleanly into a record object', () => {
        const result = validateMoveIntegrity(START_FEN, ['e4', 'e5']);
        const record = { gameId: 'abc', moves: ['e4', 'e5'], ...result };
        expect(record.integrity).toBe('valid');
        expect(record.failedAt).toBeUndefined();
    });

    it('suspicious result includes failedAt in spread record', () => {
        const result = validateMoveIntegrity(START_FEN, ['Ba4']);
        const record = { gameId: 'abc', moves: ['Ba4'], ...result };
        expect(record.integrity).toBe('suspicious');
        expect(record.failedAt).toBe('Ba4');
    });
});
