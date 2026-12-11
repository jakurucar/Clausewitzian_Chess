'use strict';
/**
 * All mutable in-memory state + state-mutating helpers.
 *
 * Node.js CJS module identity guarantees that every require() of this file
 * gets the SAME object references, so mutations in one module are immediately
 * visible to all others without any explicit passing.
 */
const { getClientIp } = require('./utils');

// Null-prototype objects: these are keyed by client-supplied strings, so a key
// like '__proto__' must be an ordinary key, not a handle on Object.prototype.
const users = Object.create(null);
const lobbyUsers = Object.create(null);
const activeGames = Object.create(null);
const botGames = Object.create(null);
const pendingInvites = Object.create(null);
const quickMatchQueue = new Set();
const playerStatus = Object.create(null);
// inviter userId → invitee userId, recorded when the invitee accepts.
const acceptedInvites = new Map();
const _ipRateLimits = new Map();
const _ipConnectionCounts = new Map();

// Periodic cleanup of stale rate-limit history.
setInterval(
  () => {
    const now = Date.now();
    const LONGEST_WINDOW = 3600000;
    for (const [k, timestamps] of _ipRateLimits) {
      if (timestamps.every((t) => now - t >= LONGEST_WINDOW)) _ipRateLimits.delete(k);
    }
  },
  5 * 60 * 1000
).unref();

function setPlayerStatus(userId, status) {
  if (!userId) return;
  if (status === null) delete playerStatus[userId];
  else playerStatus[userId] = status;
  const statusSnapshot = { ...playerStatus };
  Object.values(lobbyUsers).forEach((s) => s.emit('playerstatus', statusSnapshot));
}

function isRateLimited(socket, key, maxCalls, windowMs) {
  // Per student once logged in — a classroom shares one IP behind its NAT.
  const who = socket.userId ? `u:${socket.userId}` : `ip:${getClientIp(socket)}`;
  return isKeyRateLimited(`${who}:${key}`, maxCalls, windowMs);
}

function isKeyRateLimited(mapKey, maxCalls, windowMs) {
  if (process.env.TEST_RATE_LIMIT_DISABLE === 'true') return false;
  const now = Date.now();
  const history = (_ipRateLimits.get(mapKey) || []).filter((t) => now - t < windowMs);
  history.push(now);
  _ipRateLimits.set(mapKey, history);
  return history.length > maxCalls;
}

function getPlayerColor(gameId, userId) {
  const game = activeGames[gameId];
  if (!game) return null;
  if (game.users.white === userId) return 'white';
  if (game.users.black === userId) return 'black';
  return null;
}

function deleteActiveAndUserGamesSafely(gameId) {
  if (!gameId) return;
  if (!activeGames[gameId]) return;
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

module.exports = {
  users,
  lobbyUsers,
  activeGames,
  botGames,
  pendingInvites,
  acceptedInvites,
  quickMatchQueue,
  playerStatus,
  _ipRateLimits,
  _ipConnectionCounts,
  setPlayerStatus,
  isRateLimited,
  isKeyRateLimited,
  getPlayerColor,
  deleteActiveAndUserGamesSafely,
};
