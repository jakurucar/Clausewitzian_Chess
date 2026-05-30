import { describe, it, expect } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { matchesAnyPlayerFingerprint } = require('../../lib/fingerprint');

const fps = { white: '10.0.0.1', black: '10.0.0.2' };

describe('matchesAnyPlayerFingerprint', () => {
    it('matches white IP', () => expect(matchesAnyPlayerFingerprint('10.0.0.1', fps)).toBe(true));
    it('matches black IP', () => expect(matchesAnyPlayerFingerprint('10.0.0.2', fps)).toBe(true));
    it('does not match third-party IP', () => expect(matchesAnyPlayerFingerprint('10.0.0.3', fps)).toBe(false));
    it('does not match loopback — no loopback exception in matching logic', () =>
        expect(matchesAnyPlayerFingerprint('127.0.0.1', fps)).toBe(false));
    it('returns false for null ip', () => expect(matchesAnyPlayerFingerprint(null, fps)).toBe(false));
    it('returns false for empty string ip', () => expect(matchesAnyPlayerFingerprint('', fps)).toBe(false));
    it('returns false for null fingerprints', () => expect(matchesAnyPlayerFingerprint('10.0.0.1', null)).toBe(false));
    it('returns false for undefined fingerprints', () =>
        expect(matchesAnyPlayerFingerprint('10.0.0.1', undefined)).toBe(false));
    it('matches when only one side is stored', () =>
        expect(matchesAnyPlayerFingerprint('10.0.0.1', { black: '10.0.0.1' })).toBe(true));
    it('does not match IPv6 loopback against IPv4 entry', () =>
        expect(matchesAnyPlayerFingerprint('::1', fps)).toBe(false));
});
