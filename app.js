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

// Render provides the service's public URL; it's the right CORS origin unless one is set explicitly.
if (!process.env.CORS_ORIGIN && process.env.RENDER_EXTERNAL_URL) {
  process.env.CORS_ORIGIN = process.env.RENDER_EXTERNAL_URL;
}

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
  const dangerousVars = [
    'TEST_TOKEN_DISABLE',
    'TEST_USERNAME_DISABLE',
    'TEST_RATE_LIMIT_DISABLE',
    'TEST_COLOR',
  ];
  const set = dangerousVars.filter((v) => process.env[v] !== undefined);
  if (set.length > 0) {
    console.error(
      `[SECURITY] Cannot start: TEST_* vars set outside test environment: ${set.join(', ')}`
    );
    process.exit(1);
  }
}

const fs = require('fs');
const path = require('path');

// Without the client bundle the site serves nothing; without the compiled rules
// engine the server silently stops validating moves. Fatal in production.
{
  const missing = [];
  if (!fs.existsSync(path.join(__dirname, 'dist', 'index.html'))) missing.push('dist/index.html');
  if (!require('./src/server/utils').getClausewitzianRules()) {
    missing.push('dist/lib/clausewitzian-rules.js');
  }
  if (missing.length > 0) {
    const msg = `[startup] missing ${missing.join(', ')} — run "npm run build" before starting.`;
    if (process.env.NODE_ENV === 'production') {
      console.error(msg);
      process.exit(1);
    }
    console.warn(msg);
  }
}

let express = require('express');
const { v4: uuidv4 } = require('uuid');
const helmet = require('helmet');
let app = express();

// The browser Sentry SDK posts to its ingest host, which the CSP must allow.
const connectSrc = ["'self'", 'ws:', 'wss:'];
if (process.env.VITE_SENTRY_DSN) {
  try {
    connectSrc.push(new URL(process.env.VITE_SENTRY_DSN).origin);
  } catch {
    console.warn(
      '[startup] VITE_SENTRY_DSN is not a valid URL — client error reporting will be blocked'
    );
  }
}
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc,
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
    acceptedInvites.clear();
    res.json({ ok: true, cleared: true });
  });

  const ALLOWED_TEST_COLLECTIONS = new Set(['games']);
  // Inserts a document directly into a MongoDB collection and returns its _id.
  // Used by integration tests that need real persisted data (e.g. /api/game/:id tests).
  app.post('/__test/insertDoc', express.json(), async (req, res) => {
    const { collection, doc } = req.body;
    if (!collection || !doc) return res.status(400).json({ error: 'collection and doc required' });
    if (!ALLOWED_TEST_COLLECTIONS.has(collection))
      return res.status(400).json({ error: 'collection not allowed' });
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
    if (!collection || !filter)
      return res.status(400).json({ error: 'collection and filter required' });
    if (!ALLOWED_TEST_COLLECTIONS.has(collection))
      return res.status(400).json({ error: 'collection not allowed' });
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
    throw new Error(
      '[SECURITY] CORS_ORIGIN must be set. Refusing to start. Set NODE_ENV=development to run without it.'
    );
  }
}

// ─── Shared in-memory state ────────────────────────────────────────────────────
const state = require('./src/server/state');
const {
  users,
  lobbyUsers,
  activeGames,
  botGames,
  pendingInvites,
  acceptedInvites,
  quickMatchQueue,
  playerStatus,
  _ipConnectionCounts,
} = state;

// ─── Pure helpers and I/O helpers ──────────────────────────────────────────────
const utils = require('./src/server/utils');
const { getClientIp } = utils;

// ─── Tournament + API routes ───────────────────────────────────────────────────
const tournamentHandler = require('./src/server/tournamentHandler');

// ─── Socket event handlers ─────────────────────────────────────────────────────
const gameLifecycle = require('./src/server/gameLifecycle');

io.use((socket, next) => {
  if (process.env.TEST_RATE_LIMIT_DISABLE === 'true') return next();
  const ip = getClientIp(socket);
  const count = (_ipConnectionCounts.get(ip) || 0) + 1;
  // Sized for a class of ~40 behind one school NAT, with headroom for reconnects.
  if (count > 80) {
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

// GET /health — liveness + DB readiness check for PaaS platforms
app.get('/health', async (req, res) => {
  try {
    await mongo.db().command({ ping: 1 });
    res.json({ status: 'ok', db: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});

tournamentHandler.registerRoutes(app);

// SPA fallback — let React Router handle all non-asset routes
app.use(function (req, res) {
  res.sendFile(__dirname + '/dist/index.html');
});

// Socket.io connection event handler
io.on('connection', function (socket) {
  socket.sessionToken = uuidv4();
  socket.emit('sessionToken', socket.sessionToken);
  gameLifecycle.register(io, socket);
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
    mongo
      .db()
      .collection('games')
      .createIndex({ gameId: 1 }, { unique: true })
      .catch((e) => {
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
