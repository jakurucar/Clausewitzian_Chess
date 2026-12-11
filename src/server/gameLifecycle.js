'use strict';

const crypto = require('crypto');
const Sentry = require('@sentry/node');
const util = require('util');
const { v4: uuidv4 } = require('uuid');
const mongoUtil = require('../../database/mongo');
const { isValidUsername } = require('../../lib/usernames.js');
const { validateMoveIntegrity } = require('../../lib/integrity.js');
const { replayAndValidate, detectMismatches } = require('../../lib/scoreReplay.js');
const { matchesAnyPlayerFingerprint } = require('../../lib/fingerprint.js');

const {
  users,
  lobbyUsers,
  activeGames,
  botGames,
  pendingInvites,
  acceptedInvites,
  quickMatchQueue,
  playerStatus,
  setPlayerStatus,
  isRateLimited,
  getPlayerColor,
  deleteActiveAndUserGamesSafely,
} = require('./state');

const {
  sanitize,
  persistToMongoDB,
  buildPGN,
  buildPlayerFingerprint,
  isValidFenString,
  pieceAtSquare,
  pickScores,
  isColor,
  isId,
  generateGameId,
  randomBotName,
  buildSettingsState,
  getClausewitzianRules,
  BOT_START_FEN_BLACK,
  BOT_START_FEN_WHITE,
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_NUMERIC,
  VALID_CLOCK_PRESETS,
  CLOCK_PRESET_MS,
} = require('./utils');

const { runBotGame } = require('./botRunner');

function emitLoginAndJoinLobby(socket, userId) {
  socket.emit('login', {
    users: Object.keys(lobbyUsers),
    games: Object.keys(users[userId].games),
    reconnectToken: users[userId].reconnectToken,
  });
  lobbyUsers[userId] = socket;

  // Send already-running games so the lobby sidebar is populated immediately.
  // Only send the lobby summary — never the full game object (contains truth FEN, moves, etc.).
  Object.values(activeGames).forEach((g) => {
    socket.emit('gameadd', {
      gameId: g.id,
      gameState: {
        id: g.id,
        users: g.users,
        moveCount: g.moveCount,
        startedAt: g.startedAt,
        maxTurns: g.settings?.matchSettings?.maxTurns ?? 20,
      },
    });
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
  const usernameOk =
    process.env.TEST_USERNAME_DISABLE === 'true'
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
  users[trimmedUserId] = {
    userId: trimmedUserId,
    games: {},
    reconnectToken: crypto.randomBytes(32).toString('hex'),
    socketId: socket.id,
  };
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
        lobbyUsers[otherUser].emit('updategames', {
          userId: otherUser,
          games: Object.keys(users[otherUser].games),
        });
      }
    }
  } catch (e) {
    console.error('Error after game cleanup: ' + e.message, e);
  }
}

function register(io, socket) {
  // One malformed packet must not take down every game on the server.
  // The wrapper swallows handler errors to keep the server up, so report them
  // to Sentry here or it would never see them. captureException is a no-op
  // when Sentry wasn't initialised (no SENTRY_DSN).
  const logHandlerError = (event, err) => {
    console.error(`[handler:${event}] ${socket.userId || socket.id}:`, err);
    Sentry.captureException(err, { tags: { socketEvent: event } });
  };
  const on = (event, handler) =>
    socket.on(event, (...args) => {
      try {
        const result = handler(...args);
        if (result && typeof result.then === 'function') {
          result.catch((err) => logHandlerError(event, err));
        }
      } catch (err) {
        logHandlerError(event, err);
      }
    });

  on('error', function (err) {
    console.error('!!! Caught error: ', err);
    persistToMongoDB('errors', { error: String(err), timestamp: new Date(), type: 'socket_error' });
  });

  on('disconnecting', function (_reason) {});

  // Has left rooms, and really disconnected
  on('disconnect', function (reason) {
    if (!socket.userId) return;
    let userId = socket.userId;
    // A reconnected socket already took over this session via rejoin.
    if (users[userId] && users[userId].socketId && users[userId].socketId !== socket.id) return;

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
    acceptedInvites.delete(userId);
    for (const [inviter, invitee] of acceptedInvites) {
      if (invitee === userId) acceptedInvites.delete(inviter);
    }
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
  on('login', function (msg) {
    const username = typeof msg === 'object' && msg !== null ? msg.username : msg;
    const token = typeof msg === 'object' && msg !== null ? msg.token : null;
    if (isRateLimited(socket, 'login', 30, 60000)) {
      socket.emit('loginfailure', { reason: 'Too many login attempts. Please wait.' });
      return;
    }
    doLogin(socket, username, token);
    // Login audit removed — part of MongoDB consolidation
  });

  // Re-bind a reconnected socket to an existing user session and game room.
  // Uses a separate event from 'login' so doLogin's duplicate-username guard doesn't
  // reject the reconnecting player who is already in users[].
  on('rejoin', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    const userId = typeof msg.userId === 'string' ? msg.userId.trim() : '';
    if (!userId) return;
    if (!users[userId]) return; // no server-side session to rejoin
    if (isRateLimited(socket, 'rejoin', 10, 60000)) return;
    // Possession of the token issued at login is the only proof of identity.
    if (typeof msg.token !== 'string') return;
    const expected = Buffer.from(users[userId].reconnectToken || '');
    const given = Buffer.from(msg.token);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return;
    socket.userId = userId;
    // This socket is now the session's owner; the old one's disconnect must not tear it down.
    users[userId].socketId = socket.id;
    if (lobbyUsers[userId]) lobbyUsers[userId] = socket;
    const activeGameId = Object.keys(users[userId].games || {}).find((gId) => activeGames[gId]);
    if (activeGameId) {
      socket.gameId = activeGameId;
      socket.join(activeGameId);
    }
  });

  // When user leaves game and joins the lobby
  on('lobby', function (userId) {
    if (!isId(userId)) return;
    if (isRateLimited(socket, 'lobby', 5, 60000)) return;
    if (userId !== socket.userId) {
      socket.emit('autherror', { event: 'lobby', message: 'userId mismatch' });
      return;
    }
    doLobbyRejoin(socket, userId);
  });

  // Event name kept for socket contract stability — fires when inviter receives accept from invitee.
  on('invite', function (opponentId) {
    if (!socket.userId || !isId(opponentId)) return;
    if (isRateLimited(socket, 'gamecreate_min', 10, 60000)) return; // 10/minute burst limit
    if (isRateLimited(socket, 'gamecreate_hr', 100, 3600000)) return; // 100/hour sustained limit
    // Prevent a user from inviting themselves — would create a game where white === black,
    // corrupting users[game.users.white/black] references (they resolve to the same object).
    if (opponentId === socket.userId) {
      socket.emit('autherror', { event: 'invite', message: 'cannot invite yourself' });
      return;
    }
    // Only start a game the opponent actually accepted.
    if (acceptedInvites.get(socket.userId) !== opponentId) return;
    acceptedInvites.delete(socket.userId);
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
    io.emit('gameadd', {
      gameId: game.id,
      gameState: {
        id: game.id,
        users: game.users,
        moveCount: game.moveCount,
        startedAt: game.startedAt,
      },
    });
  });

  on('sendinvite', function (invitee) {
    if (!isId(invitee)) return;
    if (isRateLimited(socket, 'sendinvite', 5, 60000)) return;
    if (!socket.userId) return;
    if (!lobbyUsers[invitee]) return;
    const inviters = pendingInvites[invitee] ?? [];
    if (!inviters.includes(socket.userId)) {
      pendingInvites[invitee] = [...inviters, socket.userId];
    }
    lobbyUsers[invitee].emit('invitereceived', {
      inviters: pendingInvites[invitee],
      source: 'manual',
    });
  });

  on('inviteaccepted', function (inviter) {
    if (!socket.userId || !isId(inviter)) return;
    const inviters = pendingInvites[socket.userId] ?? [];
    if (!inviters.includes(inviter)) return;
    // Remove all pending inviters for this user — game is starting
    delete pendingInvites[socket.userId];
    quickMatchQueue.delete(socket.userId);
    quickMatchQueue.delete(inviter);
    if (!lobbyUsers[inviter]) return;
    acceptedInvites.set(inviter, socket.userId);
    lobbyUsers[inviter].emit('inviteaccepted', socket.userId);
  });

  on('invitedenied', function (inviter) {
    if (!socket.userId || !isId(inviter)) return;
    const inviters = pendingInvites[socket.userId] ?? [];
    if (!inviters.includes(inviter)) return;
    pendingInvites[socket.userId] = inviters.filter((id) => id !== inviter);
    if (pendingInvites[socket.userId].length === 0) delete pendingInvites[socket.userId];
    quickMatchQueue.delete(socket.userId);
    // Notify Bob's own client so his pendingInviters state clears
    socket.emit('inviterescinded', {
      from: inviter,
      remaining: pendingInvites[socket.userId] ?? [],
    });
    if (!lobbyUsers[inviter]) return;
    lobbyUsers[inviter].emit('invitedenied', socket.userId);
  });

  // L-02: parameter was named 'inviter' but receives the invitee's userId; renamed to 'invitee'
  on('inviterescinded', function (invitee) {
    if (!socket.userId || !isId(invitee)) return;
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
    lobbyUsers[invitee].emit('inviterescinded', {
      from: socket.userId,
      remaining: pendingInvites[invitee] ?? [],
    });
  });

  on('quickmatch', function () {
    if (isRateLimited(socket, 'quickmatch', 5, 60000)) return;
    if (isRateLimited(socket, 'gamecreate_min', 10, 60000)) return; // 10/minute burst limit
    if (isRateLimited(socket, 'gamecreate_hr', 100, 3600000)) return; // 100/hour sustained limit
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
    setPlayerStatus(matched, 'available'); // matched player leaves queue

    const matchedSocket = lobbyUsers[matched];
    if (!matchedSocket) {
      quickMatchQueue.add(userId);
      socket.emit('quickmatchQueued');
      return;
    }

    pendingInvites[matched] = [userId];
    matchedSocket.emit('invitereceived', { inviters: [userId], source: 'quickmatch' });
  });

  on('lobbychat', function (emoji) {
    if (isRateLimited(socket, 'lobbychat', 10, 60000)) return;
    if (!socket.userId) return;
    const VALID_EMOJI = ['👍', '👎', '🤝', '😮', '♟', '⏳'];
    if (!VALID_EMOJI.includes(emoji)) return;
    const msg = { from: socket.userId, emoji, ts: Date.now() };
    Object.values(lobbyUsers).forEach((s) => s.emit('lobbychat', msg));
  });

  on('playvsbot', function (msg) {
    if (!socket.userId) return;
    if (msg && typeof msg === 'object') sanitize(msg);
    if (isRateLimited(socket, 'playvsbot', 3, 60000)) return;

    const VALID_DIFFICULTIES = ['random', 'minimax', 'stockfish', 'impcatcher'];
    let difficulty = VALID_DIFFICULTIES.includes(msg && msg.difficulty) ? msg.difficulty : 'random';
    if (difficulty === 'stockfish') {
      try {
        const { isStockfishAvailable } = require('../../dist/ai/stockfish');
        if (!isStockfishAvailable()) {
          difficulty = 'minimax';
          socket.emit('botDifficultyDowngraded', {
            requested: 'stockfish',
            actual: 'minimax',
            reason: 'Hard bot unavailable on this server.',
          });
        }
      } catch {
        difficulty = 'minimax';
        socket.emit('botDifficultyDowngraded', {
          requested: 'stockfish',
          actual: 'minimax',
          reason: 'Hard bot unavailable on this server.',
        });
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

  on('spectatorreact', function (msg) {
    if (isRateLimited(socket, 'spectatorreact', 10, 60000)) return;
    if (!socket.userId) return;
    if (!msg || typeof msg !== 'object') return;
    if (typeof msg.gameId !== 'string' || !activeGames[msg.gameId]) return;
    const VALID_EMOJI = ['😮', '👏', '🔥', '😬', '♟', '🤯'];
    if (!VALID_EMOJI.includes(msg.emoji)) return;
    const game = activeGames[msg.gameId];
    if (game.users.white === socket.userId || game.users.black === socket.userId) return;
    const payload = { from: socket.userId, emoji: msg.emoji, gameId: msg.gameId, ts: Date.now() };
    io.to(msg.gameId)
      .to('spectator:' + msg.gameId)
      .emit('spectatorreact', payload);
  });

  on('readyup', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    if (msg.userId !== socket.userId) {
      socket.emit('autherror', { event: 'readyup', message: 'userId mismatch' });
      console.warn(
        `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
      );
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
          io.to(msg.gameId).emit('clockSync', {
            gameId: msg.gameId,
            white: game.clock.white,
            black: game.clock.black,
          });
        }
      }
    }
    socket.to(msg.gameId).emit('readyup', msg);
  });

  // Fired by an opponent that clicked Resign
  on('resign', async function (msg) {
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
    console.log(util.format('%s resigned game %s', msg.userId, msg.gameId));
    socket.to(msg.gameId).emit('resign', { userId: msg.userId, gameId: msg.gameId });
    io.to('spectator:' + msg.gameId).emit('gameover', { gameId: msg.gameId, reason: 'resign' });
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

  on('quickchat', function (msg) {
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
    if (isRateLimited(socket, 'quickchat', 10, 60000)) return;
    const VALID_EMOJI = ['👍', '👎', '🤝', '😮', '♟', '⏳'];
    if (!VALID_EMOJI.includes(msg.emoji)) return;
    const out = { userId: msg.userId, gameId: msg.gameId, emoji: msg.emoji };
    socket.to(msg.gameId).emit('quickchat', out);
    io.to('spectator:' + msg.gameId).emit('quickchat', out);
  });

  on('tolobby', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    if (isRateLimited(socket, 'lobby', 5, 60000)) return;
    if (msg.userId !== socket.userId) {
      socket.emit('autherror', { event: 'tolobby', message: 'userId mismatch' });
      console.warn(
        `Auth violation: socket ${socket.id} claimed userId ${msg.userId}, bound to ${socket.userId}`
      );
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
  on('gameover', async function (msg) {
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
    // The client's gameover carries its truth board — never relay that to spectators.
    const reason =
      typeof msg.reason === 'string' && msg.reason.length <= 32 ? msg.reason : undefined;
    socket.to(msg.gameId).emit('gameover', { userId: msg.userId, gameId: msg.gameId, reason });
    io.to('spectator:' + msg.gameId).emit('gameover', { gameId: msg.gameId, reason });
    console.log(`Game over: ${msg.gameId} (${reason || 'no reason given'})`);

    if (game) {
      const endedAt = Date.now();
      // Validate vcMetrics shape — client-supplied, so type-check each field.
      // Stored as clientAsserted:true so instructors/analytics know the source.
      const rawVc = msg.vcMetrics;
      const isValidVcSide = (s) =>
        s &&
        typeof s === 'object' &&
        typeof s.won === 'boolean' &&
        (s.victoryCondition === null || typeof s.victoryCondition === 'string') &&
        (s.checksDelivered === undefined || typeof s.checksDelivered === 'number') &&
        (s.materialScore === undefined || typeof s.materialScore === 'number') &&
        (s.pieceCount === undefined || typeof s.pieceCount === 'number');
      const vcValid =
        rawVc &&
        typeof rawVc === 'object' &&
        isValidVcSide(rawVc.white) &&
        isValidVcSide(rawVc.black);
      const vcM = vcValid
        ? rawVc
        : {
            white: {
              victoryCondition: null,
              won: false,
              kingCaptured: false,
              checksDelivered: 0,
              materialScore: 0,
              pieceCount: 0,
            },
            black: {
              victoryCondition: null,
              won: false,
              kingCaptured: false,
              checksDelivered: 0,
              materialScore: 0,
              pieceCount: 0,
            },
          };
      const VALID_END_REASONS = new Set([
        'king_capture',
        'max_turns',
        'resign',
        'opponent_dropped',
        'unknown',
      ]);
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
        try {
          return replayAndValidate(gameMoves, CR);
        } catch {
          return null;
        }
      })();
      const fullRecord = {
        gameId: msg.gameId,
        players: game.users,
        settings: {
          maxTurns:
            game.settings && game.settings.matchSettings
              ? game.settings.matchSettings.maxTurns
              : null,
          maxBudget:
            game.settings && game.settings.matchSettings
              ? game.settings.matchSettings.maxBudget
              : null,
          pieceCapabilities: game.settings ? game.settings.pieceCapabilities : null,
        },
        initialFEN: game.initialFEN || null,
        vcAssignment: game.vcAssignment || null,
        vcMetrics: vcM,
        clientAsserted: _serverScores === null,
        serverScores: _serverScores,
        gameEndReason,
        context: game.isBotVsBot
          ? 'bot_vs_bot'
          : game.isBotGame
            ? 'human_vs_bot'
            : 'human_vs_human',
        botTier: _wt || _bt ? { white: _wt, black: _bt } : null,
        moves: gameMoves,
        pgn: buildPGN({
          players: game.users,
          vcMetrics: vcM,
          gameEndReason,
          startedAt: game.startedAt || endedAt,
          moves: gameMoves,
        }),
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
          const count = await mongoUtil.getDb().db().collection('games').countDocuments();
          if (count > 10000) {
            const oldest = await mongoUtil
              .getDb()
              .db()
              .collection('games')
              .find({}, { projection: { _id: 1 } })
              .sort({ createdAt: 1 })
              .limit(500)
              .toArray();
            await mongoUtil
              .getDb()
              .db()
              .collection('games')
              .deleteMany({ _id: { $in: oldest.map((d) => d._id) } });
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
  on('configupdate', function (msg) {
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
      socket.emit('autherror', {
        event: 'configupdate',
        message: 'not a participant in this game',
      });
      return;
    }
    if (JSON.stringify(msg).length > 10000) return;
    socket.to(msg.gameId).emit('configupdate', msg);
  });

  // A user submitted an admin configuration change
  on('adminupdate', function (msg) {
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
  on('settingsUpdate', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    const { userId, gameId, path, value } = msg;
    if (typeof path !== 'string') return;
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
      socket.emit('autherror', {
        event: 'settingsUpdate',
        message: 'not a participant in this game',
      });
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
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      const allowedKeys = Object.keys(DEFAULT_MATCH_SETTINGS);
      for (const k of Object.keys(value)) {
        if (!allowedKeys.includes(k)) {
          socket.emit('autherror', {
            event: 'settingsUpdate',
            message: 'invalid matchSettings value type',
          });
          return;
        }
      }
      if (
        'maxTurns' in value &&
        (typeof value.maxTurns !== 'number' ||
          !isFinite(value.maxTurns) ||
          value.maxTurns < 4 ||
          value.maxTurns > 60)
      ) {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      if (
        'maxBudget' in value &&
        (typeof value.maxBudget !== 'number' || !isFinite(value.maxBudget))
      ) {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      if ('fullFog' in value && typeof value.fullFog !== 'boolean') {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      if (
        'maxVCs' in value &&
        (typeof value.maxVCs !== 'number' ||
          !Number.isInteger(value.maxVCs) ||
          value.maxVCs < 1 ||
          value.maxVCs > 4)
      ) {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      if ('clockPreset' in value && !VALID_CLOCK_PRESETS.has(value.clockPreset)) {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid matchSettings value type',
        });
        return;
      }
      if (!settings.proposed) settings.proposed = { matchSettings: null, pieceCapabilities: null };
      settings.proposed.matchSettings = value;
    } else if (topKey === 'pieceCapabilities') {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        socket.emit('autherror', {
          event: 'settingsUpdate',
          message: 'invalid pieceCapabilities value',
        });
        return;
      }
      const VALID_PC_PIECES = new Set(['P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k']);
      const VALID_PC_FIELDS = new Set([
        'viewRange',
        'sightStrength',
        'jammingValue',
        'showThreatening',
        'showThreatened',
        'friction',
        'value',
      ]);
      for (const [piece, cap] of Object.entries(value)) {
        if (!VALID_PC_PIECES.has(piece)) {
          socket.emit('autherror', {
            event: 'settingsUpdate',
            message: 'invalid pieceCapabilities key',
          });
          return;
        }
        if (typeof cap !== 'object' || cap === null || Array.isArray(cap)) {
          socket.emit('autherror', {
            event: 'settingsUpdate',
            message: 'invalid pieceCapabilities value',
          });
          return;
        }
        for (const field of Object.keys(cap)) {
          if (!VALID_PC_FIELDS.has(field)) {
            socket.emit('autherror', {
              event: 'settingsUpdate',
              message: 'invalid pieceCapabilities field',
            });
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

    io.to(gameId).emit('settingsState', buildSettingsState(gameId, activeGames));
  });

  // A player indicated they accept all current settings.
  on('settingsReadyUp', function (msg) {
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
      socket.emit('autherror', {
        event: 'settingsReadyUp',
        message: 'not a participant in this game',
      });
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
    io.to(gameId).emit('settingsState', buildSettingsState(gameId, activeGames));
  });

  // A player resets one setting (path provided) or all settings (no path).
  on('settingsReset', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    const { userId, gameId, path } = msg;
    if (path !== undefined && typeof path !== 'string') return;
    if (userId !== socket.userId) {
      socket.emit('autherror', { event: 'settingsReset', message: 'userId mismatch' });
      return;
    }
    if (!activeGames[gameId]) return;

    const playerColor = getPlayerColor(gameId, userId);
    if (!playerColor) {
      socket.emit('autherror', {
        event: 'settingsReset',
        message: 'not a participant in this game',
      });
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

    io.to(gameId).emit('settingsState', buildSettingsState(gameId, activeGames));
  });

  // A player resolves a contested setting via "use theirs", "split", or "use standard".
  on('settingsResolve', function (msg) {
    if (!msg || typeof msg !== 'object') return;
    sanitize(msg);
    const { userId, gameId, path, action } = msg;
    if (userId !== socket.userId) {
      socket.emit('autherror', { event: 'settingsResolve', message: 'userId mismatch' });
      return;
    }
    if (!activeGames[gameId]) return;
    if (typeof path !== 'string' || !path || !action) return;

    const senderColor = getPlayerColor(gameId, userId);
    if (!senderColor) {
      socket.emit('autherror', {
        event: 'settingsResolve',
        message: 'not a participant in this game',
      });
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
      const opponentValue = settings.markValues[path] && settings.markValues[path][opponentColor];
      if (opponentValue === undefined) return;
      if (
        topKey === 'pieceCapabilities' &&
        (typeof opponentValue !== 'object' || opponentValue === null)
      ) {
        return;
      }
      resolvedValue = opponentValue;
    } else if (action === 'split') {
      const myValue = settings.markValues[path] && settings.markValues[path][senderColor];
      const theirValue = settings.markValues[path] && settings.markValues[path][opponentColor];
      if (myValue === undefined || theirValue === undefined) return;

      if (topKey === 'matchSettings') {
        const merged = Object.assign({}, settings.proposed.matchSettings || settings.matchSettings);
        const allKeys = new Set([...Object.keys(myValue), ...Object.keys(theirValue)]);
        allKeys.forEach((k) => {
          if (
            MATCH_SETTINGS_NUMERIC.has(k) &&
            myValue[k] !== undefined &&
            theirValue[k] !== undefined
          ) {
            merged[k] = Math.round((myValue[k] + theirValue[k]) / 2);
          }
        });
        resolvedValue = merged;
      } else if (topKey === 'pieceCapabilities') {
        const base = settings.proposed.pieceCapabilities || settings.pieceCapabilities || {};
        const merged = Object.assign({}, base);
        const allKeys = new Set([...Object.keys(myValue || {}), ...Object.keys(theirValue || {})]);
        allKeys.forEach((k) => {
          const mv = myValue[k];
          const tv = theirValue[k];
          if (typeof mv === 'number' && typeof tv === 'number')
            merged[k] = Math.round((mv + tv) / 2);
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

    io.to(gameId).emit('settingsState', buildSettingsState(gameId, activeGames));
  });

  // A user moves a piece
  on('move', function (msg) {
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
    // Anything that isn't 'pass' or a well-formed move object would skip
    // validation below and fall through to trusting the client's board.
    if (msg.move !== 'pass') {
      if (!msg.move || typeof msg.move !== 'object' || Array.isArray(msg.move)) return;
      if (!MOVE_SQUARE_RE.test(msg.move.from) || !MOVE_SQUARE_RE.test(msg.move.to)) return;
      if (msg.move.promotion !== undefined && !MOVE_PROMOTION_RE.test(msg.move.promotion)) return;
    }
    if (JSON.stringify(msg).length > 2000) return;
    const game = activeGames[msg.gameId];
    if (!game) return;
    // Authoritative turn check — currentTurn is server-maintained and never
    // derived from the client-supplied FEN active-side byte.
    if (game.currentTurn !== playerColor) {
      socket.emit('autherror', { event: 'move', message: 'not your turn' });
      return;
    }
    // Piece-color check — parse game.board to verify the piece at msg.move.from
    // belongs to the sender. Only runs when board is set and move has coordinates.
    if (game.board && msg.move !== 'pass') {
      const movingPiece = pieceAtSquare(game.board, msg.move.from);
      if (movingPiece !== null) {
        const pieceIsWhite = movingPiece === movingPiece.toUpperCase();
        if ((playerColor === 'white') !== pieceIsWhite) {
          socket.emit('autherror', { event: 'move', message: 'piece does not belong to you' });
          return;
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
        result = game.rules.move({
          from: msg.move.from,
          to: msg.move.to,
          promotion: msg.move.promotion,
        });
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
          const result = tempRules.move({
            from: msg.move.from,
            to: msg.move.to,
            promotion: msg.move.promotion,
          });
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
        io.to(msg.gameId).emit('clockSync', {
          gameId: msg.gameId,
          white: clk.white,
          black: clk.black,
        });
      }
      // Flip turn after every accepted move (including pass).
      activeGames[msg.gameId].currentTurn =
        activeGames[msg.gameId].currentTurn === 'white' ? 'black' : 'white';
      activeGames[msg.gameId].moveCount = (activeGames[msg.gameId].moveCount || 0) + 1;
      if (msg.move && msg.move !== 'pass' && typeof msg.move === 'object') {
        activeGames[msg.gameId].moves = activeGames[msg.gameId].moves || [];
        const moveEntry = {
          from: msg.move.from,
          to: msg.move.to,
          san: msg.move.san,
          t: Date.now(),
        };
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
        runBotGame(io, msg.gameId, socket);
      }
    }
  });

  on('comparescores', function (msg) {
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
      socket.emit('autherror', {
        event: 'comparescores',
        message: 'not a participant in this game',
      });
      return;
    }
    socket.to(msg.gameId).emit('comparescores', {
      userId: msg.userId,
      gameId: msg.gameId,
      pColor: isColor(msg.pColor) ? msg.pColor : undefined,
      scores: pickScores(msg.scores),
    });
  });

  // Client reports clock expired for the given color. Server validates and ends the game.
  on('flag', async function (msg) {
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
    io.to(msg.gameId).emit('gameover', {
      userId: msg.userId,
      gameId: msg.gameId,
      reason: 'flag',
      winner,
    });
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

  on('sendscores', function (msg) {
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
            socket.emit('autherror', {
              event: 'sendscores',
              message: 'score mismatch',
              mismatches,
            });
            return;
          }
        } catch (e) {
          console.warn('[scoreReplay] replay error:', e.message);
        }
      } else {
        console.warn(
          '[scoreReplay] rules engine unavailable — score validation skipped for game',
          msg.gameId
        );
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

    // FEN fields are dropped: the opponent already has the truth board from moves,
    // and relaying actualFEN would expose the sender's full position.
    socket.to(msg.gameId).emit('sendscores', {
      userId: msg.userId,
      gameId: msg.gameId,
      pColor: isColor(msg.pColor) ? msg.pColor : undefined,
      scores: pickScores(msg.scores),
    });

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
  on('spectatorJoin', function (msg) {
    if (isRateLimited(socket, 'spectatorJoin', 10, 60000)) return;
    const gameId = msg && msg.gameId;
    if (gameId) {
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!UUID_RE.test(gameId)) return;

      const game = activeGames[gameId];
      if (game) {
        // Always: block a player from spectating their own game by username.
        if (
          socket.userId &&
          (socket.userId === game.users.white || socket.userId === game.users.black)
        ) {
          socket.emit('autherror', {
            event: 'spectatorJoin',
            message: 'cannot spectate your own game',
          });
          return;
        }
        // Opt-in: block same-IP spectating with SPECTATOR_FINGERPRINT_CHECK=true.
        // Off by default because a classroom behind one NAT shares an IP, and the
        // check would stop every classmate from spectating anyone.
        if (process.env.SPECTATOR_FINGERPRINT_CHECK === 'true' && game.playerFingerprints) {
          const ip = buildPlayerFingerprint(socket);
          if (matchesAnyPlayerFingerprint(ip, game.playerFingerprints)) {
            socket.emit('autherror', {
              event: 'spectatorJoin',
              message: 'cannot spectate your own game',
            });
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
  on('spectatorLeave', function (msg) {
    const gameId = msg && msg.gameId;
    if (isId(gameId)) {
      socket.leave('spectator:' + gameId);
    }
  });

  on('kingcapture', function (msg) {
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
          socket.emit('autherror', {
            event: 'kingcapture',
            message: 'opponent king still present',
          });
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
    socket.to(msg.gameId).emit('kingcapture', {
      userId: msg.userId,
      gameId: msg.gameId,
      pColor: playerColor,
      conditions: pickScores({ Conditions: msg.conditions }).Conditions,
    });
    console.log(`kingcapture: ${msg.userId} in ${msg.gameId}`);
  });
}

module.exports = { register };
