'use strict';
/**
 * Pure helpers and I/O helpers with no mutable state dependency.
 * Functions that read shared state (e.g. buildSettingsState) accept the
 * relevant state object as an explicit argument.
 */

const util = require('util');
const { v4: uuidv4 } = require('uuid');
const mongoUtil = require('../../database/mongo');
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const BOT_NAMES = [
  'Archimedes',
  'Bismarck',
  'Clausewitz',
  'Descartes',
  'Euclid',
  'Fibonacci',
  'Gauss',
  'Hobbes',
  'Ike',
  'Jomini',
];

const BOT_START_FEN_BLACK = 'rnbqkbnr/pppppppp/8/8/8/8/8/8 b - - 0 1';
const BOT_START_FEN_WHITE = '8/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1';

const DEFAULT_MATCH_SETTINGS = {
  maxTurns: 20,
  maxBudget: 42,
  fullFog: false,
  maxVCs: 1,
  clockPreset: 'untimed',
};

const MATCH_SETTINGS_NUMERIC = new Set(['maxTurns', 'maxBudget', 'maxVCs']);

const VALID_CLOCK_PRESETS = new Set(['untimed', 'bullet', 'blitz', 'rapid', 'classical']);

const CLOCK_PRESET_MS = {
  bullet: { time: 3 * 60 * 1000, increment: 0 },
  blitz: { time: 5 * 60 * 1000, increment: 0 },
  rapid: { time: 10 * 60 * 1000, increment: 0 },
  classical: { time: 15 * 60 * 1000, increment: 10 * 1000 },
};

let _clausewitzianRulesClass = null;

function sanitize(msg) {
  if (!msg || typeof msg !== 'object') return msg;
  for (const key of Object.keys(msg)) {
    if (PROTO_KEYS.has(key)) delete msg[key];
  }
  return msg;
}

async function persistToMongoDB(col, msg) {
  try {
    await mongoUtil.getDb().db().collection(col).insertOne(msg);
  } catch (err) {
    console.error(util.format('Error inserting into %s', col), err);
  }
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
    const san = typeof m === 'string' ? m : m.san || `${m.from}${m.to}`;
    if (i % 2 === 0) moveText += `${moveNum}. `;
    moveText += `${san} `;
    if (i % 2 === 1) moveNum++;
  });

  return `${header}\n\n${moveText.trim()}`;
}

let warnedMissingIpHeader = false;

function resolveClientIp(address, headers) {
  // A single-value header set by the edge (e.g. Cloudflare's cf-connecting-ip on
  // Render) beats parsing X-Forwarded-For, whose hop count Render doesn't document.
  const ipHeader = process.env.CLIENT_IP_HEADER;
  if (ipHeader) {
    const value = headers[ipHeader.toLowerCase()];
    if (typeof value === 'string' && value) return value.trim();
    if (!warnedMissingIpHeader) {
      warnedMissingIpHeader = true;
      console.warn(
        `[ip] ${ipHeader} missing on a request — falling back; rate limits may be shared`
      );
    }
  }
  const forwardedFor = headers['x-forwarded-for'];
  if (process.env.TRUST_PROXY === 'true' && typeof forwardedFor === 'string' && forwardedFor) {
    // Rightmost entry is the one our proxy appended; everything left of it is client-controlled.
    return forwardedFor.split(',').at(-1).trim();
  }
  return address;
}

function getClientIp(socket) {
  return resolveClientIp(socket.handshake.address, socket.handshake.headers);
}

function getRequestIp(req) {
  return resolveClientIp(req.socket.remoteAddress, req.headers);
}

function buildPlayerFingerprint(socket) {
  return getClientIp(socket);
}

function isValidFenString(value) {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > 100) return false;
  const parts = value.split(' ');
  if (parts.length < 2) return false;
  const ranks = parts[0].split('/');
  if (ranks.length !== 8) return false;
  for (const rank of ranks) {
    if (!/^[1-8pPnNbBrRqQkK]+$/.test(rank)) return false;
    const squares = rank
      .split('')
      .reduce((sum, c) => sum + (/[1-8]/.test(c) ? parseInt(c, 10) : 1), 0);
    if (squares !== 8) return false;
  }
  if (!/^[wb]$/.test(parts[1])) return false;
  return true;
}

// Returns the piece character at a square (e.g. 'P', 'k') from a FEN board string,
// or null if the square is empty or the FEN/square is malformed.
function pieceAtSquare(fen, square) {
  if (!fen || !square) return null;
  const file = square.charCodeAt(0) - 97;
  const rank = 8 - parseInt(square[1], 10);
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

// Relays forward only these score fields, so a client can't push arbitrary
// payloads (or its own board) through to the opponent and spectators.
function pickScores(scores) {
  if (!scores || typeof scores !== 'object') return {};
  const out = {};
  for (const k of ['KINGCAPTURE', 'THREECHECK', 'MATERIAL', 'PIECES']) {
    const v = scores[k];
    if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  const isName = (s) => typeof s === 'string' && s.length <= 40;
  if (Array.isArray(scores.Conditions)) {
    out.Conditions = scores.Conditions.filter(isName).slice(0, 8);
  }
  if (isName(scores.Condition)) out.Condition = scores.Condition;
  return out;
}

function isColor(value) {
  return value === 'white' || value === 'black';
}

function isId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}

function generateGameId() {
  return uuidv4();
}

function randomBotName() {
  return BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
}

// Builds and returns the settingsState broadcast payload for a game.
// activeGames is passed explicitly to avoid a state.js dependency.
function buildSettingsState(gameId, activeGames) {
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

function getClausewitzianRules() {
  if (!_clausewitzianRulesClass) {
    try {
      _clausewitzianRulesClass = require('../../dist/lib/clausewitzian-rules').ClausewitzianRules;
    } catch (e) {
      console.warn(
        '[scoreReplay] dist/lib/clausewitzian-rules not available — score validation skipped:',
        e.message
      );
    }
  }
  return _clausewitzianRulesClass;
}

module.exports = {
  sanitize,
  persistToMongoDB,
  buildPGN,
  getClientIp,
  getRequestIp,
  buildPlayerFingerprint,
  isValidFenString,
  pieceAtSquare,
  pickScores,
  isColor,
  isId,
  generateGameId,
  randomBotName,
  BOT_START_FEN_BLACK,
  BOT_START_FEN_WHITE,
  DEFAULT_MATCH_SETTINGS,
  MATCH_SETTINGS_NUMERIC,
  VALID_CLOCK_PRESETS,
  CLOCK_PRESET_MS,
  buildSettingsState,
  getClausewitzianRules,
};
