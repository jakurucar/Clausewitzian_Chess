'use strict';
/**
 * All mutable in-memory state + state-mutating helpers.
 *
 * Node.js CJS module identity guarantees that every require() of this file
 * gets the SAME object references, so mutations in one module are immediately
 * visible to all others without any explicit passing.
 */

const users = {};
const lobbyUsers = {};
const activeGames = {};
const botGames = {};
const pendingInvites = {};
const quickMatchQueue = new Set();
const playerStatus = {};
const _ipRateLimits = new Map();
const _ipConnectionCounts = new Map();

// Periodic cleanup of stale rate-limit history.
setInterval(() => {
    const now = Date.now();
    const LONGEST_WINDOW = 3600000;
    for (const [k, timestamps] of _ipRateLimits) {
        if (timestamps.every((t) => now - t >= LONGEST_WINDOW)) _ipRateLimits.delete(k);
    }
}, 5 * 60 * 1000).unref();

// Private copy of getClientIp used only by isRateLimited.
// Will import from utils.js once Phase 2 extracts that module.
function _getClientIp(socket) {
    if (process.env.TRUST_PROXY === 'true') {
        const xff = socket.handshake.headers['x-forwarded-for'];
        if (xff) return xff.split(',')[0].trim();
    }
    return socket.handshake.address;
}

function setPlayerStatus(userId, status) {
    if (!userId) return;
    if (status === null) delete playerStatus[userId];
    else playerStatus[userId] = status;
    const statusSnapshot = { ...playerStatus };
    Object.values(lobbyUsers).forEach((s) => s.emit('playerstatus', statusSnapshot));
}

function isRateLimited(socket, key, maxCalls, windowMs) {
    if (process.env.TEST_RATE_LIMIT_DISABLE === 'true') return false;
    const now = Date.now();
    const mapKey = `${_getClientIp(socket)}:${key}`;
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
    try { delete users[activeGames[gameId].users.white].games[gameId]; }
    catch (e) { console.warn('Game/user no longer exists to delete'); }
    try { delete users[activeGames[gameId].users.black].games[gameId]; }
    catch (e) { console.warn('Game/user no longer exists to delete'); }
    try {
        if (activeGames[gameId]) activeGames[gameId].rules = null;
        delete activeGames[gameId];
    } catch (e) { console.warn('Game/user no longer exists to delete'); }
}

module.exports = {
    users,
    lobbyUsers,
    activeGames,
    botGames,
    pendingInvites,
    quickMatchQueue,
    playerStatus,
    _ipRateLimits,
    _ipConnectionCounts,
    setPlayerStatus,
    isRateLimited,
    getPlayerColor,
    deleteActiveAndUserGamesSafely,
};
