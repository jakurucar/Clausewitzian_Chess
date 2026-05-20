/**
 * Server integration tests — auth guards and login validation.
 *
 * These tests spin up a real Express + Socket.io server against a stubbed
 * MongoDB so the auth paths added in sessions 10–11 are covered without
 * needing a running database. Vitest's module-mock system replaces the mongo
 * util before app.js is loaded.
 *
 * Test categories:
 *   P2 — Auth guard tests (resign, readyup, move, gameover, kingcapture, lobby)
 *   P3 — Login validation (duplicate name, invalid chars, empty, length)
 */
// @ts-nocheck


import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { EventEmitter } from 'events';
import type { Socket as ServerSocket } from 'socket.io';
import { io as ioc, Socket } from 'socket.io-client';

// ─── Stubs ────────────────────────────────────────────────────────────────────
//
// vi.mock calls are hoisted to before any imports by Vitest's transformer, so
// the stubs are in place when app.js is require()d below.

// MongoDB stub: init calls back immediately (no real connection needed),
// getDb returns a minimal MongoClient-shaped object.
vi.mock('../../database/mongo', () => {
    const stub = new EventEmitter() as EventEmitter & {
        db: () => { collection: (name: string) => { insertOne: (doc: unknown) => Promise<{ insertedId: string }> } };
    };
    stub.db = () => ({
        collection: (_name: string) => ({
            insertOne: (_doc: unknown) => Promise.resolve({ insertedId: 'stub' }),
        }),
    });
    return {
        default: {
            init: (cb: (err: null) => void) => cb(null),
            getDb: () => stub,
        },
        // Named exports mirror what app.js expects via require()
        init: (cb: (err: null) => void) => cb(null),
        getDb: () => stub,
    };
});

// settings-resolve stub: app.js does require('./src/game/settings-resolve').
// The TypeScript source cannot be required by Node without compilation, so we
// stub it here. Tests that exercise settings logic live in settings-resolve.test.ts.
vi.mock('../../src/game/settings-resolve', () => {
    const DEFAULT_MATCH_SETTINGS = { maxTurns: 20, maxBudget: 42, fullFog: false };
    const MATCH_SETTINGS_NUMERIC = new Set(['maxTurns', 'maxBudget']);
    // resolveSettings is used by the settingsResolve socket handler — return a
    // no-op stub so auth guard tests don't depend on its implementation.
    const resolveSettings = () => null;
    return { DEFAULT_MATCH_SETTINGS, MATCH_SETTINGS_NUMERIC, resolveSettings };
});

// ─── Server bootstrap ─────────────────────────────────────────────────────────

// Port 0 → OS assigns a free ephemeral port. Avoids collisions with the dev
// server (3000) and parallel test runs.
process.env.PORT = '0';
// Deterministic color assignment: inviter always white. Prevents flaky
// "which color am I?" logic in happy-path tests.
process.env.TEST_COLOR = 'inviter';

// Use createRequire so we can load the CJS app.js from a TypeScript test file.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { startServer, server } = require('../../app.js') as {
    startServer: (cb: (err: Error | null) => void) => void;
    server: import('http').Server;
};

let serverUrl: string;

beforeAll(
    () =>
        new Promise<void>((resolve, reject) => {
            startServer((err: Error | null) => {
                if (err) return reject(err);
                const addr = server.address();
                const port = typeof addr === 'object' && addr ? (addr as { port: number }).port : 3000;
                serverUrl = `http://localhost:${port}`;
                resolve();
            });
        }),
    15_000,
);

afterAll(() => {
    server.close();
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Creates a socket.io client connected to the test server. */
function connect(): Socket {
    return ioc(serverUrl, { autoConnect: true, transports: ['websocket'] });
}

/**
 * Creates a client, connects, and logs in with userId.
 * Resolves once the server emits the login acknowledgement.
 */
function connectAndLogin(userId: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
        const socket = connect();
        socket.once('login', () => resolve(socket));
        socket.once('loginfailure', (payload) =>
            reject(new Error(`Login failed for "${userId}": ${JSON.stringify(payload)}`)),
        );
        socket.once('connect_error', reject);
        socket.once('connect', () => socket.emit('login', userId));
    });
}

/**
 * Waits for a single named event on socket.
 * Rejects after timeoutMs if the event never arrives.
 */
function waitForEvent<T = unknown>(socket: Socket, event: string, timeoutMs = 3000): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error(`Timed out waiting for "${event}" on socket`)),
            timeoutMs,
        );
        socket.once(event, (payload: T) => {
            clearTimeout(timer);
            resolve(payload);
        });
    });
}

/**
 * Full invite → accept → joingame handshake.
 * With TEST_COLOR=inviter, the inviter is always white.
 *
 * Sequence:
 *   inviter  → sendinvite(inviteeId)
 *   invitee  ← invitereceived(inviterId)
 *   invitee  → inviteaccepted(inviterId)
 *   inviter  ← inviteaccepted(inviteeId)
 *   inviter  → invite(inviteeId)       ← this starts the game
 *   both     ← joingame(game, color)
 */
async function startGame(
    inviterId: string,
    inviteeId: string,
): Promise<{ inviter: Socket; invitee: Socket; gameId: string }> {
    const inviter = await connectAndLogin(inviterId);
    const invitee = await connectAndLogin(inviteeId);

    inviter.emit('sendinvite', inviteeId);
    await waitForEvent(invitee, 'invitereceived');

    invitee.emit('inviteaccepted', inviterId);
    await waitForEvent(inviter, 'inviteaccepted');

    // Register joingame listeners BEFORE emitting invite to avoid the race.
    const [inviterJoin, inviteeJoin] = await Promise.all([
        waitForEvent<{ game: { id: string }; color: string }>(inviter, 'joingame'),
        waitForEvent<{ game: { id: string }; color: string }>(invitee, 'joingame'),
        Promise.resolve().then(() => inviter.emit('invite', inviteeId)),
    ]);

    const gameId = inviterJoin.game.id;
    expect(inviteeJoin.game.id).toBe(gameId);
    return { inviter, invitee, gameId };
}

// ─── P3: Login validation ──────────────────────────────────────────────────────

describe('P3 — login validation', () => {
    it('duplicate username is rejected with loginfailure', async () => {
        const s1 = await connectAndLogin('DupUser');

        const s2 = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s2.once('loginfailure', () => resolve('loginfailure'));
            s2.once('login', () => resolve('login'));
            s2.once('connect', () => s2.emit('login', 'DupUser'));
        });

        expect(result).toBe('loginfailure');
        s1.disconnect();
        s2.disconnect();
    });

    it('username containing XSS chars is rejected', async () => {
        const s = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            s.once('connect', () => s.emit('login', '<script>alert(1)</script>'));
        });
        expect(result).toBe('loginfailure');
        s.disconnect();
    });

    it('username with spaces is rejected', async () => {
        const s = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            s.once('connect', () => s.emit('login', 'has space'));
        });
        expect(result).toBe('loginfailure');
        s.disconnect();
    });

    it('empty username is rejected', async () => {
        const s = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            s.once('connect', () => s.emit('login', ''));
        });
        expect(result).toBe('loginfailure');
        s.disconnect();
    });

    it('whitespace-only username is rejected', async () => {
        const s = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            s.once('connect', () => s.emit('login', '   '));
        });
        expect(result).toBe('loginfailure');
        s.disconnect();
    });

    it('username longer than 30 characters is rejected', async () => {
        const s = connect();
        const longName = 'a'.repeat(31);
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            s.once('connect', () => s.emit('login', longName));
        });
        expect(result).toBe('loginfailure');
        s.disconnect();
    });

    it('valid username with underscores and hyphens is accepted', async () => {
        const s = await connectAndLogin('valid_user-ok');
        expect(s.connected).toBe(true);
        s.disconnect();
    });
});

// ─── P2: resign auth guard ────────────────────────────────────────────────────

describe('P2 — resign auth guard', () => {
    it('userId mismatch emits autherror for resign', async () => {
        const s = await connectAndLogin('ResignMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('resign', { userId: 'SomeoneElse', gameId: 'fake-id' });

        const err = await errPromise;
        expect(err.event).toBe('resign');
        s.disconnect();
    });

    it('correct userId but not a participant emits autherror for resign', async () => {
        const s = await connectAndLogin('ResignNotParticipant1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('resign', { userId: 'ResignNotParticipant1', gameId: 'nonexistent-game-id' });

        const err = await errPromise;
        expect(err.event).toBe('resign');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── P2: readyup auth guard ───────────────────────────────────────────────────

describe('P2 — readyup auth guard', () => {
    it('userId mismatch emits autherror for readyup', async () => {
        const s = await connectAndLogin('ReadyupMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('readyup', { userId: 'WrongUser', gameId: 'fake-id' });

        const err = await errPromise;
        expect(err.event).toBe('readyup');
        s.disconnect();
    });

    it('correct userId but not a participant emits autherror for readyup', async () => {
        const s = await connectAndLogin('ReadyupNotParticipant1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('readyup', { userId: 'ReadyupNotParticipant1', gameId: 'nonexistent-game-id' });

        const err = await errPromise;
        expect(err.event).toBe('readyup');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── P2: move auth guard ──────────────────────────────────────────────────────

describe('P2 — move auth guard', () => {
    it('userId mismatch emits autherror for move', async () => {
        const s = await connectAndLogin('MoveMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('move', { userId: 'ImpostorUser', gameId: 'fake-id', board: null });

        const err = await errPromise;
        expect(err.event).toBe('move');
        s.disconnect();
    });

    it('correct userId but not a participant emits autherror for move', async () => {
        const s = await connectAndLogin('MoveNotParticipant1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('move', { userId: 'MoveNotParticipant1', gameId: 'nonexistent-game-id', board: null });

        const err = await errPromise;
        expect(err.event).toBe('move');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── P2: gameover auth guard ──────────────────────────────────────────────────

describe('P2 — gameover auth guard', () => {
    it('userId mismatch emits autherror for gameover', async () => {
        const s = await connectAndLogin('GameoverMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('gameover', { userId: 'CheatUser', gameId: 'fake-id' });

        const err = await errPromise;
        expect(err.event).toBe('gameover');
        s.disconnect();
    });

    it('correct userId but not a participant emits autherror for gameover', async () => {
        const s = await connectAndLogin('GameoverNotParticipant1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('gameover', { userId: 'GameoverNotParticipant1', gameId: 'nonexistent-game-id' });

        const err = await errPromise;
        expect(err.event).toBe('gameover');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── P2: kingcapture auth guard ───────────────────────────────────────────────

describe('P2 — kingcapture auth guard', () => {
    it('userId mismatch emits autherror for kingcapture', async () => {
        const s = await connectAndLogin('KCMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('kingcapture', { userId: 'WrongUser', gameId: 'fake-id' });

        const err = await errPromise;
        expect(err.event).toBe('kingcapture');
        s.disconnect();
    });

    it('correct userId but not a participant emits autherror for kingcapture', async () => {
        const s = await connectAndLogin('KCNotParticipant1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('kingcapture', { userId: 'KCNotParticipant1', gameId: 'nonexistent-game-id' });

        const err = await errPromise;
        expect(err.event).toBe('kingcapture');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── P2: lobby auth guard ─────────────────────────────────────────────────────

describe('P2 — lobby auth guard', () => {
    it('userId mismatch emits autherror for lobby', async () => {
        const s = await connectAndLogin('LobbyMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('lobby', 'SomeOtherUser');

        const err = await errPromise;
        expect(err.event).toBe('lobby');
        s.disconnect();
    });
});

// ─── Happy path: full game flow ───────────────────────────────────────────────

describe('happy path — resign after game starts', () => {
    it('invitee receives resign event when inviter resigns', async () => {
        const { inviter, invitee, gameId } = await startGame('HappyInviter1', 'HappyInvitee1');

        const resignPromise = waitForEvent<{ gameId: string }>(invitee, 'resign');
        inviter.emit('resign', { userId: 'HappyInviter1', gameId });

        const payload = await resignPromise;
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('outsider cannot resign on behalf of an active game', async () => {
        const { inviter, invitee, gameId } = await startGame('HappyInviter2', 'HappyInvitee2');
        const outsider = await connectAndLogin('Outsider2');

        const errPromise = waitForEvent<{ event: string; message: string }>(outsider, 'autherror');
        outsider.emit('resign', { userId: 'Outsider2', gameId });

        const err = await errPromise;
        expect(err.event).toBe('resign');
        expect(err.message).toMatch(/not a participant/);

        inviter.disconnect();
        invitee.disconnect();
        outsider.disconnect();
    });

    it('both players receive joingame with the same gameId', async () => {
        const { inviter, invitee, gameId } = await startGame('HappyInviter3', 'HappyInvitee3');
        expect(typeof gameId).toBe('string');
        expect(gameId.length).toBeGreaterThan(0);
        inviter.disconnect();
        invitee.disconnect();
    });
});
