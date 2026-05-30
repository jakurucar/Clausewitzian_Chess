/**
 * Unit tests for the bot AI evaluators (random, minimax, dispatcher).
 */

import { describe, it, expect, vi } from 'vitest';
import { randomMove } from '../../src/ai/random';
import { getBestMove } from '../../src/ai/minimax';
import { getBotMove } from '../../src/ai/index';
import { ClausewitzianRules } from '../../src/lib/clausewitzian-rules';

// ─── random evaluator ─────────────────────────────────────────────────────────

describe('random evaluator', () => {
    it('never returns the pass move token', () => {
        const rules = new ClausewitzianRules();
        for (let i = 0; i < 20; i++) {
            const result = randomMove(rules);
            expect(result).not.toBe('--');
            if (result !== 'pass') {
                expect((result as { from: string; to: string }).from).toBeDefined();
            }
        }
    });

    it('returns pass when no legal moves available', () => {
        const mockRules = {
            moves: vi.fn(() => []),
            getKings: () => ({
                w: { type: 'k', square: 'e1' },
                b: { type: 'k', square: 'e8' },
            }),
            game_over: () => false,
            fen: () => '8/8/8/8/8/8/8/8 w - - 0 1',
            board: () => Array(8).fill(Array(8).fill(null)),
        } as unknown as ClausewitzianRules;

        const result = randomMove(mockRules);
        expect(result).toBe('pass');
    });

    it('returns a valid {from, to} object for normal positions', () => {
        const rules = new ClausewitzianRules();
        const result = randomMove(rules);
        expect(result).not.toBe('pass');
        const move = result as { from: string; to: string };
        expect(typeof move.from).toBe('string');
        expect(move.from).toHaveLength(2);
        expect(typeof move.to).toBe('string');
        expect(move.to).toHaveLength(2);
    });
});

// ─── minimax evaluator ────────────────────────────────────────────────────────

describe('minimax evaluator', () => {
    it('captures a free queen at depth 1', () => {
        // White rook on a1, free black queen on e4, kings on e1/e8.
        // White rook can slide to e1 then capture... simpler: use a rook on e1 to take e4.
        // FEN: white rook on a4, black queen on e4, kings on e1/e8 — rook takes queen on e4.
        const fen = '4k3/8/8/8/R3q3/8/8/4K3 w - - 0 1';
        const rules = new ClausewitzianRules(fen);
        const result = getBestMove(rules, 'white', 1);
        expect(result).not.toBe('pass');
        const move = result as { from: string; to: string };
        // The rook on a4 captures the queen on e4
        expect(move.to).toBe('e4');
    });

    it('handles all-pass position (no legal moves) by returning pass', () => {
        const mockRules = {
            moves: vi.fn(() => []),
            getKings: () => ({
                w: { type: 'k', square: 'e1' },
                b: { type: 'k', square: 'e8' },
            }),
            game_over: () => false,
            fen: () => '8/8/8/8/8/8/8/8 w - - 0 1',
            board: () => Array(8).fill(Array(8).fill(null)),
            constructor: ClausewitzianRules,
        } as unknown as ClausewitzianRules;

        const result = getBestMove(mockRules, 'white', 1);
        expect(result).toBe('pass');
    });

    it('returns a valid move from start position at depth 2', () => {
        const rules = new ClausewitzianRules();
        const result = getBestMove(rules, 'white', 2);
        expect(result).not.toBe('pass');
        const move = result as { from: string; to: string };
        expect(typeof move.from).toBe('string');
        expect(move.from).toHaveLength(2);
        expect(typeof move.to).toBe('string');
        expect(move.to).toHaveLength(2);
    });
});

// ─── dispatcher ───────────────────────────────────────────────────────────────

describe('dispatcher (getBotMove)', () => {
    it('falls back to random on unknown difficulty', async () => {
        const rules = new ClausewitzianRules();
        const result = await getBotMove('test-game-id', rules, 'white', 'unknown');
        expect(result).toBeDefined();
        expect(result).not.toBeNull();
        // Should be either 'pass' or a {from, to} move object — never thrown
        if (result !== 'pass') {
            const move = result as { from: string; to: string };
            expect(typeof move.from).toBe('string');
            expect(typeof move.to).toBe('string');
        }
    });

    it('returns within 5 seconds timeout', async () => {
        const rules = new ClausewitzianRules();
        const start = Date.now();
        const result = await getBotMove('test-game-id', rules, 'white', 'random');
        const elapsed = Date.now() - start;
        expect(elapsed).toBeLessThan(5000);
        expect(result).toBeDefined();
    });
});
