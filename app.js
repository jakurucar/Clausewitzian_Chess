/**
 * Copyright (c) 2019, Massachusetts Institute of Technology (MIT)
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice, this
 * list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 * this list of conditions and the following disclaimer in the documentation
 * and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 * may be used to endorse or promote products derived from this software without
 * specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

/**
 * Main application. Runs the Express web server, sets up the main Socket.io communications, event
 * handling, and connection to Mongo Database
 */
require('dotenv').config();

// Startup env var validation — fail fast with a clear message rather than silent misbehavior.
// Skipped in test environment where minimal config is intentional.
if (process.env.NODE_ENV !== 'test') {
    const envErrors = [];
    const hasMongoDB = process.env.MONGO_URI || (process.env.DB_USER && process.env.DB_PASS);
    if (!hasMongoDB) {
        envErrors.push('DB config missing: set MONGO_URI (Atlas) or both DB_USER and DB_PASS (local)');
    }
    const port = parseInt(process.env.PORT, 10);
    if (process.env.PORT && (isNaN(port) || port < 1 || port > 65535)) {
        envErrors.push(`PORT="${process.env.PORT}" is not a valid port number`);
    }
    if (envErrors.length > 0) {
        console.error('[startup] Cannot start — missing or invalid configuration:');
        envErrors.forEach((e) => console.error('  -', e));
        console.error('  See .env.example for required variables.');
        process.exit(1);
    }
}

// Sentry error monitoring — active only when SENTRY_DSN is set.
// Configure in .env for production; leave unset in development and test.
if (process.env.SENTRY_DSN) {
    const Sentry = require('@sentry/node');
    Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.1 });
}

// Refuse to start in production if any TEST_* security-disabling env vars are set.
// These vars bypass auth, rate limiting, and username validation — safe only in test runs.
if (process.env.NODE_ENV !== 'test') {
    const dangerousVars = ['TEST_TOKEN_DISABLE', 'TEST_USERNAME_DISABLE', 'TEST_RATE_LIMIT_DISABLE', 'TEST_COLOR'];
    const set = dangerousVars.filter((v) => process.env[v] !== undefined);
    if (set.length > 0) {
        console.error(`[SECURITY] Cannot start: TEST_* vars set outside test environment: ${set.join(', ')}`);
        process.exit(1);
    }
}

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Warn at startup if the client bundle is missing — serves nothing otherwise.
if (!fs.existsSync(path.join(__dirname, 'dist', 'index.html'))) {
    console.warn('[startup] WARNING: dist/index.html not found — run "npm run build:client" before starting.');
}

let express = require('express');
const util = require('util');
const { v4: uuidv4 } = require('uuid');
const helmet = require('helmet');
const { isValidUsername } = require('./lib/usernames.js');
const { validateMoveIntegrity } = require('./lib/integrity.js');
const { replayAndValidate, detectMismatches } = require('./lib/scoreReplay.js');
const { matchesAnyPlayerFingerprint } = require('./lib/fingerprint.js');
let _clausewitzianRulesClass = null;
function getClausewitzianRules() {
  if (!_clausewitzianRulesClass) {
    try {
      _clausewitzianRulesClass = require('./dist/lib/clausewitzian-rules').ClausewitzianRules;
    } catch (e) {
      console.warn('[scoreReplay] dist/lib/clausewitzian-rules not available — score validation skipped:', e.message);
    }
  }
  return _clausewitzianRulesClass;
}
let app = express();
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:'],
                connectSrc: ["'self'", 'ws:', 'wss:'],
                fontSrc: ["'self'"],
                frameAncestors: ["'none'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
            },
        },
    })
);
app.use(express.static('dist'));

// Test-only reset endpoint — clears all in-memory server state so E2E runs
// start clean even when attaching to an already-running server.
if (process.env.NODE_ENV === 'test') {
    app.get('/__test/reset', (req, res) => {
        Object.keys(users).forEach((k) => delete users[k]);
        Object.keys(activeGames).forEach((k) => delete activeGames[k]);
        Object.keys(botGames).forEach((k) => delete botGames[k]);
        Object.keys(lobbyUsers).forEach((k) => delete lobbyUsers[k]);
        Object.keys(pendingInvites).forEach((k) => delete pendingInvites[k]);
        Object.keys(playerStatus).forEach((k) => delete playerStatus[k]);
        quickMatchQueue.clear();
        res.json({ ok: true, cleared: true });
    });

    const ALLOWED_TEST_COLLECTIONS = new Set(['games']);
    // Inserts a document directly into a MongoDB collection and returns its _id.
    // Used by integration tests that need real persisted data (e.g. /api/game/:id tests).
    app.post('/__test/insertDoc', express.json(), async (req, res) => {
        const { collection, doc } = req.body;
        if (!collection || !doc) return res.status(400).json({ error: 'collection and doc required' });
        if (!ALLOWED_TEST_COLLECTIONS.has(collection)) return res.status(400).json({ error: 'collection not allowed' });
        try {
            const result = await mongo.db().collection(collection).insertOne(doc);
            res.json({ ok: true, insertedId: result.insertedId });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    // Deletes documents matching a filter from a MongoDB collection.
    // Used by integration tests to clean up after /api/game/:id tests.
    app.post('/__test/deleteDoc', express.json(), async (req, res) => {
        const { collection, filter } = req.body;
        if (!collection || !filter) return res.status(400).json({ error: 'collection and filter required' });
        if (!ALLOWED_TEST_COLLECTIONS.has(collection)) return res.status(400).json({ error: 'collection not allowed' });
        try {
            const result = await mongo.db().collection(collection).deleteMany(filter);
            res.json({ ok: true, deletedCount: result.deletedCount });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    // Seeds stored moves into an active game for score-validation tests.
    app.post('/__test/injectMoves', express.json(), (req, res) => {
        const { gameId, moves } = req.body;
        const game = activeGames[gameId];
        if (!game) return res.json({ ok: false, error: 'no game' });
        game.moves = moves;
        res.json({ ok: true });
    });

    // Expires a player's clock server-side so the next flag claim from that
    // client passes server validation (remaining ≤ 1000ms guard at flag handler).
    // Sets lastMoveAt 2s in the past so server-computed remaining = 0 - 2000 → 0.
    // Emits clockSync so clients' displayClock updates immediately.
    app.post('/__test/clockExpire', express.json(), (req, res) => {
        const { gameId, color } = req.body;
        const game = activeGames[gameId];
        if (!game) return res.json({ ok: false, error: 'no game' });
        // Init clock if the game was started untimed — test only needs it to exist.
        if (!game.clock) {
            game.clock = { white: 0, black: 0, increment: 0, lastMoveAt: Date.now() - 2000 };
        } else {
            game.clock[color] = 0;
            game.clock.lastMoveAt = Date.now() - 2000;
        }
        io.to(gameId).emit('clockSync', { gameId, white: game.clock.white, black: game.clock.black });
        res.json({ ok: true });
    });
}

let http = require('http').Server(app);
const { Server } = require('socket.io');

/**
 * @typedef {import('./src/types/socket-events').ClientToServerEvents} ClientToServerEvents
 * @typedef {import('./src/types/socket-events').ServerToClientEvents} ServerToClientEvents
 */

// CORS_ORIGIN must be set in production (e.g. "https://your-domain.com").
// Unset → '*' so dev/test environments work without config.
/** @type {import('socket.io').Server<ClientToServerEvents, ServerToClientEvents>} */
let io = new Server(http, {
    cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 1e6,
});

if (!process.env.CORS_ORIGIN) {
    if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
        console.warn('[DEV] CORS_ORIGIN not set — allowing all origins. Do not deploy without it.');
    } else {
        throw new Error('[SECURITY] CORS_ORIGIN must be set. Refusing to start. Set NODE_ENV=development to run without it.');
    }
}

const _ipConnectionCounts = new Map();
io.use((socket, next) => {
    if (process.env.TEST_RATE_LIMIT_DISABLE === 'true') return next();
    const ip = getClientIp(socket);
    const count = (_ipConnectionCounts.get(ip) || 0) + 1;
    if (count > 10) {
        return next(new Error('Too many connections from this IP'));
    }
    _ipConnectionCounts.set(ip, count);
    socket.on('disconnect', () => {
        const remaining = (_ipConnectionCounts.get(ip) || 1) - 1;
        if (remaining <= 0) _ipConnectionCounts.delete(ip);
        else _ipConnectionCounts.set(ip, remaining);
    });
    next();
});

// Set port to the port specified by the environment variable, or if not specified, use port 3000
let port = process.env.PORT || 3000;

// Mongo utility that connects to the mongo database
let mongoUtil = require('./database/mongo');

// This will be the reference to the mongo database connection when initialized below
let mongo;

// Strip prototype-polluting keys from incoming socket payloads.
// Full per-handler schema validation is tracked as a future task alongside the app.js → TypeScript migration.
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function sanitize(msg) {
    if (!msg || typeof msg !== 'object') return msg;
    for (const key of Object.keys(msg)) {
        if (PROTO_KEYS.has(key)) delete msg[key];
    }
    return msg;
}

let lobbyUsers = {};
let users = {};
let activeGames = {};
const botGames = {}; // { [gameId]: { color: 'white'|'black', difficulty, rules, botId } }

// Standard preset FEN halves for bot piece placement.
// Hardcoded to avoid ES module import issues (setupUtils is ESM-only).
const BOT_START_FEN_BLACK = 'rnbqkbnr/pppppppp/8/8/8/8/8/8 b - - 0 1'; // black pieces on ranks 7-8
const BOT_START_FEN_WHITE = '8/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1'; // white pieces on ranks 1-2

let pendingInvites = {};   // { [invitee]: string[] } — list of inviters
let quickMatchQueue = new Set(); // userId strings
const playerStatus = {};   // { [userId]: 'available' | 'searching' | 'in-setup' | 'in-game' }

function setPlayerStatus(userId, status) {
    if (!userId) return;
    if (status === null) {
        delete playerStatus[userId];
    } else {
        playerStatus[userId] = status;
    }
    // Broadcast updated map to all lobby sockets
    const statusSnapshot = { ...playerStatus };
    Object.values(lobbyUsers).forEach((s) => s.emit('playerstatus', statusSnapshot));
}

// Default matchSettings shape — single source of truth for resets and useStandard.
// The pure resolution logic lives in src/game/settings-resolve.ts (unit-tested there).
const DEFAULT_MATCH_SETTINGS = { maxTurns: 20, maxBudget: 42, fullFog: false, maxVCs: 1, clockPreset: 'untimed' };

// Numeric fields in matchSettings that support split (midpoint) resolution.
const MATCH_SETTINGS_NUMERIC = new Set(['maxTurns', 'maxBudget', 'maxVCs']);

const VALID_CLOCK_PRESETS = new Set(['untimed', 'bullet', 'blitz', 'rapid', 'classical']);

// Clock preset → { time: ms per player, increment: ms added per move (0 if none) }
const CLOCK_PRESET_MS = {
    bullet:    { time: 3 * 60 * 1000,  increment: 0 },
    blitz:     { time: 5 * 60 * 1000,  increment: 0 },
    rapid:     { time: 10 * 60 * 1000, increment: 0 },
    classical: { time: 15 * 60 * 1000, increment: 10 * 1000 },
};

const _ipRateLimits = new Map();

function getClientIp(socket) {
    if (process.env.TRUST_PROXY === 'true') {
        const xff = socket.handshake.headers['x-forwarded-for'];
        // Leftmost entry is the original client IP — rightmost entries are added by
        // intermediate proxies and can be spoofed by the client in multi-hop setups.
        if (xff) return xff.split(',')[0].trim();
    }
    return socket.handshake.address;
}

// Returns the IP used to identify a player's connection for the spectator self-join guard.
// Only used when SPECTATOR_FINGERPRINT_CHECK is not set to 'false'.
function buildPlayerFingerprint(socket) {
    return getClientIp(socket);
}

function isRateLimited(socket, key, maxCalls, windowMs) {
    if (process.env.TEST_RATE_LIMIT_DISABLE === 'true') return false;
    const now = Date.now();
    const mapKey = `${getClientIp(socket)}:${key}`;
    const history = (_ipRateLimits.get(mapKey) || []).filter((t) => now - t < windowMs);
    history.push(now);
    _ipRateLimits.set(mapKey, history);
    return history.length > maxCalls;
}

setInterval(() => {
    const now = Date.now();
    const LONGEST_WINDOW = 3600000;
    for (const [k, timestamps] of _ipRateLimits) {
        if (timestamps.every((t) => now - t >= LONGEST_WINDOW)) {
            _ipRateLimits.delete(k);
        }
    }
}, 5 * 60 * 1000).unref();

function isValidFenString(value) {
    if (typeof value !== 'string') return false;
    if (value.length === 0 || value.length > 100) return false;
    const parts = value.split(' ');
    if (parts.length < 2) return false;
    const ranks = parts[0].split('/');
    if (ranks.length !== 8) return false;
    for (const rank of ranks) {
        if (!/^[1-8pPnNbBrRqQkK]+$/.test(rank)) return false;
        const squares = rank.split('').reduce((sum, c) => sum + (/[1-8]/.test(c) ? parseInt(c, 10) : 1), 0);
        if (squares !== 8) return false;
    }
    if (!/^[wb]$/.test(parts[1])) return false;
    // King presence is NOT required — king capture is a valid Clausewitzian end state.
    // The server never feeds these FENs to chess.js so there's no throw risk here.
    return true;
}

// Returns the piece character at a square (e.g. 'P', 'k') from a FEN board string,
// or null if the square is empty or the FEN/square is malformed.
function pieceAtSquare(fen, square) {
    if (!fen || !square) return null;
    const file = square.charCodeAt(0) - 97; // 'a'=0 … 'h'=7
    const rank = 8 - parseInt(square[1], 10); // '1'=7 … '8'=0
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    const ranks = fen.split(' ')[0].split('/');
    if (ranks.length !== 8) return null;
    let col = 0;
    for (const ch of ranks[rank]) {
        if (/[1-8]/.test(ch)) {
            col += parseInt(ch, 10);
        } else {
            if (col === file) return ch;
            col++;
        }
    }
    return null;
}

function buildPGN({ players, vcMetrics, gameEndReason, startedAt, moves }) {
    const whiteWon = vcMetrics && vcMetrics.white && vcMetrics.white.won ? '1' : '0';
    const blackWon = vcMetrics && vcMetrics.black && vcMetrics.black.won ? '1' : '0';
    const date = new Date(startedAt || Date.now()).toISOString().split('T')[0];
    const vc = (vcMetrics && vcMetrics.white && vcMetrics.white.victoryCondition) || 'unknown';
    const header = [
        `[White "${(players && players.white) || 'unknown'}"]`,
        `[Black "${(players && players.black) || 'unknown'}"]`,
        `[Date "${date}"]`,
        `[Result "*"]`,
        `[SetUp "1"]`,
        `[VictoryCondition "${vc}"]`,
        `[WhiteWon "${whiteWon}"]`,
        `[BlackWon "${blackWon}"]`,
        `[GameEndReason "${gameEndReason || 'unknown'}"]`,
    ].join('\n');

    let moveText = '';
    let moveNum = 1;
    (moves || []).forEach((m, i) => {
        const san = typeof m === 'string' ? m : (m.san || `${m.from}${m.to}`);
        if (i % 2 === 0) moveText += `${moveNum}. `;
        moveText += `${san} `;
        if (i % 2 === 1) moveNum++;
    });

    return `${header}\n\n${moveText.trim()}`;
}

// Returns 'white' or 'black' for userId in the given game, or null if not found.
function getPlayerColor(gameId, userId) {
    const game = activeGames[gameId];
    if (!game) return null;
    if (game.users.white === userId) return 'white';
    if (game.users.black === userId) return 'black';
    return null;
}

// Builds and returns the settingsState broadcast payload for a game.
function buildSettingsState(gameId) {
    const s = activeGames[gameId].settings;
    if (!s.markValues) s.markValues = {};
    if (!s.proposed) s.proposed = { matchSettings: null, pieceCapabilities: null };
    if (!s.lastProposedBy) s.lastProposedBy = {};
    const { matchSettings, pieceCapabilities, marks, markValues, proposed, readyFlags } = s;
    return {
        matchSettings,
        pieceCapabilities,
        proposed,
        marks,
        markValues,
        readyFlags,
        contested: {},
    };
}

/**
 * Deletes both the activeGames and user games entry for the specified gameId, while
 * guarding against the game or users not existing.
 *
 * @param {string} gameId - the UUID of the game entries to delete
 */
function deleteActiveAndUserGamesSafely(gameId) {
    if (!gameId) {
        return;
    }

    if (!activeGames[gameId]) {
        return;
    }

    try {
        delete users[activeGames[gameId].users.white].games[gameId];
    } catch (e) {
        console.warn('Game/user no longer exists to delete');
    }

    try {
        delete users[activeGames[gameId].users.black].games[gameId];
    } catch (e) {
        console.warn('Game/user no longer exists to delete');
    }

    try {
        if (activeGames[gameId]) activeGames[gameId].rules = null;
        delete activeGames[gameId];
    } catch (e) {
        console.warn('Game/user no longer exists to delete');
    }
}

/**
 * Generates a version 4 UUID for game IDs
 *
 * @returns a uuid
 */
function generateGameId() {
    return uuidv4();
}

// Bot name pool — shared between playvsbot and runBotVsBotGame.
const BOT_NAMES = ['Archimedes', 'Bismarck', 'Clausewitz', 'Descartes', 'Euclid',
                   'Fibonacci', 'Gauss', 'Hobbes', 'Ike', 'Jomini'];
function randomBotName() {
    return BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
}

/**
 * Utility function for persisting json into the specified collection
 *
 * @param {string} col - the named collection to persist data to
 * @param {Object} msg - the data to persist
 */
async function persistToMongoDB(col, msg) {
    try {
        await mongo.db().collection(col).insertOne(msg);
    } catch (err) {
        console.error(util.format('Error inserting into %s', col), err);
    }
}

/**
 * Utility function for emitting login and join lobby events
 *
 * @param socket - the user's new socket connection
 * @param userId - the username of the user
 *
 */
function emitLoginAndJoinLobby(socket, userId) {
    socket.emit('login', {
        users: Object.keys(lobbyUsers),
        games: Object.keys(users[userId].games),
    });
    lobbyUsers[userId] = socket;

    // Send already-running games so the lobby sidebar is populated immediately.
    // Only send the lobby summary — never the full game object (contains truth FEN, moves, etc.).
    Object.values(activeGames).forEach((g) => {
        socket.emit('gameadd', { gameId: g.id, gameState: {
            id: g.id,
            users: g.users,
            moveCount: g.moveCount,
            startedAt: g.startedAt,
            maxTurns: g.settings?.matchSettings?.maxTurns ?? 20,
        } });
    });

    socket.broadcast.emit('joinlobby', socket.userId);
    // Send current player status snapshot so new lobby member sees existing statuses immediately
    socket.emit('playerstatus', { ...playerStatus });
}

/**
 * Performs login actions for the socket and userId
 * - username validation
 *  - can't be in use,
 *  - can't be empty
 * - Adds user to users collection
 * - calls emitLoginAndJoinLobby function to emit events
 *
 * @param socket - the user's socket connection
 * @param userId - the username the user signed in with
 */
function doLogin(socket, userId, token) {
    // KNOWN ARCHITECTURAL LIMITATION (A07): username-as-identity, no persistent credential.
    // Session token validates the login originated from this socket connection.
    if (process.env.TEST_TOKEN_DISABLE !== 'true') {
        if (!token || token !== socket.sessionToken) {
            socket.emit('loginfailure', { reason: 'Invalid session token.' });
            return;
        }
    }

    const trimmedUserId = typeof userId === 'string' ? userId.trim() : '';
    // In test mode, allow arbitrary usernames for test readability.
    // In production, only vocabulary names are accepted.
    const usernameOk = process.env.TEST_USERNAME_DISABLE === 'true'
        ? /^[a-zA-Z0-9_-]{1,30}$/.test(trimmedUserId)
        : isValidUsername(trimmedUserId);
    if (!usernameOk) {
        socket.emit('loginfailure', { reason: 'Invalid username. Please use the assigned name.' });
        return;
    }
    if (users[trimmedUserId]) {
        socket.emit('loginfailure', { reason: 'Username already taken.' });
        return;
    }
    socket.userId = trimmedUserId;
    users[trimmedUserId] = { userId: trimmedUserId, games: {} };
    setPlayerStatus(trimmedUserId, 'available');
    emitLoginAndJoinLobby(socket, trimmedUserId);
}

function doLobbyRejoin(socket, userId) {
    if (socket.userId !== userId) return;
    // Callers are responsible for verifying userId === socket.userId before calling.
    // This re-assignment is defensive re-binding (e.g. after a transport reconnect),
    // not re-authentication — the auth contract lives in the caller.
    socket.userId = userId;

    if (!users[userId]) {
        return;
    }

    emitLoginAndJoinLobby(socket, userId);
}

/**
 * Handle cleaning up a game that ended prematurely, due to a disconnect or
 * other issue
 *
 * @param {number} gameId - ID of the game to clear
 * @param {string} userId - ID of the user who dropped
 * @param {string} otherUser - the other user that was in the game
 *
 */
function handleGameCleanupWithDroppedPlayer(gameId, userId, otherUser) {
    console.log('Cleaning up game for dropped player, GameID: ' + gameId);
    // Do NOT emit 'resign' here — the disconnect handler already emitted 'opponentdropped',
    // which sets gameEndReason='opponent_dropped' on the remaining player's client.
    // A secondary 'resign' emit would overwrite that with 'resign', breaking the
    // "Opponent disconnected." label in GameOverModal.

    // Interrupted games are not persisted — in-memory state loss on disconnect is an accepted limitation.
    deleteActiveAndUserGamesSafely(gameId);

    try {
        if (users[otherUser]) {
            if (lobbyUsers[otherUser]) {
                lobbyUsers[otherUser].emit('updategames', { userId: otherUser, games: Object.keys(users[otherUser].games) });
            }
        }
    } catch (e) {
        console.error('Error after game cleanup: ' + e.message, e);
    }
}

// GET /health — liveness + DB readiness check for PaaS platforms
app.get('/health', async (req, res) => {
    try {
        await mongo.db().command({ ping: 1 });
        res.json({ status: 'ok', db: 'connected' });
    } catch {
        res.status(503).json({ status: 'error', db: 'disconnected' });
    }
});

// GET /api/game/:id — look up a completed game by its ID
app.get('/api/game/:id', async (req, res) => {
    const { id } = req.params;
    // Alphanumeric + hyphens only, max 64 chars — prevents NoSQL injection
    if (!/^[a-zA-Z0-9-]{1,64}$/.test(id)) {
        return res.status(400).json({ error: 'Invalid game ID' });
    }
    try {
        const doc = await mongo.db().collection('games').findOne({ gameId: id });
        if (!doc) return res.status(404).json({ error: 'Game not found' });
        const { gameId, players, moves, initialFEN, finalFEN, pgn, settings, gameEndReason, startedAt, endedAt } = doc;
        res.json({ gameId, players, moves, initialFEN, finalFEN, pgn, settings, gameEndReason, startedAt, endedAt });
    } catch (err) {
        console.error('[api/game] query error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/leaderboard — aggregated stats across all completed games
app.get('/api/leaderboard', async (req, res) => {
    // ?gameId=xxx — single game lookup, same shape as /api/game/:id
    if (req.query.gameId) {
        const id = req.query.gameId;
        if (!/^[a-zA-Z0-9-]{1,64}$/.test(id)) {
            return res.status(400).json({ error: 'Invalid game ID' });
        }
        try {
            const doc = await mongo.db().collection('games').findOne({ gameId: id });
            if (!doc) return res.status(404).json({ error: 'Game not found' });
            const { gameId, players, moves, initialFEN, finalFEN, pgn, settings, gameEndReason, startedAt, endedAt } = doc;
            return res.json({ gameId, players, moves, initialFEN, finalFEN, pgn, settings, gameEndReason, startedAt, endedAt });
        } catch (err) {
            console.error('[api/leaderboard] single-game query error:', err.message);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }

    try {
        const gamesCol = mongo.db().collection('games');

        // --- topPlayers: aggregate per-side then merge in Node ---
        const [whiteStats, blackStats] = await Promise.all([
            gamesCol.aggregate([
                { $match: { 'players.white': { $ne: null } } },
                { $group: {
                    _id: '$players.white',
                    wins:   { $sum: { $cond: [{ $eq: ['$vcMetrics.white.won', true] }, 1, 0] } },
                    losses: { $sum: { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 1, 0] } },
                    draws:  { $sum: { $cond: [{ $and: [{ $ne: ['$vcMetrics.white.won', true] }, { $ne: ['$vcMetrics.black.won', true] }] }, 1, 0] } },
                    total:  { $sum: 1 },
                } },
            ]).toArray(),
            gamesCol.aggregate([
                { $match: { 'players.black': { $ne: null } } },
                { $group: {
                    _id: '$players.black',
                    wins:   { $sum: { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 1, 0] } },
                    losses: { $sum: { $cond: [{ $eq: ['$vcMetrics.white.won', true] }, 1, 0] } },
                    draws:  { $sum: { $cond: [{ $and: [{ $ne: ['$vcMetrics.white.won', true] }, { $ne: ['$vcMetrics.black.won', true] }] }, 1, 0] } },
                    total:  { $sum: 1 },
                } },
            ]).toArray(),
        ]);
        const playerMap = {};
        for (const d of [...whiteStats, ...blackStats]) {
            if (!d._id) continue;
            if (!playerMap[d._id]) playerMap[d._id] = { player: d._id, wins: 0, losses: 0, draws: 0, total: 0 };
            playerMap[d._id].wins += d.wins;
            playerMap[d._id].losses += d.losses;
            playerMap[d._id].draws += d.draws;
            playerMap[d._id].total += d.total;
        }
        const topPlayers = Object.values(playerMap)
            .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
            .slice(0, 10);

        // --- vcDistribution ---
        const vcDistribution = await gamesCol.aggregate([
            { $addFields: { _winnerVC: { $cond: [
                { $eq: ['$vcMetrics.white.won', true] },
                '$vcMetrics.white.victoryCondition',
                { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, '$vcMetrics.black.victoryCondition', null] },
            ] } } },
            { $match: { _winnerVC: { $ne: null } } },
            { $group: { _id: '$_winnerVC', count: { $sum: 1 } } },
            { $project: { condition: '$_id', count: 1, _id: 0 } },
            { $sort: { count: -1 } },
            { $limit: 20 },
        ]).toArray();

        // --- humanVsAi ---
        const hvaRaw = await gamesCol.aggregate([
            { $match: { $or: [
                { 'players.white': { $regex: /^bot-/ } },
                { 'players.black': { $regex: /^bot-/ } },
            ] } },
            { $addFields: {
                _whiteIsBot: { $regexMatch: { input: { $ifNull: ['$players.white', ''] }, regex: /^bot-/ } },
                _blackIsBot: { $regexMatch: { input: { $ifNull: ['$players.black', ''] }, regex: /^bot-/ } },
            } },
            { $group: {
                _id: null,
                total:     { $sum: 1 },
                aiWins:    { $sum: { $cond: [{ $or: [
                    { $and: ['$_whiteIsBot', { $eq: ['$vcMetrics.white.won', true] }] },
                    { $and: ['$_blackIsBot', { $eq: ['$vcMetrics.black.won', true] }] },
                ] }, 1, 0] } },
                humanWins: { $sum: { $cond: [{ $or: [
                    { $and: [{ $not: ['$_whiteIsBot'] }, { $eq: ['$vcMetrics.white.won', true] }] },
                    { $and: [{ $not: ['$_blackIsBot'] }, { $eq: ['$vcMetrics.black.won', true] }] },
                ] }, 1, 0] } },
                draws:     { $sum: { $cond: [
                    { $and: [{ $ne: ['$vcMetrics.white.won', true] }, { $ne: ['$vcMetrics.black.won', true] }] },
                    1, 0,
                ] } },
            } },
            { $project: { _id: 0, humanWins: 1, aiWins: 1, draws: 1, total: 1 } },
        ]).toArray();
        const humanVsAi = hvaRaw[0] || { humanWins: 0, aiWins: 0, draws: 0, total: 0 };

        // --- fastestWins ---
        const fastestWins = await gamesCol.aggregate([
            { $match: { duration: { $exists: true }, $or: [
                { 'vcMetrics.white.won': true },
                { 'vcMetrics.black.won': true },
            ] } },
            { $sort: { duration: 1 } },
            { $limit: 5 },
            { $addFields: { _winner: { $cond: [{ $eq: ['$vcMetrics.white.won', true] }, '$players.white', '$players.black'] } } },
            { $project: { gameId: 1, winner: '$_winner', duration: 1, _id: 0 } },
        ]).toArray();

        // --- recentGames ---
        const recentGames = await gamesCol.aggregate([
            { $sort: { endedAt: -1 } },
            { $limit: 10 },
            { $project: {
                gameId: 1,
                white: '$players.white',
                black: '$players.black',
                winner: { $cond: [
                    { $eq: ['$vcMetrics.white.won', true] }, 'white',
                    { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 'black', 'draw'] },
                ] },
                winnerName: { $cond: [
                    { $eq: ['$vcMetrics.white.won', true] }, '$players.white',
                    { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, '$players.black', null] },
                ] },
                duration: { $ifNull: ['$duration', null] },
                endedAt: { $ifNull: ['$endedAt', null] },
                _id: 0,
            } },
        ]).toArray();

        // --- botLeaderboard: ELO + win/loss/draw counts from tournament history ---
        // ELO is computed by replaying all tournament results in chronological order.
        // Initial rating: 1000 for all bots. K-factor: 32.
        // This gives transitivity — a new bot can be compared to others it hasn't
        // directly played via shared opponents (important for custom bot submissions).
        const tournaments = await mongo.db().collection('tournaments')
            .find({})
            .sort({ startedAt: 1 })
            .toArray();

        const ELO_K = 32;
        const ELO_INITIAL = 1000;
        const botRatings = {};
        const botRecords = {};

        const getElo = (id) => botRatings[id] ?? ELO_INITIAL;
        const getRecord = (id) => {
            if (!botRecords[id]) botRecords[id] = { wins: 0, losses: 0, draws: 0, total: 0 };
            return botRecords[id];
        };

        for (const t of tournaments) {
            for (const r of (t.results || [])) {
                if (!r.white || !r.black || r.winner === null) continue;
                const wElo = getElo(r.white);
                const bElo = getElo(r.black);
                const expectedW = 1 / (1 + Math.pow(10, (bElo - wElo) / 400));
                const expectedB = 1 - expectedW;
                let scoreW, scoreB;
                if (r.winner === 'white') {
                    scoreW = 1; scoreB = 0;
                    getRecord(r.white).wins++;
                    getRecord(r.black).losses++;
                } else if (r.winner === 'black') {
                    scoreW = 0; scoreB = 1;
                    getRecord(r.black).wins++;
                    getRecord(r.white).losses++;
                } else {
                    scoreW = 0.5; scoreB = 0.5;
                    getRecord(r.white).draws++;
                    getRecord(r.black).draws++;
                }
                getRecord(r.white).total++;
                getRecord(r.black).total++;
                botRatings[r.white] = Math.round(wElo + ELO_K * (scoreW - expectedW));
                botRatings[r.black] = Math.round(bElo + ELO_K * (scoreB - expectedB));
            }
        }

        const botLeaderboard = Object.keys({ ...botRatings, ...botRecords })
            .map((id) => {
                const rec = getRecord(id);
                const winRate = rec.total > 0 ? Math.round((rec.wins / rec.total) * 1000) / 10 : null;
                return { botId: id, elo: getElo(id), winRate, ...rec };
            })
            .sort((a, b) => b.elo - a.elo);

        res.json({ topPlayers, vcDistribution, humanVsAi, fastestWins, recentGames, botLeaderboard });
    } catch (err) {
        console.error('[api/leaderboard] query error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /admin/tournament/start — run a round-robin bot tournament synchronously
const VALID_DIFFICULTIES = new Set(['random', 'minimax', 'stockfish']);

app.post('/admin/tournament/start', express.json(), async (req, res) => {
    if (!process.env.TOURNAMENT_SECRET) {
        return res.status(400).json({ error: 'Tournament secret not configured' });
    }
    const sig = req.headers['x-tournament-sig'];
    const ts = req.headers['x-tournament-ts'];
    if (!sig || !ts) {
        return res.status(403).json({ error: 'Missing X-Tournament-Sig or X-Tournament-Ts header' });
    }
    const tsNum = parseInt(ts, 10);
    if (isNaN(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 60) {
        return res.status(403).json({ error: 'Timestamp expired or invalid (60s window)' });
    }
    const body = JSON.stringify(req.body);
    const expected = crypto.createHmac('sha256', process.env.TOURNAMENT_SECRET)
        .update(`${ts}:${body}`)
        .digest('hex');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expected);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const { bots, gamesPerMatchup = 1, settings = {} } = req.body;

    // Validate bots
    if (!Array.isArray(bots) || bots.length < 2 || bots.length > 4) {
        return res.status(400).json({ error: 'bots must be an array of 2–4 entries' });
    }
    for (const bot of bots) {
        if (!bot || !VALID_DIFFICULTIES.has(bot.difficulty)) {
            return res.status(400).json({ error: `Invalid difficulty: ${bot && bot.difficulty}. Must be one of: random, minimax, stockfish` });
        }
    }
    if (!Number.isInteger(gamesPerMatchup) || gamesPerMatchup < 1 || gamesPerMatchup > 10) {
        return res.status(400).json({ error: 'gamesPerMatchup must be an integer 1–10' });
    }

    const tournamentId = uuidv4();
    const startedAt = Date.now();
    const results = [];

    // Generate all ordered pairs (each bot plays white and black against every other)
    const matchups = [];
    for (let i = 0; i < bots.length; i++) {
        for (let j = 0; j < bots.length; j++) {
            if (i !== j) matchups.push([bots[i].difficulty, bots[j].difficulty]);
        }
    }

    for (const [whiteDiff, blackDiff] of matchups) {
        for (let g = 0; g < gamesPerMatchup; g++) {
            const gameId = uuidv4();
            try {
                const result = await runBotVsBotGame(gameId, whiteDiff, blackDiff, { matchSettings: { ...DEFAULT_MATCH_SETTINGS }, ...settings });
                results.push({
                    gameId: result.gameId,
                    white: whiteDiff,
                    black: blackDiff,
                    winner: result.winner,
                    endReason: result.endReason,
                    duration: result.duration,
                });
            } catch (err) {
                console.error(`[tournament] runBotVsBotGame failed (${whiteDiff} vs ${blackDiff} game ${g + 1}):`, err.message);
                results.push({
                    gameId,
                    white: whiteDiff,
                    black: blackDiff,
                    winner: null,
                    endReason: 'error',
                    duration: 0,
                });
            }
        }
    }

    // Compute standings across all difficulties that participated
    const standings = {};
    for (const bot of bots) {
        if (!standings[bot.difficulty]) {
            standings[bot.difficulty] = { wins: 0, losses: 0, draws: 0 };
        }
    }
    for (const r of results) {
        if (r.winner === null) continue; // error game — skip
        if (r.winner === 'draw') {
            standings[r.white].draws++;
            standings[r.black].draws++;
        } else if (r.winner === 'white') {
            standings[r.white].wins++;
            standings[r.black].losses++;
        } else if (r.winner === 'black') {
            standings[r.black].wins++;
            standings[r.white].losses++;
        }
    }

    const completedAt = Date.now();
    const tournamentDoc = {
        tournamentId,
        startedAt,
        completedAt,
        config: { bots, gamesPerMatchup },
        results,
        standings,
    };

    try {
        await persistToMongoDB('tournaments', tournamentDoc);
    } catch (err) {
        console.error('[tournament] failed to persist tournament doc:', err.message);
    }

    res.json({ tournamentId, standings, gameCount: results.length });
});

// GET /api/tournament — list up to 10 most recent tournaments (summary only)
app.get('/api/tournament', async (req, res) => {
    try {
        const docs = await mongo.db().collection('tournaments')
            .find({}, { projection: { results: 0 } })
            .sort({ completedAt: -1 })
            .limit(10)
            .toArray();
        // gameCount is not stored as a top-level field — re-derive from config
        const out = docs.map(doc => ({
            tournamentId: doc.tournamentId,
            startedAt: doc.startedAt,
            completedAt: doc.completedAt,
            standings: doc.standings,
            gameCount: doc.config
                ? (doc.config.bots ? doc.config.bots.length * (doc.config.bots.length - 1) * doc.config.gamesPerMatchup : 0)
                : 0,
        }));
        res.json(out);
    } catch (err) {
        console.error('[api/tournament] list error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/tournament/:id — full tournament document including results array
app.get('/api/tournament/:id', async (req, res) => {
    const { id } = req.params;
    if (!/^[a-zA-Z0-9-]{1,64}$/.test(id)) {
        return res.status(400).json({ error: 'Invalid tournament ID' });
    }
    try {
        const doc = await mongo.db().collection('tournaments').findOne({ tournamentId: id });
        if (!doc) return res.status(404).json({ error: 'Tournament not found' });
        res.json(doc);
    } catch (err) {
        console.error('[api/tournament/:id] query error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// SPA fallback — let React Router handle all non-asset routes
app.use(function (req, res) {
    res.sendFile(__dirname + '/dist/index.html');
});

/**
 * Run a fully autonomous bot-vs-bot game. Both sides are synthetic users; no
 * socket client is involved. Resolves with a result summary when the game ends.
 *
 * @param {string} gameId
 * @param {'random'|'minimax'|'stockfish'|'impcatcher'} whiteDifficulty
 * @param {'random'|'minimax'|'stockfish'|'impcatcher'} blackDifficulty
 * @param {object} [settings]
 * @returns {Promise<{gameId, winner, endReason, halfMoves, duration}>}
 */
async function runBotVsBotGame(gameId, whiteDifficulty, blackDifficulty, settings) {
    const CR = getClausewitzianRules();
    if (!CR) throw new Error('[runBotVsBotGame] ClausewitzianRules not available — build dist/ first');

    const { getBotMove } = require('./dist/ai/index');

    // Fix 5: null-guard settings before use
    const resolvedSettings = settings && settings.matchSettings ? settings : { matchSettings: { ...DEFAULT_MATCH_SETTINGS } };

    // 1. Synthetic bot users
    const whiteBot = 'bot-' + randomBotName() + '-' + uuidv4().slice(0, 6);
    const blackBot = 'bot-' + randomBotName() + '-' + uuidv4().slice(0, 6);
    users[whiteBot] = { userId: whiteBot, games: {} };
    users[blackBot] = { userId: blackBot, games: {} };

    // 2. Build initial FEN — standard starting position
    const truthRules = new CR();
    const initialFEN = truthRules.fen();

    const game = {
        id: gameId,
        board: initialFEN,
        currentTurn: 'white',
        users: { white: whiteBot, black: blackBot },
        startedAt: Date.now(),
        moveCount: 0,
        moves: [],
        initialFEN,
        isBotGame: true,
        isBotVsBot: true,
        settings: resolvedSettings,
    };

    activeGames[gameId] = game;
    users[whiteBot].games[gameId] = gameId;
    users[blackBot].games[gameId] = gameId;

    // 3. Move loop
    const MAX_HALF_MOVES = 500;
    let halfMoves = 0;
    let winner = 'draw';
    let endReason = 'safety_cap';
    let endedAt = Date.now();

    // truthRules is already seeded from initialFEN above.
    const maxTurns = resolvedSettings.matchSettings && resolvedSettings.matchSettings.maxTurns
        ? resolvedSettings.matchSettings.maxTurns
        : DEFAULT_MATCH_SETTINGS.maxTurns;
    truthRules.set_max_move_number(maxTurns);

    const pieceCapabilities = resolvedSettings.pieceCapabilities || null;

    try {
        while (halfMoves < MAX_HALF_MOVES) {
            // Yield to the event loop so other socket events (from human games,
            // disconnects, chat) can be processed between bot moves.
            await new Promise((resolve) => setImmediate(resolve));

            const color = game.currentTurn; // 'white' | 'black'

            // Fog-blind evaluation board for this side
            let evalRules;
            try {
                const { getVisibleFEN } = require('./dist/game/fog');
                const visibleFEN = getVisibleFEN(game.board, color, pieceCapabilities);
                evalRules = new CR(visibleFEN);
            } catch {
                evalRules = new CR(game.board);
            }

            // Compute bot move
            const difficulty = color === 'white' ? whiteDifficulty : blackDifficulty;
            let botMove;
            try {
                botMove = await getBotMove(gameId, evalRules, color, difficulty);
            } catch (e) {
                console.warn('[runBotVsBotGame] getBotMove failed:', e.message);
                endReason = 'safety_cap';
                break;
            }

            if (!activeGames[gameId]) break; // cancelled externally

            // Apply move to truth board
            if (botMove === 'pass') {
                truthRules.move('pass');
                game.moves.push({ pass: true });
            } else {
                const moveResult = truthRules.move(botMove);
                if (moveResult === null) {
                    // Illegal move returned by bot — treat as a pass to avoid infinite loop
                    truthRules.move('pass');
                    game.moves.push({ pass: true, illegalSkip: true });
                } else {
                    game.moves.push({
                        from: botMove.from,
                        to: botMove.to,
                        captured: moveResult !== 'passed' ? moveResult.captured : undefined,
                    });

                    // Fix 3: king capture — check both lowercase 'k' (black) and uppercase 'K' (white)
                    if (moveResult !== 'passed' && (moveResult.captured === 'k' || moveResult.captured === 'K')) {
                        winner = color;
                        endReason = 'king_capture';
                        game.board = truthRules.fen();
                        halfMoves++;
                        break;
                    }
                }
            }

            game.board = truthRules.fen();
            game.moveCount = (game.moveCount || 0) + 1;
            game.currentTurn = color === 'white' ? 'black' : 'white';
            halfMoves++;

            // game_over() fires when moveNumber exceeds maxMoveNumber
            if (truthRules.game_over()) {
                endReason = 'max_turns';
                winner = 'draw';
                break;
            }

            // Stalemate check: if current side has no pseudo-legal moves
            const nextMoves = truthRules.moves();
            if (nextMoves.length === 0) {
                endReason = 'stalemate';
                winner = 'draw';
                break;
            }
        }

        // 5. Determine winner from king state if not already resolved by king capture
        if (endReason !== 'king_capture') {
            const kings = truthRules.getKings();
            if (kings.w === null && kings.b !== null) { winner = 'black'; endReason = 'king_capture'; }
            else if (kings.b === null && kings.w !== null) { winner = 'white'; endReason = 'king_capture'; }
        }

        endedAt = Date.now();

        // 6. Persist to MongoDB
        const vcMetrics = {
            white: {
                won: winner === 'white',
                victoryCondition: endReason === 'king_capture' ? 'king_capture' : null,
                kingCaptured: winner === 'white' && endReason === 'king_capture',
                checksDelivered: 0,
                materialScore: 0,
                pieceCount: 0,
            },
            black: {
                won: winner === 'black',
                victoryCondition: endReason === 'king_capture' ? 'king_capture' : null,
                kingCaptured: winner === 'black' && endReason === 'king_capture',
                checksDelivered: 0,
                materialScore: 0,
                pieceCount: 0,
            },
        };
        // Fix 4: include pgn field in the record
        const gameMoves = game.moves || [];
        const record = {
            gameId,
            players: { white: whiteBot, black: blackBot },
            settings: {
                maxTurns: resolvedSettings.matchSettings ? resolvedSettings.matchSettings.maxTurns : null,
                maxBudget: resolvedSettings.matchSettings ? resolvedSettings.matchSettings.maxBudget : null,
                pieceCapabilities,
            },
            initialFEN,
            finalFEN: game.board,
            moves: gameMoves,
            pgn: buildPGN({ players: { white: whiteBot, black: blackBot }, vcMetrics, gameEndReason: endReason, startedAt: game.startedAt, moves: gameMoves }),
            gameEndReason: endReason,
            startedAt: game.startedAt,
            endedAt,
            duration: endedAt - game.startedAt,
            createdAt: new Date(),
            isBotVsBot: true,
            vcMetrics,
        };
        await persistToMongoDB('games', record);
    } finally {
        // Fix 2: cleanup always runs even if getBotMove throws
        delete activeGames[gameId];
        if (botGames[gameId]) delete botGames[gameId];
        delete users[whiteBot];
        delete users[blackBot];
    }

    return { gameId, winner, endReason, halfMoves, duration: endedAt - game.startedAt };
}

// Socket.io connection event handler
io.on('connection', function (socket) {
    socket.sessionToken = uuidv4();
    socket.emit('sessionToken', socket.sessionToken);
    //////////////////////////
    // Socket event handling
    //////////////////////////

    socket.on('error', function (err) {
        console.error('!!! Caught error: ', err);
        persistToMongoDB('errors', { error: String(err), timestamp: Date.now(), type: 'socket_error' });
    });

    socket.on('disconnecting', function (_reason) {
    });

    // Has left rooms, and really disconnected
    socket.on('disconnect', function (reason) {
        if (!socket.userId) return;
        let userId = socket.userId;

        // ADV-A8: clean up EVERY active game the user is in, not just the first
        // or last one. The previous implementation used forEach with `return`,
        // which only skips a single iteration — so when a user was in multiple
        // games, only one was cleaned up and the rest leaked in `activeGames`.
        let gameIds = [];
        if (socket.gameId) {
            gameIds.push(socket.gameId);
        } else if (users[userId] && users[userId].games) {
            gameIds = Object.keys(users[userId].games);
        }

        for (const gameId of gameIds) {
            if (!activeGames[gameId]) continue;

            const otherUser =
                activeGames[gameId].users.black === userId
                    ? activeGames[gameId].users.white
                    : activeGames[gameId].users.black;

            io.to(gameId).emit('opponentdropped', {
                gameId: gameId,
                otherUser: userId,
                userId: otherUser,
                reason: reason,
            });

            handleGameCleanupWithDroppedPlayer(gameId, userId, otherUser);
        }

        quickMatchQueue.delete(userId);
        setPlayerStatus(userId, null);

        // If this user was in the lobby, delete their lobby socket
        if (lobbyUsers[socket.userId]) {
            delete lobbyUsers[socket.userId];
        }

        delete users[socket.userId];

        // Broadcast to all other users that this user (and game if they were in one) has dropped/logged out.
        // For backward compatibility include the first cleaned-up gameId in the payload.
        socket.broadcast.emit('logout', {
            userId: socket.userId,
            gameId: gameIds[0],
        });
    });

    ///////////////////
    // Game messages
    ///////////////////

    // login event is fired when user logs in on the login screen
    socket.on('login', function (msg) {
        const username = typeof msg === 'object' && msg !== null ? msg.username : msg;
        const token = typeof msg === 'object' && msg !== null ? msg.token : null;
        if (isRateLimited(socket, 'login', 3, 60000)) {
            socket.emit('loginfailure', { reason: 'Too many login attempts. Please wait.' });
            return;
        }
        doLogin(socket, username, token);
        // Login audit removed — part of MongoDB consolidation
    });

    // Re-bind a reconnected socket to an existing user session and game room.
    // Uses a separate event from 'login' so doLogin's duplicate-username guard doesn't
    // reject the reconnecting player who is already in users[].
    socket.on('rejoin', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        const userId = typeof msg.userId === 'string' ? msg.userId.trim() : '';
        if (!userId) return;
        if (!users[userId]) return; // no server-side session to rejoin
        socket.userId = userId;
        const activeGameId = Object.keys(users[userId].games || {}).find((gId) => activeGames[gId]);
        if (activeGameId) {
            socket.gameId = activeGameId;
            socket.join(activeGameId);
        }
    });

    // When user leaves game and joins the lobby
    socket.on('lobby', function (userId) {
        if (isRateLimited(socket, 'lobby', 5, 60000)) return;
        if (userId !== socket.userId) {
            socket.emit('autherror', { event: 'lobby', message: 'userId mismatch' });
            return;
        }
        doLobbyRejoin(socket, userId);
    });

    // Event name kept for socket contract stability — fires when inviter receives accept from invitee.
    socket.on('invite', function (opponentId) {
        if (isRateLimited(socket, 'gamecreate_min', 10, 60000)) return;   // 10/minute burst limit
        if (isRateLimited(socket, 'gamecreate_hr', 100, 3600000)) return;  // 100/hour sustained limit
        // Prevent a user from inviting themselves — would create a game where white === black,
        // corrupting users[game.users.white/black] references (they resolve to the same object).
        if (opponentId === socket.userId) {
            socket.emit('autherror', { event: 'invite', message: 'cannot invite yourself' });
            return;
        }
        console.log('Initiating game: ' + socket.userId + ' --> ' + opponentId);

        Object.values(lobbyUsers).forEach((s) => s.emit('leavelobby', socket.userId));
        Object.values(lobbyUsers).forEach((s) => s.emit('leavelobby', opponentId));
        setPlayerStatus(socket.userId, 'in-setup');
        setPlayerStatus(opponentId, 'in-setup');

        // TEST_COLOR env var: 'inviter' forces inviter=white, 'invitee' forces invitee=white; else random
        const colorSeed = process.env.TEST_COLOR;
        const inviterIsWhite =
            colorSeed === 'inviter' ? true : colorSeed === 'invitee' ? false : Math.random() < 0.5;
        const [whiteId, blackId] = inviterIsWhite
            ? [socket.userId, opponentId]
            : [opponentId, socket.userId];
        let game = {
            id: generateGameId(),
            board: null,
            rules: null,
            currentTurn: 'white',
            users: { white: whiteId, black: blackId },
            startedAt: Date.now(),
            moveCount: 0,
            moves: [],
            initialFEN: null,
            settings: {
                matchSettings: { ...DEFAULT_MATCH_SETTINGS },
                pieceCapabilities: null,
                marks: {},
                markValues: {},
                proposed: { matchSettings: null, pieceCapabilities: null },
                lastProposedBy: {},
                readyFlags: { white: false, black: false },
            },
        };

        socket.gameId = game.id;
        if (lobbyUsers[opponentId]) {
            lobbyUsers[opponentId].gameId = game.id;
        }
        activeGames[game.id] = game;

        // Guard: one or both players may have disconnected between invite and game start.
        if (!users[game.users.white] || !users[game.users.black]) {
            delete activeGames[game.id];
            return;
        }

        users[game.users.white].games[game.id] = game.id;
        users[game.users.black].games[game.id] = game.id;

        const whiteSocket = lobbyUsers[game.users.white];
        const blackSocket = lobbyUsers[game.users.black];

        if (!whiteSocket || !blackSocket) {
            console.log('WARNING: one or both players disconnected before game could start, aborting');
            deleteActiveAndUserGamesSafely(game.id);
            return;
        }

        game.playerFingerprints = {
            white: buildPlayerFingerprint(whiteSocket),
            black: buildPlayerFingerprint(blackSocket),
        };

        whiteSocket.join(game.id);
        blackSocket.join(game.id);

        whiteSocket.emit('joingame', { game: game, color: 'white' });
        blackSocket.emit('joingame', { game: game, color: 'black' });

        delete lobbyUsers[game.users.white];
        delete lobbyUsers[game.users.black];

        // Notify all connected sockets (lobby users + spectator pages) about the new game.
        // Spectator pages listen for 'gameadd' to update their match rail in real-time.
        io.emit('gameadd', { gameId: game.id, gameState: { id: game.id, users: game.users, moveCount: game.moveCount, startedAt: game.startedAt } });
    });

    socket.on('sendinvite', function (invitee) {
        if (isRateLimited(socket, 'sendinvite', 5, 60000)) return;
        if (!socket.userId) return;
        if (!lobbyUsers[invitee]) return;
        const inviters = pendingInvites[invitee] ?? [];
        if (!inviters.includes(socket.userId)) {
            pendingInvites[invitee] = [...inviters, socket.userId];
        }
        lobbyUsers[invitee].emit('invitereceived', { inviters: pendingInvites[invitee], source: 'manual' });
    });

    socket.on('inviteaccepted', function (inviter) {
        if (!socket.userId) return;
        const inviters = pendingInvites[socket.userId] ?? [];
        if (!inviters.includes(inviter)) return;
        // Remove all pending inviters for this user — game is starting
        delete pendingInvites[socket.userId];
        quickMatchQueue.delete(socket.userId);
        quickMatchQueue.delete(inviter);
        if (!lobbyUsers[inviter]) return;
        lobbyUsers[inviter].emit('inviteaccepted', socket.userId);
    });

    socket.on('invitedenied', function (inviter) {
        if (!socket.userId) return;
        const inviters = pendingInvites[socket.userId] ?? [];
        if (!inviters.includes(inviter)) return;
        pendingInvites[socket.userId] = inviters.filter((id) => id !== inviter);
        if (pendingInvites[socket.userId].length === 0) delete pendingInvites[socket.userId];
        quickMatchQueue.delete(socket.userId);
        // Notify Bob's own client so his pendingInviters state clears
        socket.emit('inviterescinded', { from: inviter, remaining: pendingInvites[socket.userId] ?? [] });
        if (!lobbyUsers[inviter]) return;
        lobbyUsers[inviter].emit('invitedenied', socket.userId);
    });

    // L-02: parameter was named 'inviter' but receives the invitee's userId; renamed to 'invitee'
    socket.on('inviterescinded', function (invitee) {
        if (!socket.userId) return;
        const inviters = pendingInvites[invitee] ?? [];
        if (!inviters.includes(socket.userId)) return;
        const updated = inviters.filter((id) => id !== socket.userId);
        if (updated.length === 0) {
            delete pendingInvites[invitee];
        } else {
            pendingInvites[invitee] = updated;
        }
        quickMatchQueue.delete(invitee);
        if (!lobbyUsers[invitee]) return;
        // Send remaining inviters so hub updates without losing other pending invites
        lobbyUsers[invitee].emit('inviterescinded', { from: socket.userId, remaining: pendingInvites[invitee] ?? [] });
    });

    socket.on('quickmatch', function () {
        if (isRateLimited(socket, 'quickmatch', 5, 60000)) return;
        if (isRateLimited(socket, 'gamecreate_min', 10, 60000)) return;   // 10/minute burst limit
        if (isRateLimited(socket, 'gamecreate_hr', 100, 3600000)) return;  // 100/hour sustained limit
        const userId = socket.userId;
        if (!lobbyUsers[userId]) return;
        if (quickMatchQueue.has(userId)) return;

        setPlayerStatus(userId, 'searching');

        const candidates = [...quickMatchQueue].filter((id) => id !== userId);
        if (candidates.length === 0) {
            quickMatchQueue.add(userId);
            socket.emit('quickmatchQueued');
            return;
        }

        const matched = candidates[Math.floor(Math.random() * candidates.length)];
        quickMatchQueue.delete(matched);
        setPlayerStatus(matched, 'available');  // matched player leaves queue

        const matchedSocket = lobbyUsers[matched];
        if (!matchedSocket) {
            quickMatchQueue.add(userId);
            socket.emit('quickmatchQueued');
            return;
        }

        pendingInvites[matched] = [userId];
        matchedSocket.emit('invitereceived', { inviters: [userId], source: 'quickmatch' });
    });

    socket.on('lobbychat', function (emoji) {
        if (isRateLimited(socket, 'lobbychat', 10, 60000)) return;
        if (!socket.userId) return;
        const VALID_EMOJI = ['👍', '👎', '🤝', '😮', '♟', '⏳'];
        if (!VALID_EMOJI.includes(emoji)) return;
        const msg = { from: socket.userId, emoji, ts: Date.now() };
        Object.values(lobbyUsers).forEach((s) => s.emit('lobbychat', msg));
    });

    socket.on('playvsbot', function (msg) {
        if (!socket.userId) return;
        if (msg && typeof msg === 'object') sanitize(msg);
        if (isRateLimited(socket, 'playvsbot', 3, 60000)) return;

        const VALID_DIFFICULTIES = ['random', 'minimax', 'stockfish', 'impcatcher'];
        let difficulty = VALID_DIFFICULTIES.includes(msg && msg.difficulty) ? msg.difficulty : 'random';
        if (difficulty === 'stockfish') {
            try {
                const { isStockfishAvailable } = require('./dist/ai/stockfish');
                if (!isStockfishAvailable()) {
                    difficulty = 'minimax';
                    socket.emit('botDifficultyDowngraded', { requested: 'stockfish', actual: 'minimax', reason: 'Hard bot unavailable on this server.' });
                }
            } catch {
                difficulty = 'minimax';
                socket.emit('botDifficultyDowngraded', { requested: 'stockfish', actual: 'minimax', reason: 'Hard bot unavailable on this server.' });
            }
        }

        const botId = 'bot-' + randomBotName() + '-' + uuidv4().slice(0, 6);

        const inviterIsWhite = Math.random() < 0.5;
        const whiteId = inviterIsWhite ? socket.userId : botId;
        const blackId = inviterIsWhite ? botId : socket.userId;
        const botColor = inviterIsWhite ? 'black' : 'white';
        const humanColor = inviterIsWhite ? 'white' : 'black';

        const gameId = uuidv4();
        const game = {
            id: gameId,
            board: null,
            rules: null,
            currentTurn: 'white',
            users: { white: whiteId, black: blackId },
            startedAt: Date.now(),
            moveCount: 0,
            moves: [],
            initialFEN: null,
            isBotGame: true,
            botId,
            settings: {
                matchSettings: { ...DEFAULT_MATCH_SETTINGS },
                pieceCapabilities: null,
                marks: {},
                markValues: {},
                proposed: { matchSettings: null, pieceCapabilities: null },
                lastProposedBy: {},
                readyFlags: { white: false, black: false },
            },
        };

        // Register synthetic bot user (needed for deleteActiveAndUserGamesSafely)
        users[botId] = { userId: botId, games: {} };

        activeGames[gameId] = game;
        socket.gameId = gameId;
        users[socket.userId].games[gameId] = gameId;
        users[botId].games[gameId] = gameId;

        socket.join(gameId);

        // Notify human and lobby — same shape as multiplayer joingame so useLobbyEvents.js can read game.id and game.users
        socket.emit('joingame', {
            game: { id: gameId, users: game.users },
            color: humanColor,
            isBot: true,
        });
        io.emit('gameadd', {
            gameId,
            gameState: { id: gameId, users: game.users, moveCount: 0, startedAt: game.startedAt },
        });

        // Register bot and notify human synchronously — deferring this into a
        // setTimeout caused a race where human's readyup could arrive before the
        // bot was registered, permanently blocking game initialization.
        const botFEN = botColor === 'black' ? BOT_START_FEN_BLACK : BOT_START_FEN_WHITE;
        botGames[gameId] = { color: botColor, difficulty, rules: null, botId, botHalfFEN: botFEN };
        socket.emit('readyup', { userId: botId, gameId, startFEN: botFEN });
    });

    function scheduleBotMove(gameId, humanSocket) {
        const delayMs = parseInt(process.env.BOT_MOVE_DELAY_MS || '0', 10) ||
            800 + Math.floor(Math.random() * 700);

        setTimeout(async function () {
            const game = activeGames[gameId];
            const botGame = botGames[gameId];
            if (!game || !botGame) return;

            const CR = getClausewitzianRules();
            if (!CR) {
                console.warn('[bot] ClausewitzianRules not available');
                return;
            }

            // Build a rules instance from current board state for evaluation
            const actualFEN = game.board || new CR().fen();

            // Bot evaluates from its visible board (fog-blind)
            let evalRules;
            try {
                const { getVisibleFEN } = require('./dist/game/fog');
                const pieceCapabilities = game.settings && game.settings.pieceCapabilities;
                const visibleFEN = getVisibleFEN(actualFEN, botGame.color, pieceCapabilities);
                evalRules = new CR(visibleFEN);
            } catch (e) {
                console.warn('[bot] getVisibleFEN failed, using full board:', e.message);
                evalRules = new CR(actualFEN);
            }

            let botMove;
            try {
                const { getBotMove } = require('./dist/ai/index');
                botMove = await getBotMove(gameId, evalRules, botGame.color, botGame.difficulty);
            } catch (e) {
                console.warn('[bot] getBotMove failed:', e.message);
                return;
            }

            if (!game || !activeGames[gameId]) return; // game ended while bot was thinking

            if (botMove === 'pass') {
                // Emit pass move
                const passFEN = game.board || actualFEN;
                const passMsg = {
                    userId: botGame.botId,
                    gameId,
                    move: 'pass',
                    board: passFEN,
                    friction: null,
                };
                game.moveCount = (game.moveCount || 0) + 1;
                game.currentTurn = game.currentTurn === 'white' ? 'black' : 'white';
                game.moves.push({ pass: true });
                io.to(gameId).emit('move', passMsg);
            } else {
                // Apply bot move to a fresh rules instance seeded from current truth board
                let moveResult = null;
                let newFEN = actualFEN;
                try {
                    const truthRules = new CR(actualFEN);
                    moveResult = truthRules.move(botMove);
                    newFEN = truthRules.fen();
                } catch { /* move couldn't be applied; board unchanged */ }
                game.board = newFEN;
                game.moveCount = (game.moveCount || 0) + 1;
                game.currentTurn = game.currentTurn === 'white' ? 'black' : 'white';
                game.moves.push({ from: botMove.from, to: botMove.to, captured: moveResult && moveResult.captured });

                const moveMsg = {
                    userId: botGame.botId,
                    gameId,
                    move: botMove,
                    board: newFEN,
                    friction: null,
                };
                io.to(gameId).emit('move', moveMsg);
            }

            // Bot sendscores (simplified — all zeros; bypassed by isBotGame in sendscores handler)
            // Guard: bot-vs-bot games have no humanSocket to emit to.
            if (!game.isBotVsBot) {
                const botScores = {
                    userId: botGame.botId,
                    gameId,
                    scores: { KINGCAPTURE: 0, THREECHECK: 0, MATERIAL: 0, PIECES: 0 },
                };
                humanSocket.emit('sendscores', botScores);
            }

        }, delayMs);
    }

    socket.on('spectatorreact', function (msg) {
        if (isRateLimited(socket, 'spectatorreact', 10, 60000)) return;
        if (!socket.userId) return;
        if (typeof msg.gameId !== 'string' || !activeGames[msg.gameId]) return;
        const VALID_EMOJI = ['😮', '👏', '🔥', '😬', '♟', '🤯'];
        if (!VALID_EMOJI.includes(msg.emoji)) return;
        const game = activeGames[msg.gameId];
        if (game.users.white === socket.userId || game.users.black === socket.userId) return;
        const payload = { from: socket.userId, emoji: msg.emoji, gameId: msg.gameId, ts: Date.now() };
        io.to(msg.gameId).to('spectator:' + msg.gameId).emit('spectatorreact', payload);
    });

    socket.on('readyup', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'readyup', message: 'userId mismatch' });
            console.warn(`Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`);
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'readyup', message: 'not a participant in this game' });
            return;
        }
        if (JSON.stringify(msg).length > 10000) return;
        const game = activeGames[msg.gameId];
        if (game && !game.initialFEN && msg.startFEN) {
            if (isValidFenString(msg.startFEN)) {
                game.initialFEN = msg.startFEN;
            }
        }
        if (game) {
            if (!game.readyPlayers) game.readyPlayers = new Set();
            game.readyPlayers.add(socket.userId);
            setPlayerStatus(socket.userId, 'in-setup');

            // Bot game: when the human readies up, auto-complete bot side.
            if (game.isBotGame) {
                const botGame = botGames[msg.gameId];
                if (botGame && !game.readyPlayers.has(botGame.botId)) {
                    game.readyPlayers.add(botGame.botId);
                }
            }

            if (game.readyPlayers.size === 2) {
                setPlayerStatus(game.users.white, 'in-game');
                setPlayerStatus(game.users.black, 'in-game');
                // Initialize server-side authoritative rules instance for move validation
                const CR = getClausewitzianRules();
                if (CR && !game.rules) {
                    try {
                        game.rules = new CR(game.initialFEN || undefined);
                        const maxTurns = game.settings?.matchSettings?.maxTurns;
                        if (maxTurns) game.rules.set_max_move_number(maxTurns);
                    } catch (e) {
                        console.warn('[readyup] ClausewitzianRules init failed:', e.message);
                    }
                }
                const preset = game.settings?.matchSettings?.clockPreset ?? 'untimed';
                if (preset !== 'untimed' && CLOCK_PRESET_MS[preset]) {
                    const { time, increment } = CLOCK_PRESET_MS[preset];
                    game.clock = { white: time, black: time, increment, lastMoveAt: null };
                    io.to(msg.gameId).emit('clockSync', { gameId: msg.gameId, white: game.clock.white, black: game.clock.black });
                }
            }
        }
        socket.to(msg.gameId).emit('readyup', msg);
    });

    // Fired by an opponent that clicked Resign
    socket.on('resign', async function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'resign', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'resign', message: 'not a participant in this game' });
            return;
        }
        const game = activeGames[msg.gameId];
        // Bot game cleanup
        if (botGames[msg.gameId]) {
            const botId = botGames[msg.gameId].botId;
            delete botGames[msg.gameId];
            delete users[botId];
        }
        console.log(util.format('%s resigned...', msg.userId), msg);
        socket.to(msg.gameId).emit('resign', msg);
        io.to('spectator:' + msg.gameId).emit('gameover', msg);
        if (game) {
            const endedAt = Date.now();
            const winner = playerColor === 'white' ? 'black' : 'white';
            await persistToMongoDB('games', {
                gameId: msg.gameId,
                players: game.users,
                settings: {
                    maxTurns: game.settings?.matchSettings?.maxTurns ?? null,
                    maxBudget: game.settings?.matchSettings?.maxBudget ?? null,
                    pieceCapabilities: game.settings?.pieceCapabilities ?? null,
                },
                initialFEN: game.initialFEN || null,
                gameEndReason: 'resign',
                winner,
                moves: game.moves || [],
                finalFEN: game.board || null,
                startedAt: game.startedAt || endedAt,
                endedAt,
                duration: endedAt - (game.startedAt || endedAt),
                createdAt: new Date(),
                context: game.isBotGame ? 'human_vs_bot' : 'human_vs_human',
            });
        }
        deleteActiveAndUserGamesSafely(msg.gameId);
    });

    socket.on('quickchat', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'quickchat', message: 'userId mismatch' });
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'quickchat', message: 'not a participant in this game' });
            return;
        }
        socket.to(msg.gameId).emit('quickchat', msg);
        io.to('spectator:' + msg.gameId).emit('quickchat', msg);
    });

    socket.on('tolobby', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (isRateLimited(socket, 'lobby', 5, 60000)) return;
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'tolobby', message: 'userId mismatch' });
            console.warn(`Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`);
            return;
        }
        // Bot game cleanup
        if (msg.gameId && botGames[msg.gameId]) {
            const botId = botGames[msg.gameId].botId;
            delete botGames[msg.gameId];
            delete users[botId];
        }
        quickMatchQueue.delete(msg.userId);
        setPlayerStatus(msg.userId, 'available');
        if (msg.gameId) {
            if (activeGames[msg.gameId]) {
                const playerColor = getPlayerColor(msg.gameId, socket.userId);
                if (!playerColor) {
                    socket.emit('autherror', { event: 'tolobby', message: 'not a participant in this game' });
                    return;
                }
            }
            deleteActiveAndUserGamesSafely(msg.gameId);
        }
        doLobbyRejoin(socket, msg.userId);
    });

    // A game ending condition was met
    socket.on('gameover', async function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'gameover', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'gameover', message: 'not a participant in this game' });
            return;
        }
        const game = activeGames[msg.gameId];
        if (!game) return;
        // Race guard — if another gameover for this game is already being processed, drop this one
        if (game.ending) return;
        game.ending = true;

        // Server-side win verification — validate the claimed end condition against authoritative state.
        // resign and opponent_dropped are voluntary/forced endings that don't assert a board win condition.
        const UNVERIFIED_REASONS = new Set(['resign', 'opponent_dropped']);
        if (game.rules && !UNVERIFIED_REASONS.has(msg.reason)) {
            const isOver = game.rules.game_over();
            const kings = typeof game.rules.getKings === 'function' ? game.rules.getKings() : null;
            const kingGone = kings && (kings.w === null || kings.b === null);
            if (!isOver && !kingGone) {
                socket.emit('autherror', { event: 'gameover', message: 'game is not over' });
                game.ending = false;
                return;
            }
        }

        // Bot game cleanup
        if (botGames[msg.gameId]) {
            const botId = botGames[msg.gameId].botId;
            delete botGames[msg.gameId];
            delete users[botId];
        }
        socket.to(msg.gameId).emit('gameover', msg);
        io.to('spectator:' + msg.gameId).emit('gameover', msg);
        console.log('Game Over: ', msg);

        if (game) {
            const endedAt = Date.now();
            // Validate vcMetrics shape — client-supplied, so type-check each field.
            // Stored as clientAsserted:true so instructors/analytics know the source.
            const rawVc = msg.vcMetrics;
            const isValidVcSide = (s) =>
                s && typeof s === 'object' &&
                typeof s.won === 'boolean' &&
                (s.victoryCondition === null || typeof s.victoryCondition === 'string') &&
                (s.checksDelivered === undefined || typeof s.checksDelivered === 'number') &&
                (s.materialScore === undefined || typeof s.materialScore === 'number') &&
                (s.pieceCount === undefined || typeof s.pieceCount === 'number');
            const vcValid = rawVc && typeof rawVc === 'object' &&
                isValidVcSide(rawVc.white) && isValidVcSide(rawVc.black);
            const vcM = vcValid ? rawVc : {
                white: { victoryCondition: null, won: false, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { victoryCondition: null, won: false, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            };
            const VALID_END_REASONS = new Set(['king_capture', 'max_turns', 'resign', 'opponent_dropped', 'unknown']);
            const gameEndReason = VALID_END_REASONS.has(msg.reason) ? msg.reason : 'unknown';
            const gameMoves = game.moves || [];
            const _botTierOf = (name) => {
                if (!name || !name.startsWith('bot-')) return null;
                const parts = name.split('-');
                return parts.length > 1 ? parts[1] : 'unknown';
            };
            const _users = game.users || {};
            const _wt = _botTierOf(_users.white);
            const _bt = _botTierOf(_users.black);
            const _serverScores = (() => {
                const CR = getClausewitzianRules();
                if (!CR || !gameMoves.length) return null;
                try { return replayAndValidate(gameMoves, CR); } catch { return null; }
            })();
            const fullRecord = {
                gameId: msg.gameId,
                players: game.users,
                settings: {
                    maxTurns: game.settings && game.settings.matchSettings ? game.settings.matchSettings.maxTurns : null,
                    maxBudget: game.settings && game.settings.matchSettings ? game.settings.matchSettings.maxBudget : null,
                    pieceCapabilities: game.settings ? game.settings.pieceCapabilities : null,
                },
                initialFEN: game.initialFEN || null,
                vcAssignment: game.vcAssignment || null,
                vcMetrics: vcM,
                clientAsserted: _serverScores === null,
                serverScores: _serverScores,
                gameEndReason,
                context: game.isBotVsBot ? 'bot_vs_bot' : game.isBotGame ? 'human_vs_bot' : 'human_vs_human',
                botTier: (_wt || _bt) ? { white: _wt, black: _bt } : null,
                moves: gameMoves,
                pgn: buildPGN({ players: game.users, vcMetrics: vcM, gameEndReason, startedAt: game.startedAt || endedAt, moves: gameMoves }),
                finalFEN: game.board || null,
                startedAt: game.startedAt || endedAt,
                endedAt,
                duration: endedAt - (game.startedAt || endedAt),
                createdAt: new Date(),
                ...validateMoveIntegrity(game.initialFEN || null, gameMoves),
            };
            await persistToMongoDB('games', fullRecord);
            (async () => {
                try {
                    const count = await mongo.db().collection('games').countDocuments();
                    if (count > 10000) {
                        const oldest = await mongo.db().collection('games').find({}, { projection: { _id: 1 } }).sort({ createdAt: 1 }).limit(500).toArray();
                        await mongo.db().collection('games').deleteMany({ _id: { $in: oldest.map(d => d._id) } });
                        console.log('[games cap] Pruned old games');
                    }
                } catch (e) {
                    console.error('[games cap] Error:', e.message);
                }
            })();
        }
        deleteActiveAndUserGamesSafely(msg.gameId);
    });

    // A user submitted a configuration change
    socket.on('configupdate', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'configupdate', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'configupdate', message: 'not a participant in this game' });
            return;
        }
        if (JSON.stringify(msg).length > 10000) return;
        socket.to(msg.gameId).emit('configupdate', msg);
    });

    // A user submitted an admin configuration change
    socket.on('adminupdate', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'adminupdate', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'adminupdate', message: 'not a participant in this game' });
            return;
        }
        if (JSON.stringify(msg).length > 10000) return;
        socket.to(msg.gameId).emit('adminupdate', msg);
    });

    // A player changed a settings value — mark sender ok, mark other neutral, clear ready flags.
    socket.on('settingsUpdate', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        const { userId, gameId, path, value } = msg;
        if (userId !== socket.userId) {
            socket.emit('autherror', { event: 'settingsUpdate', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${userId}, bound to ${socket.userId}`
            );
            return;
        }
        if (!activeGames[gameId]) return;

        const senderColor = getPlayerColor(gameId, userId);
        if (!senderColor) {
            socket.emit('autherror', { event: 'settingsUpdate', message: 'not a participant in this game' });
            return;
        }
        const otherColor = senderColor === 'white' ? 'black' : 'white';

        const settings = activeGames[gameId].settings;
        // Guard against game objects created before markValues was added.
        if (!settings.markValues) settings.markValues = {};

        // Apply the value at the dotted path. Only top-level keys are supported for MVP
        // (e.g. 'matchSettings', 'pieceCapabilities'). Nested dot-paths (e.g. 'match.turns')
        // are stored in marks but the value update must be handled by the caller supplying
        // the appropriate top-level object. For MVP the frontend sends full objects.
        const topKey = path.split('.')[0];

        // Reject keys that would pollute Object.prototype or other builtins. The guard
        // checks topKey (the actual write target), not path — a path like '__proto__.x'
        // splits to topKey '__proto__', which is the dangerous operand.
        if (topKey === '__proto__' || topKey === 'constructor' || topKey === 'prototype') {
            return;
        }

        // Reject oversized value payloads — a client could send an arbitrarily large object.
        // 10 000 characters covers any realistic matchSettings or pieceCapabilities object.
        if (JSON.stringify(value).length > 10000) {
            socket.emit('autherror', { event: 'settingsUpdate', message: 'value payload too large' });
            return;
        }

        if (topKey === 'matchSettings') {
            // Schema-validate the incoming matchSettings object. Only known keys with the
            // correct types are accepted — rejects injected strings, objects, and arrays.
            if (typeof value !== 'object' || value === null || Array.isArray(value)) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            const allowedKeys = Object.keys(DEFAULT_MATCH_SETTINGS);
            for (const k of Object.keys(value)) {
                if (!allowedKeys.includes(k)) {
                    socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                    return;
                }
            }
            if ('maxTurns' in value && (typeof value.maxTurns !== 'number' || !isFinite(value.maxTurns) || value.maxTurns < 4 || value.maxTurns > 60)) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            if ('maxBudget' in value && (typeof value.maxBudget !== 'number' || !isFinite(value.maxBudget))) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            if ('fullFog' in value && typeof value.fullFog !== 'boolean') {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            if ('maxVCs' in value && (typeof value.maxVCs !== 'number' || !Number.isInteger(value.maxVCs) || value.maxVCs < 1 || value.maxVCs > 4)) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            if ('clockPreset' in value && !VALID_CLOCK_PRESETS.has(value.clockPreset)) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid matchSettings value type' });
                return;
            }
            if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
            settings.proposed.matchSettings = value;
        } else if (topKey === 'pieceCapabilities') {
            if (typeof value !== 'object' || value === null || Array.isArray(value)) {
                socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid pieceCapabilities value' });
                return;
            }
            const VALID_PC_PIECES = new Set(['P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k']);
            const VALID_PC_FIELDS = new Set(['viewRange', 'sightStrength', 'jammingValue', 'showThreatening', 'showThreatened', 'friction', 'value']);
            for (const [piece, cap] of Object.entries(value)) {
                if (!VALID_PC_PIECES.has(piece)) {
                    socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid pieceCapabilities key' });
                    return;
                }
                if (typeof cap !== 'object' || cap === null || Array.isArray(cap)) {
                    socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid pieceCapabilities value' });
                    return;
                }
                for (const field of Object.keys(cap)) {
                    if (!VALID_PC_FIELDS.has(field)) {
                        socket.emit('autherror', { event: 'settingsUpdate', message: 'invalid pieceCapabilities field' });
                        return;
                    }
                }
            }
            if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
            settings.proposed.pieceCapabilities = value;
        }

        const VALID_SETTINGS_PATHS = new Set(['matchSettings', 'pieceCapabilities']);
        const pathTopKey = path.split('.')[0];
        if (!VALID_SETTINGS_PATHS.has(pathTopKey)) return;

        if (!settings.marks[path]) {
            settings.marks[path] = { white: 'neutral', black: 'neutral' };
        }
        settings.marks[path][senderColor] = 'ok';
        settings.marks[path][otherColor] = 'neutral';

        // Track the value each side last explicitly accepted for "use theirs" / "split"
        if (!settings.markValues[path]) {
            settings.markValues[path] = {};
        }
        settings.markValues[path][senderColor] = value;

        // Track who proposed last — used at promotion time to pick the agreed value.
        if (!settings.lastProposedBy) settings.lastProposedBy = {};
        settings.lastProposedBy[path] = senderColor;

        settings.readyFlags.white = false;
        settings.readyFlags.black = false;

        io.to(gameId).emit('settingsState', buildSettingsState(gameId));
    });

    // A player indicated they accept all current settings.
    socket.on('settingsReadyUp', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        const { userId, gameId } = msg;
        if (userId !== socket.userId) {
            socket.emit('autherror', { event: 'settingsReadyUp', message: 'userId mismatch' });
            return;
        }
        if (!activeGames[gameId]) return;

        const senderColor = getPlayerColor(gameId, userId);
        if (!senderColor) {
            socket.emit('autherror', { event: 'settingsReadyUp', message: 'not a participant in this game' });
            return;
        }

        const settings = activeGames[gameId].settings;

        if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
        if (!settings.lastProposedBy) settings.lastProposedBy = {};

        // Mark all tracked paths ok for sender; promote proposed→live when both are ok.
        Object.keys(settings.marks).forEach((path) => {
            settings.marks[path][senderColor] = 'ok';
            if (settings.marks[path].white === 'ok' && settings.marks[path].black === 'ok') {
                const topKey = path.split('.')[0];
                const proposer = settings.lastProposedBy[path];
                if (proposer) {
                    if (topKey === 'matchSettings' && settings.proposed.matchSettings != null) {
                        settings.matchSettings = settings.proposed.matchSettings;
                        settings.proposed.matchSettings = null;
                    } else if (topKey === 'pieceCapabilities') {
                        settings.pieceCapabilities = settings.proposed.pieceCapabilities;
                        settings.proposed.pieceCapabilities = null;
                    }
                    delete settings.lastProposedBy[path];
                }
            }
        });
        settings.readyFlags[senderColor] = true;

        // Both ready: broadcast state only — existing readyup event still starts the game
        io.to(gameId).emit('settingsState', buildSettingsState(gameId));
    });

    // A player resets one setting (path provided) or all settings (no path).
    socket.on('settingsReset', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        const { userId, gameId, path } = msg;
        if (userId !== socket.userId) {
            socket.emit('autherror', { event: 'settingsReset', message: 'userId mismatch' });
            return;
        }
        if (!activeGames[gameId]) return;

        const playerColor = getPlayerColor(gameId, userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'settingsReset', message: 'not a participant in this game' });
            return;
        }

        const settings = activeGames[gameId].settings;

        if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
        if (!settings.lastProposedBy) settings.lastProposedBy = {};

        if (path) {
            const topKey = path.split('.')[0];
            if (topKey === 'matchSettings') {
                settings.matchSettings = { ...DEFAULT_MATCH_SETTINGS };
                settings.proposed.matchSettings = null;
            } else if (topKey === 'pieceCapabilities') {
                settings.pieceCapabilities = null;
                settings.proposed.pieceCapabilities = null;
            }
            delete settings.marks[path];
            delete settings.markValues[path];
            delete settings.lastProposedBy[path];
        } else {
            settings.matchSettings = { ...DEFAULT_MATCH_SETTINGS };
            settings.pieceCapabilities = null;
            settings.marks = {};
            settings.markValues = {};
            settings.proposed = { matchSettings: null, pieceCapabilities: null };
            settings.lastProposedBy = {};
            settings.readyFlags = { white: false, black: false };
        }

        io.to(gameId).emit('settingsState', buildSettingsState(gameId));
    });

    // A player resolves a contested setting via "use theirs", "split", or "use standard".
    socket.on('settingsResolve', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        const { userId, gameId, path, action } = msg;
        if (userId !== socket.userId) {
            socket.emit('autherror', { event: 'settingsResolve', message: 'userId mismatch' });
            return;
        }
        if (!activeGames[gameId]) return;
        if (!path || !action) return;

        const senderColor = getPlayerColor(gameId, userId);
        if (!senderColor) {
            socket.emit('autherror', { event: 'settingsResolve', message: 'not a participant in this game' });
            return;
        }
        const opponentColor = senderColor === 'white' ? 'black' : 'white';

        const settings = activeGames[gameId].settings;
        // Guard against game objects created before markValues was added.
        if (!settings.markValues) settings.markValues = {};
        const topKey = path.split('.')[0];

        // Only top-level keys supported for MVP.
        if (topKey !== 'matchSettings' && topKey !== 'pieceCapabilities') return;

        if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
        if (!settings.lastProposedBy) settings.lastProposedBy = {};

        let resolvedValue;
        if (action === 'useTheirs') {
            const opponentValue =
                settings.markValues[path] && settings.markValues[path][opponentColor];
            if (opponentValue === undefined) return;
            if (topKey === 'pieceCapabilities' && (typeof opponentValue !== 'object' || opponentValue === null)) {
                return;
            }
            resolvedValue = opponentValue;
        } else if (action === 'split') {
            const myValue = settings.markValues[path] && settings.markValues[path][senderColor];
            const theirValue =
                settings.markValues[path] && settings.markValues[path][opponentColor];
            if (myValue === undefined || theirValue === undefined) return;

            if (topKey === 'matchSettings') {
                const merged = Object.assign({}, settings.proposed.matchSettings || settings.matchSettings);
                const allKeys = new Set([...Object.keys(myValue), ...Object.keys(theirValue)]);
                allKeys.forEach((k) => {
                    if (MATCH_SETTINGS_NUMERIC.has(k) && myValue[k] !== undefined && theirValue[k] !== undefined) {
                        merged[k] = Math.round((myValue[k] + theirValue[k]) / 2);
                    }
                });
                resolvedValue = merged;
            } else if (topKey === 'pieceCapabilities') {
                const base = settings.proposed.pieceCapabilities || settings.pieceCapabilities || {};
                const merged = Object.assign({}, base);
                const allKeys = new Set([...Object.keys(myValue || {}), ...Object.keys(theirValue || {})]);
                allKeys.forEach((k) => {
                    const mv = myValue[k]; const tv = theirValue[k];
                    if (typeof mv === 'number' && typeof tv === 'number') merged[k] = Math.round((mv + tv) / 2);
                });
                resolvedValue = merged;
            }
        } else if (action === 'useStandard') {
            resolvedValue = topKey === 'matchSettings' ? Object.assign({}, DEFAULT_MATCH_SETTINGS) : null;
            delete settings.markValues[path];
        } else {
            // Unknown action — ignore.
            return;
        }

        // Write resolved value to proposed — not live until both agree.
        if (resolvedValue !== undefined) {
            settings.proposed[topKey] = resolvedValue;
            settings.lastProposedBy[path] = senderColor;
        }

        // After any resolve: sender accepts the result, opponent must re-confirm.
        if (!settings.marks[path]) {
            settings.marks[path] = { white: 'neutral', black: 'neutral' };
        }
        settings.marks[path][senderColor] = 'ok';
        settings.marks[path][opponentColor] = 'neutral';

        // Record the resolved value as the sender's last-accepted markValue.
        if (!settings.markValues[path]) {
            settings.markValues[path] = {};
        }
        settings.markValues[path][senderColor] = resolvedValue;

        settings.readyFlags.white = false;
        settings.readyFlags.black = false;

        io.to(gameId).emit('settingsState', buildSettingsState(gameId));
    });

    // A user moves a piece
    socket.on('move', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (isRateLimited(socket, 'move', 60, 60000)) return;
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'move', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'move', message: 'not a participant in this game' });
            return;
        }
        const MOVE_SQUARE_RE = /^[a-h][1-8]$/;
        const MOVE_PROMOTION_RE = /^[qrbnQRBN]$/;
        if (msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
            if (!MOVE_SQUARE_RE.test(msg.move.from) || !MOVE_SQUARE_RE.test(msg.move.to)) return;
            if (msg.move.promotion !== undefined && !MOVE_PROMOTION_RE.test(msg.move.promotion)) return;
        }
        if (JSON.stringify(msg).length > 2000) return;
        const game = activeGames[msg.gameId];
        if (game) {
            // Authoritative turn check — currentTurn is server-maintained and never
            // derived from the client-supplied FEN active-side byte.
            if (game.currentTurn !== playerColor) {
                socket.emit('autherror', { event: 'move', message: 'not your turn' });
                return;
            }
            // Piece-color check — parse game.board to verify the piece at msg.move.from
            // belongs to the sender. Only runs when board is set and move has coordinates.
            if (game.board && msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
                const movingPiece = pieceAtSquare(game.board, msg.move.from);
                if (movingPiece !== null) {
                    const pieceIsWhite = movingPiece === movingPiece.toUpperCase();
                    if ((playerColor === 'white') !== pieceIsWhite) {
                        socket.emit('autherror', { event: 'move', message: 'piece does not belong to you' });
                        return;
                    }
                }
            }
        }
        // Server-side move validation — derive authoritative board state rather than trusting client
        let serverBoard = null;
        if (game.rules && msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
            // Full authority: validate through persistent rules instance.
            // Snapshot before mutating so we can roll back if rules.move() throws.
            const prevFEN = game.rules.fen();
            let result;
            try {
                result = game.rules.move({ from: msg.move.from, to: msg.move.to, promotion: msg.move.promotion });
            } catch (e) {
                game.rules.load(prevFEN);
                console.warn('[move] rules.move() threw, state rolled back:', e.message);
                socket.emit('autherror', { event: 'move', message: 'illegal move' });
                return;
            }
            if (!result) {
                socket.emit('autherror', { event: 'move', message: 'illegal move' });
                return;
            }
            serverBoard = game.rules.fen();
            // Derive captured from server result — never trust msg.move.captured (fixes score manipulation)
            if (result.captured) msg.move.captured = result.captured;
            else delete msg.move.captured;
        } else if (game.rules && msg.move === 'pass') {
            serverBoard = game.board;
        } else {
            // Stateless fallback: instantiate, validate, discard — used when rules not yet initialized
            const CR = getClausewitzianRules();
            if (CR && game.board && msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
                try {
                    const tempRules = new CR(game.board);
                    const result = tempRules.move({ from: msg.move.from, to: msg.move.to, promotion: msg.move.promotion });
                    if (!result) {
                        socket.emit('autherror', { event: 'move', message: 'illegal move' });
                        return;
                    }
                    serverBoard = tempRules.fen();
                    if (result.captured) msg.move.captured = result.captured;
                    else delete msg.move.captured;
                } catch (e) {
                    console.warn('[move] stateless validation failed, falling back to relay:', e.message);
                    if (msg.board && isValidFenString(msg.board)) serverBoard = msg.board;
                }
            } else if (msg.board && isValidFenString(msg.board)) {
                serverBoard = msg.board;
            }
        }
        const outMsg = serverBoard ? { ...msg, board: serverBoard } : { ...msg, board: undefined };
        socket.to(msg.gameId).emit('move', outMsg);
        if (activeGames[msg.gameId]) {
            if (serverBoard) {
                activeGames[msg.gameId].board = serverBoard;
            }
            // Deduct clock time for the player who just moved, then add any increment.
            if (activeGames[msg.gameId].clock) {
                const clk = activeGames[msg.gameId].clock;
                const now = Date.now();
                if (clk.lastMoveAt !== null) {
                    const elapsed = now - clk.lastMoveAt;
                    clk[playerColor] = Math.max(0, clk[playerColor] - elapsed + clk.increment);
                }
                clk.lastMoveAt = now;
                io.to(msg.gameId).emit('clockSync', { gameId: msg.gameId, white: clk.white, black: clk.black });
            }
            // Flip turn after every accepted move (including pass).
            activeGames[msg.gameId].currentTurn =
                activeGames[msg.gameId].currentTurn === 'white' ? 'black' : 'white';
            activeGames[msg.gameId].moveCount = (activeGames[msg.gameId].moveCount || 0) + 1;
            if (msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
                activeGames[msg.gameId].moves = activeGames[msg.gameId].moves || [];
                const moveEntry = { from: msg.move.from, to: msg.move.to, san: msg.move.san, t: Date.now() };
                if (msg.move.captured !== undefined) moveEntry.captured = msg.move.captured;
                if (msg.friction !== undefined) moveEntry.friction = msg.friction;
                activeGames[msg.gameId].moves.push(moveEntry);
            } else if (msg.move === 'pass') {
                activeGames[msg.gameId].moves = activeGames[msg.gameId].moves || [];
                const passEntry = { pass: true, t: Date.now() };
                if (msg.friction !== undefined) passEntry.friction = msg.friction;
                activeGames[msg.gameId].moves.push(passEntry);
            }
            // Broadcast updated game summary to all lobby users so the sidebar stays live
            const g = activeGames[msg.gameId];
            Object.values(lobbyUsers).forEach((s) => {
                s.emit('gameupdate', {
                    gameId: g.id,
                    moveCount: g.moveCount,
                    maxTurns: g.settings?.matchSettings?.maxTurns ?? null,
                });
            });
            io.to('spectator:' + g.id).emit('gameupdate', {
                gameId: g.id,
                moveCount: g.moveCount,
                maxTurns: g.settings?.matchSettings?.maxTurns ?? null,
            });
        }

        // Trigger bot move if this is a bot game and it's now the bot's turn
        if (activeGames[msg.gameId] && activeGames[msg.gameId].isBotGame && botGames[msg.gameId]) {
            const botGame = botGames[msg.gameId];
            const game = activeGames[msg.gameId];
            if (game.currentTurn === botGame.color) {
                scheduleBotMove(msg.gameId, socket);
            }
        }
    });

    socket.on('comparescores', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'comparescores', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        // getPlayerColor fails for the second sender because the game is deleted from
        // activeGames before their comparescores arrives. Use socket.rooms membership
        // instead — only legitimate participants joined that room.
        if (!socket.rooms.has(msg.gameId)) {
            socket.emit('autherror', { event: 'comparescores', message: 'not a participant in this game' });
            return;
        }
        socket.to(msg.gameId).emit('comparescores', msg);
    });

    // Client reports clock expired for the given color. Server validates and ends the game.
    socket.on('flag', async function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'flag', message: 'userId mismatch' });
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', { event: 'flag', message: 'not a participant in this game' });
            return;
        }
        const game = activeGames[msg.gameId];
        if (!game || !game.clock) return;
        if (game.ending) return;
        game.ending = true;

        // Determine which color is being flagged.
        // Explicit msg.color lets either player flag the opponent's expired clock.
        // Falls back to the sender's own color for backward compatibility with clients
        // that self-report their own expiry without specifying a color.
        const VALID_COLORS = new Set(['white', 'black']);
        const flaggedColor = VALID_COLORS.has(msg.color) ? msg.color : playerColor;

        // Re-compute remaining time server-side for the flagged color.
        const clk = game.clock;
        const now = Date.now();
        let remaining = clk[flaggedColor];
        if (clk.lastMoveAt !== null) {
            remaining = Math.max(0, remaining - (now - clk.lastMoveAt));
        }
        // Allow up to 1s of client/server skew — reject flag claims where clock hasn't expired.
        if (remaining > 1000) return;

        const winner = flaggedColor === 'white' ? 'black' : 'white';
        io.to(msg.gameId).emit('gameover', { userId: msg.userId, gameId: msg.gameId, reason: 'flag', winner });
        io.to('spectator:' + msg.gameId).emit('gameover', { gameId: msg.gameId, reason: 'flag' });
        const endedAt = Date.now();
        await persistToMongoDB('games', {
            gameId: msg.gameId,
            players: game.users,
            settings: {
                maxTurns: game.settings?.matchSettings?.maxTurns ?? null,
                maxBudget: game.settings?.matchSettings?.maxBudget ?? null,
                pieceCapabilities: game.settings?.pieceCapabilities ?? null,
            },
            initialFEN: game.initialFEN || null,
            gameEndReason: 'flag',
            winner,
            moves: game.moves || [],
            finalFEN: game.board || null,
            startedAt: game.startedAt || endedAt,
            endedAt,
            duration: endedAt - (game.startedAt || endedAt),
            createdAt: new Date(),
            context: game.isBotGame ? 'human_vs_bot' : 'human_vs_human',
        });
        if (botGames[msg.gameId]) {
            const botId = botGames[msg.gameId].botId;
            delete botGames[msg.gameId];
            delete users[botId];
        }
        deleteActiveAndUserGamesSafely(msg.gameId);
        console.log(`flag: ${flaggedColor} ran out of time in game ${msg.gameId}`);
    });

    socket.on('sendscores', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'sendscores', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        // No getPlayerColor check — same race condition as comparescores: game is deleted
        // from activeGames before the responding player's sendscores arrives.
        // Validate client-supplied FEN strings before storing or broadcasting.
        // Both fields are optional — only validate when present.
        if (msg.actualFEN !== undefined || msg.myVisibleFEN !== undefined) {
            const fenOk = (v) => v === undefined || isValidFenString(v);
            if (!fenOk(msg.actualFEN) || !fenOk(msg.myVisibleFEN)) {
                socket.emit('autherror', { event: 'sendscores', message: 'invalid FEN payload' });
                return;
            }
        }

        // Score validation: replay stored moves through ClausewitzianRules and compare.
        // Mismatches are hard-rejected — sender receives autherror, scores are not relayed.
        // Skip score validation for bot games — bot scores are server-generated zeros.
        if (msg.gameId && activeGames[msg.gameId] && msg.scores && !activeGames[msg.gameId].isBotGame) {
            const CR = getClausewitzianRules();
            if (CR) {
                try {
                    const storedMoves = activeGames[msg.gameId].moves || [];
                    const senderColor = getPlayerColor(msg.gameId, socket.userId);
                    const replayed = replayAndValidate(storedMoves, CR);
                    const reported = { ...msg.scores, pColor: senderColor };
                    const mismatches = detectMismatches(replayed, reported);
                    if (mismatches.length > 0) {
                        console.warn('[scoreReplay] mismatch', msg.gameId, mismatches);
                        socket.emit('autherror', { event: 'sendscores', message: 'score mismatch', mismatches });
                        return;
                    }
                } catch (e) {
                    console.warn('[scoreReplay] replay error:', e.message);
                }
            } else {
                console.warn('[scoreReplay] rules engine unavailable — score validation skipped for game', msg.gameId);
            }
        }

        // Lock in the player's VC assignment from first sendscores (analytics — not for enforcement).
        if (msg.scores && Array.isArray(msg.scores.Conditions) && activeGames[msg.gameId]) {
            const game = activeGames[msg.gameId];
            if (!game.vcAssignment) game.vcAssignment = {};
            const senderColor = getPlayerColor(msg.gameId, socket.userId);
            if (senderColor && !game.vcAssignment[senderColor]) {
                game.vcAssignment[senderColor] = msg.scores.Conditions;
            }
        }

        // Strip FEN fields before relaying to the opponent — they already have the truth
        // board from move events and don't need actualFEN. Keeping it in the relay would
        // expose the sender's full board position in the opponent's Network tab.
        const { actualFEN: _fen, myVisibleFEN: _vis, ...scoresOnly } = msg;
        socket.to(msg.gameId).emit('sendscores', scoresOnly);

        // Store per-player visible FEN for spectator broadcasts when provided.
        if (msg.actualFEN && msg.myVisibleFEN && msg.gameId && activeGames[msg.gameId]) {
            const game = activeGames[msg.gameId];
            if (!game.spectatorViews) {
                game.spectatorViews = {};
            }
            // Prefer the server-maintained board over the client-supplied actualFEN.
            // game.board is updated from move coordinates on every move event, so
            // fabricating it requires consistent lying across every single move rather
            // than a one-shot lie here. Fall back to actualFEN only before the first
            // move (game.board is null at game start).
            game.spectatorViews.truth = game.board || msg.actualFEN;
            // Derive color from server state — do not trust msg.pColor to prevent FEN forgery.
            const senderColor = getPlayerColor(msg.gameId, socket.userId);
            const viewKey = senderColor === 'white' ? 'whiteView' : 'blackView';
            game.spectatorViews[viewKey] = msg.myVisibleFEN;

            const spectatorPayload = {
                gameId: msg.gameId,
                truth: game.spectatorViews.truth,
                whiteView: game.spectatorViews.whiteView || null,
                blackView: game.spectatorViews.blackView || null,
                moveCount: game.moveCount,
                users: game.users,
            };
            io.to('spectator:' + msg.gameId).emit('spectatorState', spectatorPayload);
        }
    });

    // Spectator subscribes to a specific game (or all games if no gameId).
    // No userId/socket.userId check here — this is intentional. Spectating is a public
    // feature that does not require authentication; any socket (including pre-login) may
    // join a spectator room. This is a design decision, not an oversight.
    socket.on('spectatorJoin', function (msg) {
        if (isRateLimited(socket, 'spectatorJoin', 10, 60000)) return;
        const gameId = msg && msg.gameId;
        if (gameId) {
            const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!UUID_RE.test(gameId)) return;

            const game = activeGames[gameId];
            if (game) {
                // Always: block a player from spectating their own game by username.
                if (socket.userId &&
                    (socket.userId === game.users.white || socket.userId === game.users.black)) {
                    socket.emit('autherror', { event: 'spectatorJoin', message: 'cannot spectate your own game' });
                    return;
                }
                // Optional: block same-device spectating via IP + User-Agent fingerprint.
                // Disable with SPECTATOR_FINGERPRINT_CHECK=false in .env if it causes false
                // positives on shared networks (e.g. all students behind the same NAT).
                if (process.env.SPECTATOR_FINGERPRINT_CHECK !== 'false' && game.playerFingerprints) {
                    const ip = buildPlayerFingerprint(socket);
                    if (matchesAnyPlayerFingerprint(ip, game.playerFingerprints)) {
                        socket.emit('autherror', { event: 'spectatorJoin', message: 'cannot spectate your own game' });
                        return;
                    }
                }
            }

            socket.join('spectator:' + gameId);
            // Send current state immediately if the game exists.
            if (activeGames[gameId]) {
                const game = activeGames[gameId];
                const views = game.spectatorViews || {};
                socket.emit('spectatorState', {
                    gameId,
                    truth: views.truth || null,
                    whiteView: views.whiteView || null,
                    blackView: views.blackView || null,
                    moveCount: game.moveCount,
                    users: game.users,
                });
            }
        }
        // Always send the current active games list so the match rail populates.
        const gameList = Object.values(activeGames).map((g) => ({
            id: g.id,
            users: g.users,
            moveCount: g.moveCount,
            maxTurns: g.settings?.matchSettings?.maxTurns ?? null,
            startedAt: g.startedAt,
        }));
        socket.emit('activeGamesList', gameList);
    });

    // Spectator unsubscribes from a game room.
    socket.on('spectatorLeave', function (msg) {
        const gameId = msg && msg.gameId;
        if (gameId) {
            socket.leave('spectator:' + gameId);
        }
    });

    socket.on('kingcapture', function (msg) {
        if (!msg || typeof msg !== 'object') return;
        sanitize(msg);
        if (msg.userId !== socket.userId) {
            socket.emit('autherror', { event: 'kingcapture', message: 'userId mismatch' });
            console.warn(
                `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
            );
            return;
        }
        const playerColor = getPlayerColor(msg.gameId, socket.userId);
        if (!playerColor) {
            socket.emit('autherror', {
                event: 'kingcapture',
                message: 'not a participant in this game',
            });
            return;
        }
        if (JSON.stringify(msg).length > 10000) return;
        const kcGame = activeGames[msg.gameId];
        if (!kcGame) return;
        // Drop if gameover is already being processed for this game
        if (kcGame.ending) return;
        const opponentColor = playerColor === 'white' ? 'black' : 'white';
        // Verify opponent's king is actually absent from server-authoritative board state
        if (kcGame.rules) {
            const kings = typeof kcGame.rules.getKings === 'function' ? kcGame.rules.getKings() : null;
            if (kings) {
                const opponentKingSquare = kings[opponentColor === 'white' ? 'w' : 'b'];
                if (opponentKingSquare !== null) {
                    socket.emit('autherror', { event: 'kingcapture', message: 'opponent king still present' });
                    return;
                }
            }
        } else if (kcGame.board) {
            // Fallback: FEN string check when rules instance not available
            const opponentKing = opponentColor === 'white' ? 'K' : 'k';
            if (kcGame.board.split(' ')[0].includes(opponentKing)) {
                socket.emit('autherror', { event: 'kingcapture', message: 'opponent king still present' });
                return;
            }
        }
        socket.to(msg.gameId).emit('kingcapture', msg);
        console.log('kingcapture: ', msg);
    });


});

/**
 * Initializes the mongo connection using the mongoUtil, and if successful, starts up the
 * http application server.
 *
 * @param {Function} [callback] - optional callback(err) invoked when the server is listening.
 *   Used by tests to know when the server is ready. When running as main, errors are thrown.
 */
function startServer(callback) {
    mongoUtil.init(function (err) {
        if (err) {
            if (callback) return callback(err);
            throw err;
        }

        console.log('Successfully connected to mongo');

        mongo = mongoUtil.getDb();

        // Ensure lookups by gameId are fast — without this every /api/game/:id is a full scan.
        mongo.db().collection('games').createIndex({ gameId: 1 }, { unique: true }).catch((e) => {
            console.warn('[index] games.gameId index creation failed:', e.message);
        });

        // Driver 7.x topology events: fires once on connection loss, once on recovery attempt.
        mongo.on('serverClosed', () => {
            console.log('-> mongo connection lost');
        });
        mongo.on('serverOpening', () => {
            console.log('-> mongo reconnecting');
        });

        http.listen(port, function () {
            console.log('DC Chess Started, Listening on port: ' + port);
            if (callback) callback(null);
        });
    });
}

if (require.main === module) {
    startServer();
}

process.on('SIGTERM', () => {
    console.log('[shutdown] SIGTERM received — draining active games');
    // Notify all players in active games so clients show a disconnect message
    for (const gameId of Object.keys(activeGames)) {
        io.to(gameId).emit('opponentdropped', { gameId, reason: 'server_shutdown' });
    }
    // Stop accepting new connections, then exit after a short drain window
    http.close(() => {
        console.log('[shutdown] HTTP server closed');
        process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000);
});

// Allow tests to import without starting the server automatically.
module.exports = { app, io, server: http, startServer };
