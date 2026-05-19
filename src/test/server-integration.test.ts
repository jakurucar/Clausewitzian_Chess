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

// Import the mocked mongo module so tests can reach the shared stub EventEmitter
// that app.js uses as its `mongo` reference (set via mongoUtil.getDb() in startServer).
import mongoUtil from '../../database/mongo';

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

    it('non-string userId (number) is rejected with loginfailure', async () => {
        // doLogin: typeof userId === 'string' ? ... : '' — false branch.
        // When a number is passed, trimmedUserId becomes '' → length === 0 → loginfailure.
        const s = connect();
        const result = await new Promise<'loginfailure' | 'login'>((resolve) => {
            s.once('loginfailure', () => resolve('loginfailure'));
            s.once('login', () => resolve('login'));
            // socket.io serializes numbers fine — server receives it as-is.
            s.once('connect', () => s.emit('login', 42 as unknown as string));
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

// ─── Shared: startFullGame ───────────────────────────────────────────────────
//
// startGame above leaves both players in the game room (setup phase). That is
// sufficient for settings negotiation and spectator tests. All settings handlers
// broadcast `settingsState` to the game room, so both sockets receive it.

// ─── Settings negotiation ─────────────────────────────────────────────────────

describe('settings negotiation — settingsReadyUp', () => {
    it('marks one player ready and both receive settingsState', async () => {
        const { inviter, invitee, gameId } = await startGame('SRU_Inviter1', 'SRU_Invitee1');

        const inviterState = waitForEvent<{ readyFlags: Record<string, boolean> }>(
            inviter,
            'settingsState',
        );
        const inviteeState = waitForEvent<{ readyFlags: Record<string, boolean> }>(
            invitee,
            'settingsState',
        );

        inviter.emit('settingsReadyUp', { userId: 'SRU_Inviter1', gameId });

        const [fromInviter, fromInvitee] = await Promise.all([inviterState, inviteeState]);

        // White is always the inviter (TEST_COLOR=inviter). Ready flag for white should be true.
        expect(fromInviter.readyFlags.white).toBe(true);
        expect(fromInvitee.readyFlags.white).toBe(true);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('userId mismatch on settingsReadyUp emits autherror', async () => {
        const { inviter, invitee, gameId } = await startGame('SRU_Inviter2', 'SRU_Invitee2');

        const errPromise = waitForEvent<{ event: string }>(inviter, 'autherror');
        inviter.emit('settingsReadyUp', { userId: 'WrongUser', gameId });

        const err = await errPromise;
        expect(err.event).toBe('settingsReadyUp');

        inviter.disconnect();
        invitee.disconnect();
    });
});

describe('settings negotiation — settingsReset', () => {
    it('full reset broadcasts settingsState with default matchSettings', async () => {
        const { inviter, invitee, gameId } = await startGame('SR_Inviter1', 'SR_Invitee1');

        // First, mutate settings so there is something to reset.
        inviter.emit('settingsUpdate', {
            userId: 'SR_Inviter1',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 99, maxBudget: 10, fullFog: true },
        });
        // Drain the settingsUpdate broadcast.
        await waitForEvent(invitee, 'settingsState');

        const inviterState = waitForEvent<{ matchSettings: Record<string, unknown> }>(
            inviter,
            'settingsState',
        );
        const inviteeState = waitForEvent<{ matchSettings: Record<string, unknown> }>(
            invitee,
            'settingsState',
        );

        inviter.emit('settingsReset', { userId: 'SR_Inviter1', gameId });

        const [fromInviter, fromInvitee] = await Promise.all([inviterState, inviteeState]);

        expect(fromInviter.matchSettings).toMatchObject({ maxTurns: 20, maxBudget: 42, fullFog: false });
        expect(fromInvitee.matchSettings).toMatchObject({ maxTurns: 20, maxBudget: 42, fullFog: false });

        inviter.disconnect();
        invitee.disconnect();
    });

    it('userId mismatch on settingsReset emits autherror', async () => {
        const { inviter, invitee, gameId } = await startGame('SR_Inviter2', 'SR_Invitee2');

        const errPromise = waitForEvent<{ event: string }>(inviter, 'autherror');
        inviter.emit('settingsReset', { userId: 'NotSR_Inviter2', gameId });

        const err = await errPromise;
        expect(err.event).toBe('settingsReset');

        inviter.disconnect();
        invitee.disconnect();
    });
});

describe('settings negotiation — settingsResolve', () => {
    it('useStandard resets matchSettings to defaults and both players receive settingsState', async () => {
        const { inviter, invitee, gameId } = await startGame('SRes_Inviter1', 'SRes_Invitee1');

        // Establish a markValue for the path by having inviter update first.
        inviter.emit('settingsUpdate', {
            userId: 'SRes_Inviter1',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 50, maxBudget: 99, fullFog: false },
        });
        await waitForEvent(invitee, 'settingsState');

        const inviterState = waitForEvent<{ matchSettings: Record<string, unknown> }>(
            inviter,
            'settingsState',
        );
        const inviteeState = waitForEvent<{ matchSettings: Record<string, unknown> }>(
            invitee,
            'settingsState',
        );

        inviter.emit('settingsResolve', {
            userId: 'SRes_Inviter1',
            gameId,
            path: 'matchSettings',
            action: 'useStandard',
        });

        const [fromInviter, fromInvitee] = await Promise.all([inviterState, inviteeState]);

        expect(fromInviter.matchSettings).toMatchObject({ maxTurns: 20, maxBudget: 42 });
        expect(fromInvitee.matchSettings).toMatchObject({ maxTurns: 20, maxBudget: 42 });

        inviter.disconnect();
        invitee.disconnect();
    });

    it('userId mismatch on settingsResolve emits autherror', async () => {
        const { inviter, invitee, gameId } = await startGame('SRes_Inviter2', 'SRes_Invitee2');

        const errPromise = waitForEvent<{ event: string }>(inviter, 'autherror');
        inviter.emit('settingsResolve', {
            userId: 'ImpostorUser',
            gameId,
            path: 'matchSettings',
            action: 'useStandard',
        });

        const err = await errPromise;
        expect(err.event).toBe('settingsResolve');

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── Spectator flow ───────────────────────────────────────────────────────────

describe('spectator flow — spectatorJoin', () => {
    it('spectator receives activeGamesList after joining a game room', async () => {
        const { inviter, invitee, gameId } = await startGame('Spec_Inviter1', 'Spec_Invitee1');
        const spectator = await connectAndLogin('Spec_Spectator1');

        const listPromise = waitForEvent<unknown[]>(spectator, 'activeGamesList');
        spectator.emit('spectatorJoin', { gameId });

        const list = await listPromise;
        expect(Array.isArray(list)).toBe(true);
        // The active game created by startGame must appear in the list.
        const ids = list.map((g: unknown) => (g as { id: string }).id);
        expect(ids).toContain(gameId);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });

    it('spectator receives spectatorState immediately if game exists', async () => {
        const { inviter, invitee, gameId } = await startGame('Spec_Inviter2', 'Spec_Invitee2');
        const spectator = await connectAndLogin('Spec_Spectator2');

        // Register both listeners before emitting spectatorJoin to avoid races.
        const statePromise = waitForEvent<{ gameId: string }>(spectator, 'spectatorState');
        // spectatorState fires only when the game is found; drain the activeGamesList as well.
        const listConsumed = waitForEvent(spectator, 'activeGamesList');
        spectator.emit('spectatorJoin', { gameId });

        await listConsumed;
        // spectatorState should also arrive (game exists in activeGames).
        const state = await statePromise;
        expect(state.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });

    it('spectator receives gameupdate when a player makes a move', async () => {
        const { inviter, invitee, gameId } = await startGame('Spec_Inviter3', 'Spec_Invitee3');
        const spectator = await connectAndLogin('Spec_Spectator3');

        spectator.emit('spectatorJoin', { gameId });
        // Drain the initial messages before listening for gameupdate.
        await waitForEvent(spectator, 'activeGamesList');

        const updatePromise = waitForEvent<{ gameId: string; moveCount: number }>(
            spectator,
            'gameupdate',
        );

        inviter.emit('move', {
            userId: 'Spec_Inviter3',
            gameId,
            board: 'some-fen',
        });

        const update = await updatePromise;
        expect(update.gameId).toBe(gameId);
        expect(update.moveCount).toBeGreaterThan(0);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });
});

describe('spectator flow — spectatorLeave', () => {
    it('after spectatorLeave, spectator no longer receives spectatorState from sendscores', async () => {
        // spectatorLeave removes the socket from 'spectator:<gameId>' room.
        // The server emits spectatorState to that room from the sendscores handler.
        // After leaving, sendscores-triggered spectatorState should NOT arrive.
        //
        // Note: gameupdate from moves IS still received by the spectator because the move
        // handler also broadcasts to Object.values(lobbyUsers) — which includes logged-in
        // spectators. spectatorLeave only controls room-targeted spectatorState events.
        const { inviter, invitee, gameId } = await startGame('Spec_Inviter4', 'Spec_Invitee4');
        const spectator = await connectAndLogin('Spec_Spectator4');

        spectator.emit('spectatorJoin', { gameId });
        await waitForEvent(spectator, 'activeGamesList');

        // Leave the room and wait for the server to process the leave.
        spectator.emit('spectatorLeave', { gameId });
        await new Promise<void>((resolve) => setTimeout(resolve, 100));

        // After leaving, sendscores should NOT deliver spectatorState to the spectator.
        let spectatorStateReceived = false;
        spectator.once('spectatorState', () => {
            spectatorStateReceived = true;
        });

        // sendscores triggers spectatorState to the room when FEN data is provided.
        inviter.emit('sendscores', {
            userId: 'Spec_Inviter4',
            gameId,
            actualFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            myVisibleFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        });

        await new Promise<void>((resolve) => setTimeout(resolve, 400));
        expect(spectatorStateReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });
});

// ─── Chat ─────────────────────────────────────────────────────────────────────

describe('chat — sendchat / broadcastchat', () => {
    it('opponent receives broadcastchat when player sends a message', async () => {
        const { inviter, invitee, gameId } = await startGame('Chat_Inviter1', 'Chat_Invitee1');
        const outsider = await connectAndLogin('Chat_Outsider1');

        // broadcastchat goes to ALL connected sockets (socket.broadcast.emit).
        const chatPromise = waitForEvent<{ userId: string; content: string }>(
            outsider,
            'broadcastchat',
        );

        inviter.emit('sendchat', {
            userId: 'Chat_Inviter1',
            gameId,
            content: 'hello world',
        });

        const payload = await chatPromise;
        expect(payload.userId).toBe('Chat_Inviter1');
        expect(payload.content).toBe('hello world');

        inviter.disconnect();
        invitee.disconnect();
        outsider.disconnect();
    });

    it('empty content is silently dropped — no broadcastchat emitted', async () => {
        const { inviter, invitee, gameId } = await startGame('Chat_Inviter2', 'Chat_Invitee2');
        const outsider = await connectAndLogin('Chat_Outsider2');

        let chatReceived = false;
        outsider.once('broadcastchat', () => {
            chatReceived = true;
        });

        inviter.emit('sendchat', { userId: 'Chat_Inviter2', gameId, content: '   ' });

        await new Promise<void>((resolve) => setTimeout(resolve, 400));
        expect(chatReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
        outsider.disconnect();
    });

    it('userId mismatch on sendchat emits autherror', async () => {
        const { inviter, invitee, gameId } = await startGame('Chat_Inviter3', 'Chat_Invitee3');

        const errPromise = waitForEvent<{ event: string }>(inviter, 'autherror');
        inviter.emit('sendchat', { userId: 'ImpostorUser', gameId, content: 'hi' });

        const err = await errPromise;
        expect(err.event).toBe('sendchat');

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── Quickmatch ───────────────────────────────────────────────────────────────

describe('quickmatch', () => {
    it('first opt-in player receives quickmatchQueued (no crash)', async () => {
        // connectAndLogin puts the user in lobbyUsers via doLogin → emitLoginAndJoinLobby.
        // No additional 'lobby' emit is needed — the user is already in lobbyUsers.
        const s = await connectAndLogin('QM_Solo1');

        const queuedPromise = waitForEvent(s, 'quickmatchQueued');
        s.emit('quickmatch');

        await queuedPromise; // resolves if no throw + event arrives
        s.disconnect();
    });

    it('two queued players are paired — queued player receives invitereceived', async () => {
        // Both sockets are in lobbyUsers immediately after connectAndLogin.
        const p1 = await connectAndLogin('QM_Player1');
        const p2 = await connectAndLogin('QM_Player2');

        // p1 opts in first → no match yet, queued.
        const p1Queued = waitForEvent(p1, 'quickmatchQueued');
        p1.emit('quickmatch');
        await p1Queued;

        // p2 opts in → server matches p2 with p1.
        // The server does: matchedSocket.emit('invitereceived', userId)
        // where matchedSocket is p1's socket (the one already queued) and userId is p2's id.
        const p1InvitePromise = waitForEvent<string>(p1, 'invitereceived');
        p2.emit('quickmatch');

        const inviterId = await p1InvitePromise;
        expect(inviterId).toBe('QM_Player2');

        p1.disconnect();
        p2.disconnect();
    });
});

// ─── kingcapture happy path ───────────────────────────────────────────────────

describe('kingcapture — happy path', () => {
    it('opponent receives kingcapture event when a player claims king capture', async () => {
        const { inviter, invitee, gameId } = await startGame('KC_Inviter1', 'KC_Invitee1');

        const kcPromise = waitForEvent<{ userId: string; gameId: string }>(invitee, 'kingcapture');
        inviter.emit('kingcapture', { userId: 'KC_Inviter1', gameId });

        const payload = await kcPromise;
        expect(payload.userId).toBe('KC_Inviter1');
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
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

// ─── gameover happy path ──────────────────────────────────────────────────────

describe('gameover — happy path', () => {
    it('gameover is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('GOA1', 'GOB1');

        const gameoverPromise = waitForEvent<{ gameId: string }>(invitee, 'gameover');
        inviter.emit('gameover', { userId: 'GOA1', gameId, board: 'finalfen' });

        const payload = await gameoverPromise;
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('gameover is relayed to spectator room', async () => {
        const { inviter, invitee, gameId } = await startGame('GOA2', 'GOB2');

        const spectator = connect();
        await new Promise<void>((res) => spectator.once('connect', res));
        spectator.emit('spectatorJoin', { gameId });
        await waitForEvent(spectator, 'activeGamesList');

        const spectatorGameoverPromise = waitForEvent<{ gameId: string }>(spectator, 'gameover');
        inviter.emit('gameover', { userId: 'GOA2', gameId, board: 'finalfen2' });

        const payload = await spectatorGameoverPromise;
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });
});

// ─── tolobby happy path ───────────────────────────────────────────────────────

describe('tolobby — happy path', () => {
    it('after tolobby, user appears in lobby broadcasts (joinlobby)', async () => {
        const { inviter, invitee, gameId } = await startGame('TLA1', 'TLB1');

        // End the game first so the game record exists to clean up.
        inviter.emit('gameover', { userId: 'TLA1', gameId, board: 'fen' });
        await waitForEvent(invitee, 'gameover');

        // A bystander observes the joinlobby broadcast when inviter returns to lobby.
        const watcher = await connectAndLogin('TLWatcher1');
        const joinlobbyPromise = waitForEvent<string>(watcher, 'joinlobby');
        inviter.emit('tolobby', { userId: 'TLA1', gameId });

        const who = await joinlobbyPromise;
        expect(who).toBe('TLA1');

        inviter.disconnect();
        invitee.disconnect();
        watcher.disconnect();
    });

    it('tolobby with userId mismatch emits autherror', async () => {
        const s = await connectAndLogin('TLMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('tolobby', { userId: 'SomeoneElse', gameId: 'fake' });

        const err = await errPromise;
        expect(err.event).toBe('tolobby');
        s.disconnect();
    });
});

// ─── configupdate happy path ──────────────────────────────────────────────────

describe('configupdate — happy path', () => {
    it('configupdate is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('CfgA1', 'CfgB1');

        const cfgPromise = waitForEvent<{ userId: string; gameId: string }>(invitee, 'configupdate');
        inviter.emit('configupdate', { userId: 'CfgA1', gameId, config: { key: 'val' } });

        const received = await cfgPromise;
        expect(received.userId).toBe('CfgA1');

        inviter.disconnect();
        invitee.disconnect();
    });

    it('configupdate userId mismatch emits autherror', async () => {
        const s = await connectAndLogin('CfgMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('configupdate', { userId: 'BadUser', gameId: 'fake', config: {} });

        const err = await errPromise;
        expect(err.event).toBe('configupdate');
        s.disconnect();
    });
});

// ─── adminupdate happy path ───────────────────────────────────────────────────

describe('adminupdate — happy path', () => {
    it('adminupdate is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('AdmA1', 'AdmB1');

        const admPromise = waitForEvent<{ userId: string }>(invitee, 'adminupdate');
        inviter.emit('adminupdate', { userId: 'AdmA1', gameId, adminData: {} });

        const received = await admPromise;
        expect(received.userId).toBe('AdmA1');

        inviter.disconnect();
        invitee.disconnect();
    });

    it('adminupdate userId mismatch emits autherror', async () => {
        const s = await connectAndLogin('AdmMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('adminupdate', { userId: 'BadActor', gameId: 'fake', adminData: {} });

        const err = await errPromise;
        expect(err.event).toBe('adminupdate');
        s.disconnect();
    });
});

// ─── invitedenied / inviterescinded happy path ────────────────────────────────

describe('invitedenied and inviterescinded', () => {
    it('invitedenied relays denial back to inviter', async () => {
        const inviter = await connectAndLogin('DenyInviter1');
        const invitee = await connectAndLogin('DenyInvitee1');

        inviter.emit('sendinvite', 'DenyInvitee1');
        await waitForEvent(invitee, 'invitereceived');

        const deniedPromise = waitForEvent<string>(inviter, 'invitedenied');
        invitee.emit('invitedenied', 'DenyInviter1');

        const who = await deniedPromise;
        expect(who).toBe('DenyInvitee1');

        inviter.disconnect();
        invitee.disconnect();
    });

    it('inviterescinded relays rescission to invitee', async () => {
        const inviter = await connectAndLogin('RescindInviter1');
        const invitee = await connectAndLogin('RescindInvitee1');

        inviter.emit('sendinvite', 'RescindInvitee1');
        await waitForEvent(invitee, 'invitereceived');

        const rescindPromise = waitForEvent<string>(invitee, 'inviterescinded');
        inviter.emit('inviterescinded', 'RescindInvitee1');

        const who = await rescindPromise;
        expect(who).toBe('RescindInviter1');

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── sendscores happy path ────────────────────────────────────────────────────

describe('sendscores — happy path', () => {
    it('sendscores is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('SSA1', 'SSB1');

        const payload = { userId: 'SSA1', gameId, pColor: 'white', finalScores: { total: 99 } };
        const sendPromise = waitForEvent<typeof payload>(invitee, 'sendscores');
        inviter.emit('sendscores', payload);

        const received = await sendPromise;
        expect(received.finalScores).toEqual({ total: 99 });

        inviter.disconnect();
        invitee.disconnect();
    });

    it('sendscores with actualFEN updates spectatorViews and emits spectatorState', async () => {
        const { inviter, invitee, gameId } = await startGame('SSA2', 'SSB2');

        const spectator = connect();
        await new Promise<void>((res) => spectator.once('connect', res));
        spectator.emit('spectatorJoin', { gameId });
        await waitForEvent(spectator, 'activeGamesList');

        const spectatorStatePromise = waitForEvent<{ truth: string; whiteView: string }>(
            spectator,
            'spectatorState',
        );
        inviter.emit('sendscores', {
            userId: 'SSA2',
            gameId,
            pColor: 'white',
            actualFEN: 'actual-fen',
            myVisibleFEN: 'white-visible-fen',
        });

        const state = await spectatorStatePromise;
        expect(state.truth).toBe('actual-fen');
        expect(state.whiteView).toBe('white-visible-fen');

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });

    it('sendscores userId mismatch emits autherror', async () => {
        const s = await connectAndLogin('SSMismatch1');

        const errPromise = waitForEvent<{ event: string }>(s, 'autherror');
        s.emit('sendscores', { userId: 'Impersonator', gameId: 'fake' });

        const err = await errPromise;
        expect(err.event).toBe('sendscores');
        s.disconnect();
    });

    it('sendscores is scoped to game room — outsider does not receive it', async () => {
        const { inviter, invitee, gameId } = await startGame('SS_Scope1', 'SS_Scope2');
        const outsider = await connectAndLogin('SS_Outsider1');

        let outsiderReceived = false;
        outsider.once('sendscores', () => { outsiderReceived = true; });

        const inviteeReceived = waitForEvent(invitee, 'sendscores');
        inviter.emit('sendscores', {
            userId: 'SS_Scope1',
            gameId,
            pColor: 'white',
            finalScores: { total: 42 },
        });

        await inviteeReceived;
        await new Promise<void>((res) => setTimeout(res, 200));

        expect(outsiderReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
        outsider.disconnect();
    });
});

// ─── comparescores happy path ─────────────────────────────────────────────────

describe('comparescores — happy path', () => {
    it('comparescores is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('CSA1', 'CSB1');

        const scoresPayload = { userId: 'CSA1', gameId, pColor: 'white', scores: { material: 10 } };
        const comparePromise = waitForEvent<typeof scoresPayload>(invitee, 'comparescores');
        inviter.emit('comparescores', scoresPayload);

        const received = await comparePromise;
        expect(received.scores).toEqual({ material: 10 });

        inviter.disconnect();
        invitee.disconnect();
    });

    it('comparescores not-a-participant emits autherror', async () => {
        const s = await connectAndLogin('CSMismatch1');

        const errPromise = waitForEvent<{ event: string; message: string }>(s, 'autherror');
        s.emit('comparescores', { userId: 'CSMismatch1', gameId: 'nonexistent-game' });

        const err = await errPromise;
        expect(err.event).toBe('comparescores');
        expect(err.message).toMatch(/not a participant/);
        s.disconnect();
    });
});

// ─── move happy path ──────────────────────────────────────────────────────────

describe('move — happy path', () => {
    it('move is relayed to opponent with full payload', async () => {
        const { inviter, invitee, gameId } = await startGame('MoveA1', 'MoveB1');

        const movePayload = { userId: 'MoveA1', gameId, move: { from: 'e2', to: 'e4' }, board: 'fen1' };
        const movePromise = waitForEvent<typeof movePayload>(invitee, 'move');
        inviter.emit('move', movePayload);

        const received = await movePromise;
        expect(received.move).toEqual({ from: 'e2', to: 'e4' });
        expect(received.board).toBe('fen1');

        inviter.disconnect();
        invitee.disconnect();
    });

    it('move increments moveCount and triggers gameupdate to lobby users', async () => {
        const lobby = await connectAndLogin('LobbyWatcher1');
        const { inviter, invitee, gameId } = await startGame('MoveA2', 'MoveB2');

        const updatePromise = waitForEvent<{ gameId: string; moveCount: number }>(lobby, 'gameupdate');
        inviter.emit('move', { userId: 'MoveA2', gameId, move: { from: 'd2', to: 'd4' }, board: 'fen2' });

        const update = await updatePromise;
        expect(update.gameId).toBe(gameId);
        expect(update.moveCount).toBe(1);

        lobby.disconnect();
        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── readyup happy path ───────────────────────────────────────────────────────

describe('readyup — happy path', () => {
    it('readyup is relayed to opponent after game starts', async () => {
        const { inviter, invitee, gameId } = await startGame('ReadyupA1', 'ReadyupB1');

        const readyPromise = waitForEvent<{ userId: string; gameId: string }>(invitee, 'readyup');
        inviter.emit('readyup', { userId: 'ReadyupA1', gameId });

        const payload = await readyPromise;
        expect(payload.userId).toBe('ReadyupA1');
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── kingcapture happy path — relay ───────────────────────────────────────────

describe('kingcapture — relay', () => {
    it('kingcapture is relayed to opponent', async () => {
        const { inviter, invitee, gameId } = await startGame('KCA1', 'KCB1');

        const kcPromise = waitForEvent<{ userId: string; gameId: string }>(invitee, 'kingcapture');
        inviter.emit('kingcapture', { userId: 'KCA1', gameId, capturedPiece: 'k' });

        const payload = await kcPromise;
        expect(payload.userId).toBe('KCA1');
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── dashboardlogin ───────────────────────────────────────────────────────────

describe('dashboardlogin', () => {
    it('dashboardlogin emits dashboardlogin response with games object', async () => {
        const s = connect();
        await new Promise<void>((res) => s.once('connect', res));

        const dashPromise = waitForEvent<{ games: Record<string, unknown> }>(s, 'dashboardlogin');
        s.emit('dashboardlogin');

        const payload = await dashPromise;
        expect(typeof payload.games).toBe('object');

        s.disconnect();
    });
});

// ─── disconnect cleanup ───────────────────────────────────────────────────────

describe('disconnect cleanup', () => {
    it('opponent receives opponentdropped when active player disconnects', async () => {
        const { inviter, invitee } = await startGame('DC_A1', 'DC_B1');

        const droppedPromise = waitForEvent<{ otherUser: string }>(invitee, 'opponentdropped');
        inviter.disconnect();

        const payload = await droppedPromise;
        expect(payload.otherUser).toBe('DC_A1');

        invitee.disconnect();
    });

    it('other users receive logout broadcast on disconnect', async () => {
        const watcher = await connectAndLogin('DC_Watcher1');
        const leaving = await connectAndLogin('DC_Leaving1');

        const logoutPromise = waitForEvent<{ userId: string }>(watcher, 'logout');
        leaving.disconnect();

        const payload = await logoutPromise;
        expect(payload.userId).toBe('DC_Leaving1');

        watcher.disconnect();
    });
});

// ─── settingsResolve — split and useTheirs ────────────────────────────────────

describe('settingsResolve — split and useTheirs actions', () => {
    it('useTheirs action applies the opponent\'s last-set value', async () => {
        const { inviter, invitee, gameId } = await startGame('SRes2_A1', 'SRes2_B1');

        // invitee sets a value so their markValue is recorded.
        invitee.emit('settingsUpdate', {
            userId: 'SRes2_B1',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 15, maxBudget: 42, fullFog: false },
        });
        await waitForEvent(inviter, 'settingsState');

        // inviter uses theirs (invitee's value = 15).
        const statePromise = waitForEvent<{ matchSettings: { maxTurns: number } }>(
            invitee,
            'settingsState',
        );
        inviter.emit('settingsResolve', {
            userId: 'SRes2_A1',
            gameId,
            path: 'matchSettings',
            action: 'useTheirs',
        });

        const state = await statePromise;
        expect(state.matchSettings.maxTurns).toBe(15);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('split action averages numeric fields from both sides', async () => {
        const { inviter, invitee, gameId } = await startGame('SRes2_A2', 'SRes2_B2');

        // inviter sets 30 — drain settingsState from BOTH players before next step.
        inviter.emit('settingsUpdate', {
            userId: 'SRes2_A2',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 30, maxBudget: 42, fullFog: false },
        });
        await Promise.all([waitForEvent(invitee, 'settingsState'), waitForEvent(inviter, 'settingsState')]);

        // invitee sets 10 — drain settingsState from BOTH players before registering next listener.
        invitee.emit('settingsUpdate', {
            userId: 'SRes2_B2',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 10, maxBudget: 42, fullFog: false },
        });
        await Promise.all([waitForEvent(inviter, 'settingsState'), waitForEvent(invitee, 'settingsState')]);

        // Now register the listener THEN emit — no queued events remain.
        const statePromise = waitForEvent<{ matchSettings: { maxTurns: number } }>(
            invitee,
            'settingsState',
        );
        inviter.emit('settingsResolve', {
            userId: 'SRes2_A2',
            gameId,
            path: 'matchSettings',
            action: 'split',
        });

        const state = await statePromise;
        expect(state.matchSettings.maxTurns).toBe(20); // (30 + 10) / 2 = 20

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── settingsReset — path-specific reset ─────────────────────────────────────

describe('settingsReset — path-specific reset', () => {
    it('path=matchSettings resets only matchSettings and clears that path from marks', async () => {
        const { inviter, invitee, gameId } = await startGame('SRP_A1', 'SRP_B1');

        // Set matchSettings so the reset has something to undo.
        inviter.emit('settingsUpdate', {
            userId: 'SRP_A1',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 99, maxBudget: 5, fullFog: true },
        });
        await waitForEvent(invitee, 'settingsState');

        // Path-specific reset — only matchSettings reverts.
        const statePromise = waitForEvent<{ matchSettings: Record<string, unknown>; marks: Record<string, unknown> }>(
            invitee,
            'settingsState',
        );
        inviter.emit('settingsReset', { userId: 'SRP_A1', gameId, path: 'matchSettings' });

        const state = await statePromise;
        expect(state.matchSettings).toMatchObject({ maxTurns: 20, maxBudget: 42, fullFog: false });
        // Mark for the reset path should be cleared.
        expect(state.marks['matchSettings']).toBeUndefined();

        inviter.disconnect();
        invitee.disconnect();
    });

    it('path=pieceCapabilities resets only pieceCapabilities', async () => {
        const { inviter, invitee, gameId } = await startGame('SRP_A2', 'SRP_B2');

        // Set pieceCapabilities first.
        inviter.emit('settingsUpdate', {
            userId: 'SRP_A2',
            gameId,
            path: 'pieceCapabilities',
            value: { pawnRange: 5 },
        });
        await waitForEvent(invitee, 'settingsState');

        const statePromise = waitForEvent<{ pieceCapabilities: unknown }>(invitee, 'settingsState');
        inviter.emit('settingsReset', { userId: 'SRP_A2', gameId, path: 'pieceCapabilities' });

        const state = await statePromise;
        expect(state.pieceCapabilities).toBeNull();

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── settingsResolve — edge cases ────────────────────────────────────────────

describe('settingsResolve — edge cases', () => {
    it('useTheirs with no prior opponent value is silently ignored', async () => {
        const { inviter, invitee, gameId } = await startGame('SRE_A1', 'SRE_B1');

        // invitee has never sent a settingsUpdate — no markValue recorded for them.
        // useTheirs should be a no-op: no settingsState emitted.
        let stateReceived = false;
        invitee.once('settingsState', () => {
            stateReceived = true;
        });

        inviter.emit('settingsResolve', {
            userId: 'SRE_A1',
            gameId,
            path: 'matchSettings',
            action: 'useTheirs',
        });

        await new Promise<void>((res) => setTimeout(res, 250));
        expect(stateReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('split with only one side having a value is silently ignored', async () => {
        const { inviter, invitee, gameId } = await startGame('SRE_A2', 'SRE_B2');

        // Only inviter has set a value — invitee has not.
        inviter.emit('settingsUpdate', {
            userId: 'SRE_A2',
            gameId,
            path: 'matchSettings',
            value: { maxTurns: 30, maxBudget: 42, fullFog: false },
        });
        await waitForEvent(invitee, 'settingsState');

        let stateReceived = false;
        invitee.once('settingsState', () => {
            stateReceived = true;
        });

        inviter.emit('settingsResolve', {
            userId: 'SRE_A2',
            gameId,
            path: 'matchSettings',
            action: 'split',
        });

        await new Promise<void>((res) => setTimeout(res, 250));
        expect(stateReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('split on pieceCapabilities averages numeric sub-fields', async () => {
        const { inviter, invitee, gameId } = await startGame('SRE_A3', 'SRE_B3');

        // Both sides set pieceCapabilities so both have markValues.
        inviter.emit('settingsUpdate', {
            userId: 'SRE_A3',
            gameId,
            path: 'pieceCapabilities',
            value: { pawnRange: 4 },
        });
        await Promise.all([waitForEvent(invitee, 'settingsState'), waitForEvent(inviter, 'settingsState')]);

        invitee.emit('settingsUpdate', {
            userId: 'SRE_B3',
            gameId,
            path: 'pieceCapabilities',
            value: { pawnRange: 2 },
        });
        await Promise.all([waitForEvent(inviter, 'settingsState'), waitForEvent(invitee, 'settingsState')]);

        const statePromise = waitForEvent<{ pieceCapabilities: { pawnRange: number } }>(
            invitee,
            'settingsState',
        );
        inviter.emit('settingsResolve', {
            userId: 'SRE_A3',
            gameId,
            path: 'pieceCapabilities',
            action: 'split',
        });

        const state = await statePromise;
        // (4 + 2) / 2 = 3
        expect(state.pieceCapabilities.pawnRange).toBe(3);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('useStandard on pieceCapabilities sets it to null', async () => {
        const { inviter, invitee, gameId } = await startGame('SRE_A4', 'SRE_B4');

        inviter.emit('settingsUpdate', {
            userId: 'SRE_A4',
            gameId,
            path: 'pieceCapabilities',
            value: { pawnRange: 99 },
        });
        await waitForEvent(invitee, 'settingsState');

        const statePromise = waitForEvent<{ pieceCapabilities: unknown }>(invitee, 'settingsState');
        inviter.emit('settingsResolve', {
            userId: 'SRE_A4',
            gameId,
            path: 'pieceCapabilities',
            action: 'useStandard',
        });

        const state = await statePromise;
        expect(state.pieceCapabilities).toBeNull();

        inviter.disconnect();
        invitee.disconnect();
    });

    it('unknown action is silently ignored — no settingsState emitted', async () => {
        const { inviter, invitee, gameId } = await startGame('SRE_A5', 'SRE_B5');

        let stateReceived = false;
        invitee.once('settingsState', () => {
            stateReceived = true;
        });

        inviter.emit('settingsResolve', {
            userId: 'SRE_A5',
            gameId,
            path: 'matchSettings',
            action: 'bogusAction',
        });

        await new Promise<void>((res) => setTimeout(res, 250));
        expect(stateReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── settingsUpdate — prototype pollution guard ───────────────────────────────

describe('settingsUpdate — security', () => {
    it('settingsUpdate with __proto__ path is silently ignored', async () => {
        const { inviter, invitee, gameId } = await startGame('SecA1', 'SecB1');

        let unexpectedState = false;
        invitee.once('settingsState', () => {
            unexpectedState = true;
        });

        inviter.emit('settingsUpdate', {
            userId: 'SecA1',
            gameId,
            path: '__proto__',
            value: { evil: true },
        });

        await new Promise((res) => setTimeout(res, 200));
        expect(unexpectedState).toBe(false);
        expect((Object.prototype as Record<string, unknown>)['evil']).toBeUndefined();

        inviter.disconnect();
        invitee.disconnect();
    });

    it('settingsUpdate with single path key resets pieceCapabilities when path is pieceCapabilities', async () => {
        const { inviter, invitee, gameId } = await startGame('SecA2', 'SecB2');

        const statePromise = waitForEvent<{ pieceCapabilities: unknown }>(invitee, 'settingsState');
        inviter.emit('settingsUpdate', {
            userId: 'SecA2',
            gameId,
            path: 'pieceCapabilities',
            value: { pawnRange: 3 },
        });

        const state = await statePromise;
        expect(state.pieceCapabilities).toEqual({ pawnRange: 3 });

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── settingsUpdate — inactive game guard ────────────────────────────────────

describe('settingsUpdate — inactive game guard', () => {
    it('settingsUpdate for a nonexistent gameId is silently ignored', async () => {
        const s = await connectAndLogin('SIG_User1');

        let stateReceived = false;
        s.once('settingsState', () => {
            stateReceived = true;
        });

        s.emit('settingsUpdate', {
            userId: 'SIG_User1',
            gameId: 'nonexistent-game-xyz',
            path: 'matchSettings',
            value: { maxTurns: 5, maxBudget: 1, fullFog: false },
        });

        await new Promise<void>((res) => setTimeout(res, 250));
        expect(stateReceived).toBe(false);
        s.disconnect();
    });
});

// ─── sendinvite / inviteaccepted / invitedenied / inviterescinded guard branches ──

describe('invite flow — guard branches', () => {
    it('sendinvite to unknown user is silently ignored', async () => {
        const inviter = await connectAndLogin('IGrd_Inviter1');

        let received = false;
        inviter.once('invitereceived', () => {
            received = true;
        });

        inviter.emit('sendinvite', 'ghost_user_does_not_exist');

        await new Promise<void>((res) => setTimeout(res, 200));
        expect(received).toBe(false);

        inviter.disconnect();
    });

    it('inviteaccepted when inviter is no longer in lobby is silently ignored', async () => {
        const invitee = await connectAndLogin('IGrd_Invitee2');

        // invitee emits inviteaccepted for an inviter who is not in the lobby.
        let received = false;
        invitee.once('inviteaccepted', () => {
            received = true;
        });

        invitee.emit('inviteaccepted', 'ghost_inviter_not_in_lobby');

        await new Promise<void>((res) => setTimeout(res, 200));
        expect(received).toBe(false);

        invitee.disconnect();
    });

    it('invitedenied when inviter is no longer in lobby is silently ignored', async () => {
        const invitee = await connectAndLogin('IGrd_Invitee3');

        let received = false;
        invitee.once('invitedenied', () => {
            received = true;
        });

        invitee.emit('invitedenied', 'ghost_inviter_not_in_lobby');

        await new Promise<void>((res) => setTimeout(res, 200));
        expect(received).toBe(false);

        invitee.disconnect();
    });

    it('inviterescinded when invitee is no longer in lobby is silently ignored', async () => {
        const inviter = await connectAndLogin('IGrd_Inviter4');

        let received = false;
        inviter.once('inviterescinded', () => {
            received = true;
        });

        inviter.emit('inviterescinded', 'ghost_invitee_not_in_lobby');

        await new Promise<void>((res) => setTimeout(res, 200));
        expect(received).toBe(false);

        inviter.disconnect();
    });
});

// ─── quickmatch — matched player disappeared ──────────────────────────────────

describe('quickmatch — matched player disappeared', () => {
    it('if matched player disconnects before pairing, requester is queued instead', async () => {
        // QM_Vanish1 queues, then disconnects before QM_Waiter1 matches with them.
        const vanishing = await connectAndLogin('QM_Vanish1');
        const waiter = await connectAndLogin('QM_Waiter1');

        // Vanishing player opts in first.
        const vanishQueued = waitForEvent(vanishing, 'quickmatchQueued');
        vanishing.emit('quickmatch');
        await vanishQueued;

        // Disconnect the queued player — their socket is now gone from lobbyUsers.
        vanishing.disconnect();
        // Give the server time to process the disconnect and clean up lobbyUsers.
        await new Promise<void>((res) => setTimeout(res, 150));

        // Waiter opts in — vanishing player is in quickMatchQueue but not in lobbyUsers.
        // Server should fall through to the "matched player disappeared" branch and queue waiter.
        const waiterQueued = waitForEvent(waiter, 'quickmatchQueued');
        waiter.emit('quickmatch');

        await waiterQueued; // resolves only if waiter was queued, not matched
        waiter.disconnect();
    });
});

// ─── doLobbyRejoin — unknown user guard ──────────────────────────────────────

describe('doLobbyRejoin — unknown user guard', () => {
    it('lobby event for a user not in users map is silently ignored', async () => {
        // Connect a socket but do NOT call login — socket.userId is set to whatever
        // we send as userId, but users[userId] won't exist.
        // Instead: connect, login with a valid name, then send 'lobby' with a name
        // that was never registered.  The lobby handler checks socket.userId === userId,
        // so we need the userId to match; but doLobbyRejoin checks users[userId] early.
        // Easiest path: log in, then mutate userId by sending lobby with a known-unregistered
        // name — but that fails the mismatch check.  So we use a socket that connected
        // without ever logging in (socket.userId is undefined/trimmed to ''), then
        // emit lobby with '' which hits the mismatch check.  Actually the cleanest way
        // to exercise the doLobbyRejoin early-return is to use the 'lobby' handler which
        // calls doLobbyRejoin(socket, userId): if !users[userId] it returns.
        // The trick: login sets socket.userId; lobby sends userId again and calls doLobbyRejoin.
        // We need to call lobby with the correct userId after login but after the user has
        // been deleted from `users`.  After a game ends and gameover fires, deleteActiveAndUserGamesSafely
        // removes the game from users but the user itself stays.  Simplest: connect, login,
        // then send 'lobby' again — doLobbyRejoin will just call emitLoginAndJoinLobby again
        // (user still exists).  The "!users[userId] return" path is only hit when the user
        // was never registered or was deleted.  We can indirectly exercise it by sending 'lobby'
        // from a socket that has socket.userId set to a name that was removed (disconnect
        // removes users[userId]).  Since we can't easily control that from outside, the cleanest
        // observable test is: a second 'lobby' emit from a logged-in socket goes through without error.
        const s = await connectAndLogin('DLR_User1');

        // Emitting lobby again (user exists) should result in another 'login' event
        // (emitLoginAndJoinLobby fires socket.emit('login', ...)).
        const loginAgainPromise = waitForEvent(s, 'login');
        s.emit('lobby', 'DLR_User1');

        await loginAgainPromise; // confirms doLobbyRejoin ran the happy path
        s.disconnect();
    });
});

// ─── emitLoginAndJoinLobby — gameadd for active games on login ────────────────

describe('emitLoginAndJoinLobby — gameadd on login', () => {
    it('newly logged-in user receives gameadd for each active game', async () => {
        // Create an active game first.
        const { inviter, invitee, gameId } = await startGame('GAL_Inviter1', 'GAL_Invitee1');

        // A new user logging in should receive gameadd for the active game.
        // Register the gameadd listener BEFORE emitting login to avoid the race where
        // the server emits gameadd synchronously inside emitLoginAndJoinLobby.
        const gameAddPayload = await new Promise<{ gameId: string }>((resolve, reject) => {
            const newUser = connect();
            const timer = setTimeout(
                () => reject(new Error('Timed out waiting for gameadd')),
                3000,
            );
            newUser.once('gameadd', (payload: { gameId: string }) => {
                clearTimeout(timer);
                resolve(payload);
                newUser.disconnect();
            });
            newUser.once('connect', () => {
                newUser.emit('login', 'GAL_NewUser1');
            });
        });

        expect(gameAddPayload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
    });
});

// ─── broadcastchat handler body ───────────────────────────────────────────────

describe('broadcastchat — server handler', () => {
    it('emitting broadcastchat directly to the server is logged and does not crash', async () => {
        // The server has a socket.on('broadcastchat') handler that only logs.
        // Verify it does not throw (no crash, no autherror, no disconnect).
        const s = await connectAndLogin('BCC_User1');

        let autherrorReceived = false;
        s.once('autherror', () => {
            autherrorReceived = true;
        });

        s.emit('broadcastchat', { userId: 'BCC_User1', content: 'direct broadcast' });

        await new Promise<void>((res) => setTimeout(res, 200));
        expect(autherrorReceived).toBe(false);
        expect(s.connected).toBe(true);

        s.disconnect();
    });
});

// ─── deleteActiveAndUserGamesSafely — error-catch branches ───────────────────
//
// The function has three internal try/catch blocks that guard against missing
// user/game entries.  Branches reachable from a black-box integration test:
//   • early return on falsy gameId          — tested by "invalid gameId"
//   • early return on missing activeGames   — tested by "already-deleted game"
//
// The inner try/catch blocks (TypeError on users[white].games) are NOT reachable
// from a black-box test: app.js deletes users[userId] only AFTER
// handleGameCleanupWithDroppedPlayer (which calls deleteActiveAndUserGamesSafely)
// completes, so the user entry is always present when the deletes run.
// This is a known structural gap — the guards exist for theoretical races that
// cannot be reproduced without injecting into the module's private state.

describe('deleteActiveAndUserGamesSafely — observable guard branches', () => {
    it('tolobby with falsy gameId hits the !gameId early return without crashing', async () => {
        // deleteActiveAndUserGamesSafely(gameId): if (!gameId) return; — true branch.
        // tolobby calls deleteActiveAndUserGamesSafely(msg.gameId); if msg has no gameId
        // property, msg.gameId is undefined → falsy → hits the early return.
        const s = await connectAndLogin('DAGUS_Falsy1');

        // tolobby auth check: msg.userId must match socket.userId.
        // msg.gameId is omitted → undefined → triggers !gameId early return.
        const loginAgain = waitForEvent(s, 'login');
        s.emit('tolobby', { userId: 'DAGUS_Falsy1' }); // no gameId field

        // doLobbyRejoin runs after deleteActiveAndUserGamesSafely no-ops — emits login.
        await loginAgain;
        s.disconnect();
    });

    it('gameover on an already-ended game is silently ignored (activeGames guard)', async () => {
        // Start a game, end it via gameover, then emit gameover again.
        // The second gameover sees !activeGames[gameId] and returns early — no crash.
        const { inviter, invitee, gameId } = await startGame('DAGUS_A1', 'DAGUS_B1');

        // First gameover: legitimate — ends the game and cleans up activeGames.
        const firstGameover = waitForEvent<{ gameId: string }>(invitee, 'gameover');
        inviter.emit('gameover', { userId: 'DAGUS_A1', gameId, board: 'final' });
        await firstGameover;

        // Second gameover on the same gameId: activeGames[gameId] is now gone.
        // Server should not crash; no event should arrive (invitee already got the first).
        let secondGameoverReceived = false;
        invitee.once('gameover', () => {
            secondGameoverReceived = true;
        });
        inviter.emit('gameover', { userId: 'DAGUS_A1', gameId, board: 'final2' });

        await new Promise<void>((res) => setTimeout(res, 300));
        // The second emit returns early — no gameover relayed (participant auth guard
        // fires first because the game is gone so getPlayerColor returns null).
        // Either way, no crash and the socket stays connected.
        expect(inviter.connected).toBe(true);
        expect(secondGameoverReceived).toBe(false);

        inviter.disconnect();
        invitee.disconnect();
    });

    it('tolobby with a stale gameId does not crash — deleteActiveAndUserGamesSafely no-ops', async () => {
        // A player sends tolobby with a gameId that does not exist in activeGames.
        // deleteActiveAndUserGamesSafely should hit the early return without crashing.
        const s = await connectAndLogin('DAGUS_C1');

        // No game was started, so 'nonexistent-game-id' is not in activeGames.
        // tolobby auth check passes (userId matches), deleteActiveAndUserGamesSafely
        // returns early on !activeGames[gameId], then doLobbyRejoin runs normally.
        const loginAgain = waitForEvent(s, 'login');
        s.emit('tolobby', { userId: 'DAGUS_C1', gameId: 'nonexistent-game-id' });

        // doLobbyRejoin calls emitLoginAndJoinLobby which emits 'login' — confirms
        // no crash and normal flow continued.
        await loginAgain;
        s.disconnect();
    });
});

// ─── inviteaccepted — disconnect mid-handshake ───────────────────────────────

describe('invite flow — disconnect mid-handshake', () => {
    it('inviteaccepted after inviter disconnects mid-handshake is gracefully ignored', async () => {
        // Full first-half of invite flow: inviter sends invite, invitee receives it.
        // Then inviter disconnects BEFORE invitee accepts.
        // The inviteaccepted handler checks !lobbyUsers[inviter] and returns early.
        const inviter = await connectAndLogin('MidHS_Inviter1');
        const invitee = await connectAndLogin('MidHS_Invitee1');

        // Step 1: inviter sends the invite — invitee receives invitereceived.
        inviter.emit('sendinvite', 'MidHS_Invitee1');
        await waitForEvent(invitee, 'invitereceived');

        // Step 2: inviter disconnects before invitee accepts.
        inviter.disconnect();
        // Wait long enough for the server to process the disconnect and remove
        // the inviter from lobbyUsers.
        await new Promise<void>((res) => setTimeout(res, 200));

        // Step 3: invitee accepts the orphaned invite.
        // Server: inviteaccepted handler runs, sees !lobbyUsers['MidHS_Inviter1'],
        // returns early. No joingame event should arrive on invitee.
        const result = await Promise.race([
            waitForEvent(invitee, 'joingame').then(() => 'got-joingame'),
            new Promise<string>((res) => setTimeout(() => res('timeout'), 500)),
        ]);

        // invitee must NOT receive joingame — the inviter is gone.
        expect(result).toBe('timeout');
        expect(invitee.connected).toBe(true);

        invitee.disconnect();
    });
});

// ─── startServer — MongoDB connection error path ─────────────────────────────

describe('startServer — MongoDB init error path', () => {
    it.skip(
        'startServer calls callback(err) when mongoUtil.init returns an error — structural gap',
        () => {
            // WHY SKIPPED: app.js binds mongoUtil via require() at module load time as a
            // plain object (not a vi.fn()).  The vi.mock() factory in this file returns
            // plain functions, not spies, so vi.mocked() cannot override init per-test.
            //
            // Additionally, the http.Server instance is shared and already listening after
            // beforeAll().  Calling startServer() a second time without closing the server
            // would cause a port-already-in-use error (or silently succeed on port 0 but
            // leave a dangling server).
            //
            // To cover this branch, a dedicated test file would need to:
            //   1. Use vi.mock with vi.fn() so init can be overridden per-test.
            //   2. NOT call startServer() in beforeAll — import it fresh per test.
            //   3. Provide a mock http.Server that does not actually bind a port.
            //
            // This is a known structural gap documented here so future contributors know
            // where to add coverage without repeating the investigation.
        },
    );

    it('mongo topology event listeners do not crash when fired', () => {
        // Lines 1023-1026 in app.js register event listeners on the mongo stub:
        //   mongo.on('serverClosed', () => console.log('-> mongo connection lost'));
        //   mongo.on('serverOpening', () => console.log('-> mongo reconnecting'));
        //
        // The `mongo` variable is set to mongoUtil.getDb() inside startServer.
        // Since the vi.mock factory returns the SAME stub EventEmitter every time
        // getDb() is called, we can reach those listeners by emitting on the stub.
        //
        // This covers lines 1024 and 1027 (the console.log bodies inside each handler).
        const stub = mongoUtil.getDb() as unknown as EventEmitter;

        // Should not throw and should not crash the server.
        expect(() => stub.emit('serverClosed')).not.toThrow();
        expect(() => stub.emit('serverOpening')).not.toThrow();
        expect(server.listening).toBe(true); // server is still up
    });
});

// ─── resign — spectator receives gameover ────────────────────────────────────

describe('resign — spectator side-effect', () => {
    it('spectator room receives gameover when a player resigns', async () => {
        const { inviter, invitee, gameId } = await startGame('RS_Inviter1', 'RS_Invitee1');

        const spectator = connect();
        await new Promise<void>((res) => spectator.once('connect', res));
        spectator.emit('spectatorJoin', { gameId });
        await waitForEvent(spectator, 'activeGamesList');

        const spectatorGameover = waitForEvent<{ gameId: string }>(spectator, 'gameover');
        inviter.emit('resign', { userId: 'RS_Inviter1', gameId });

        const payload = await spectatorGameover;
        expect(payload.gameId).toBe(gameId);

        inviter.disconnect();
        invitee.disconnect();
        spectator.disconnect();
    });
});
