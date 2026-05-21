import { describe, it, expect } from 'vitest';
import { ADJECTIVES, NOUNS, VALID_USERNAMES, isValidUsername, randomUsername } from '../lib/usernames.js';

describe('usernames — word list integrity', () => {
    it('has 30 adjectives', () => {
        expect(ADJECTIVES).toHaveLength(30);
    });

    it('has 25 nouns', () => {
        expect(NOUNS).toHaveLength(25);
    });

    it('VALID_USERNAMES has exactly 750 entries (30 × 25)', () => {
        expect(VALID_USERNAMES.size).toBe(750);
    });

    it('no duplicate adjectives', () => {
        expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
    });

    it('no duplicate nouns', () => {
        expect(new Set(NOUNS).size).toBe(NOUNS.length);
    });

    it('all entries in VALID_USERNAMES follow adj+noun pattern', () => {
        for (const name of VALID_USERNAMES) {
            const adj = ADJECTIVES.find((a) => name.startsWith(a));
            expect(adj).toBeDefined();
            const noun = name.slice(adj!.length);
            expect(NOUNS).toContain(noun);
        }
    });
});

describe('isValidUsername', () => {
    it('accepts a known valid combination', () => {
        expect(isValidUsername('SneakyRook')).toBe(true);
    });

    it('accepts another valid combination', () => {
        expect(isValidUsername('BrashStalemate')).toBe(true);
    });

    it('rejects a plain word that is not a combination', () => {
        expect(isValidUsername('Sneaky')).toBe(false);
    });

    it('rejects an empty string', () => {
        expect(isValidUsername('')).toBe(false);
    });

    it('rejects a random word', () => {
        expect(isValidUsername('randomword')).toBe(false);
    });

    it('rejects a valid adj + invalid noun', () => {
        expect(isValidUsername('SneakyTable')).toBe(false);
    });

    it('rejects a combination with wrong case', () => {
        expect(isValidUsername('sneakyrook')).toBe(false);
    });

    it('rejects an XSS payload', () => {
        expect(isValidUsername('<script>alert(1)</script>')).toBe(false);
    });

    it('rejects a SQL injection attempt', () => {
        expect(isValidUsername("' OR 1=1 --")).toBe(false);
    });

    it('rejects null-like value coerced to string', () => {
        expect(isValidUsername('null')).toBe(false);
        expect(isValidUsername('undefined')).toBe(false);
    });
});

describe('randomUsername', () => {
    it('returns a string', () => {
        expect(typeof randomUsername()).toBe('string');
    });

    it('returns a valid username on every call', () => {
        for (let i = 0; i < 50; i++) {
            expect(isValidUsername(randomUsername())).toBe(true);
        }
    });

    it('produces different values across calls (statistical randomness)', () => {
        const results = new Set(Array.from({ length: 20 }, () => randomUsername()));
        // With 750 combinations, getting 20 identical values is astronomically unlikely
        expect(results.size).toBeGreaterThan(1);
    });

    it('always starts with a capital letter (adjective is capitalised)', () => {
        for (let i = 0; i < 20; i++) {
            const name = randomUsername();
            expect(name[0]).toBe(name[0].toUpperCase());
        }
    });
});
