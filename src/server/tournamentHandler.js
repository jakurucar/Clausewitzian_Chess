'use strict';

const crypto = require('crypto');
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const mongoUtil = require('../../database/mongo');
const { persistToMongoDB, getRequestIp, DEFAULT_MATCH_SETTINGS } = require('./utils');
const { isKeyRateLimited } = require('./state');
const { runBotVsBotGame } = require('./botRunner');

const VALID_DIFFICULTIES = new Set(['random', 'minimax', 'stockfish']);

// The leaderboard runs ~6 aggregations plus a full tournaments scan per call.
let leaderboardCache = { at: 0, body: null };

function registerRoutes(app) {
  // 120 requests/minute per IP: roomy for a classroom sharing one NAT,
  // tight enough that a loop can't pin the database.
  app.use('/api', (req, res, next) => {
    if (isKeyRateLimited(`ip:${getRequestIp(req)}:api`, 120, 60000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    next();
  });

  // GET /api/game/:id — look up a completed game by its ID
  app.get('/api/game/:id', async (req, res) => {
    const { id } = req.params;
    // Alphanumeric + hyphens only, max 64 chars — prevents NoSQL injection
    if (!/^[a-zA-Z0-9-]{1,64}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid game ID' });
    }
    try {
      const doc = await mongoUtil.getDb().db().collection('games').findOne({ gameId: id });
      if (!doc) return res.status(404).json({ error: 'Game not found' });
      const {
        gameId,
        players,
        moves,
        initialFEN,
        finalFEN,
        pgn,
        settings,
        gameEndReason,
        startedAt,
        endedAt,
      } = doc;
      res.json({
        gameId,
        players,
        moves,
        initialFEN,
        finalFEN,
        pgn,
        settings,
        gameEndReason,
        startedAt,
        endedAt,
      });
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
        const doc = await mongoUtil.getDb().db().collection('games').findOne({ gameId: id });
        if (!doc) return res.status(404).json({ error: 'Game not found' });
        const {
          gameId,
          players,
          moves,
          initialFEN,
          finalFEN,
          pgn,
          settings,
          gameEndReason,
          startedAt,
          endedAt,
        } = doc;
        return res.json({
          gameId,
          players,
          moves,
          initialFEN,
          finalFEN,
          pgn,
          settings,
          gameEndReason,
          startedAt,
          endedAt,
        });
      } catch (err) {
        console.error('[api/leaderboard] single-game query error:', err.message);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    const cacheMs = Number(process.env.LEADERBOARD_CACHE_MS ?? 30000);
    if (leaderboardCache.body && Date.now() - leaderboardCache.at < cacheMs) {
      return res.json(leaderboardCache.body);
    }

    try {
      const gamesCol = mongoUtil.getDb().db().collection('games');

      // --- topPlayers: aggregate per-side then merge in Node ---
      const [whiteStats, blackStats] = await Promise.all([
        gamesCol
          .aggregate([
            { $match: { 'players.white': { $ne: null } } },
            {
              $group: {
                _id: '$players.white',
                wins: { $sum: { $cond: [{ $eq: ['$vcMetrics.white.won', true] }, 1, 0] } },
                losses: { $sum: { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 1, 0] } },
                draws: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ['$vcMetrics.white.won', true] },
                          { $ne: ['$vcMetrics.black.won', true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                total: { $sum: 1 },
              },
            },
          ])
          .toArray(),
        gamesCol
          .aggregate([
            { $match: { 'players.black': { $ne: null } } },
            {
              $group: {
                _id: '$players.black',
                wins: { $sum: { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 1, 0] } },
                losses: { $sum: { $cond: [{ $eq: ['$vcMetrics.white.won', true] }, 1, 0] } },
                draws: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ['$vcMetrics.white.won', true] },
                          { $ne: ['$vcMetrics.black.won', true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                total: { $sum: 1 },
              },
            },
          ])
          .toArray(),
      ]);
      const playerMap = {};
      for (const d of [...whiteStats, ...blackStats]) {
        if (!d._id) continue;
        if (!playerMap[d._id])
          playerMap[d._id] = { player: d._id, wins: 0, losses: 0, draws: 0, total: 0 };
        playerMap[d._id].wins += d.wins;
        playerMap[d._id].losses += d.losses;
        playerMap[d._id].draws += d.draws;
        playerMap[d._id].total += d.total;
      }
      const topPlayers = Object.values(playerMap)
        .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
        .slice(0, 10);

      // --- vcDistribution ---
      const vcDistribution = await gamesCol
        .aggregate([
          {
            $addFields: {
              _winnerVC: {
                $cond: [
                  { $eq: ['$vcMetrics.white.won', true] },
                  '$vcMetrics.white.victoryCondition',
                  {
                    $cond: [
                      { $eq: ['$vcMetrics.black.won', true] },
                      '$vcMetrics.black.victoryCondition',
                      null,
                    ],
                  },
                ],
              },
            },
          },
          { $match: { _winnerVC: { $ne: null } } },
          { $group: { _id: '$_winnerVC', count: { $sum: 1 } } },
          { $project: { condition: '$_id', count: 1, _id: 0 } },
          { $sort: { count: -1 } },
          { $limit: 20 },
        ])
        .toArray();

      // --- humanVsAi ---
      const hvaRaw = await gamesCol
        .aggregate([
          {
            $match: {
              $or: [
                { 'players.white': { $regex: /^bot-/ } },
                { 'players.black': { $regex: /^bot-/ } },
              ],
            },
          },
          {
            $addFields: {
              _whiteIsBot: {
                $regexMatch: { input: { $ifNull: ['$players.white', ''] }, regex: /^bot-/ },
              },
              _blackIsBot: {
                $regexMatch: { input: { $ifNull: ['$players.black', ''] }, regex: /^bot-/ },
              },
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              aiWins: {
                $sum: {
                  $cond: [
                    {
                      $or: [
                        { $and: ['$_whiteIsBot', { $eq: ['$vcMetrics.white.won', true] }] },
                        { $and: ['$_blackIsBot', { $eq: ['$vcMetrics.black.won', true] }] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              humanWins: {
                $sum: {
                  $cond: [
                    {
                      $or: [
                        {
                          $and: [
                            { $not: ['$_whiteIsBot'] },
                            { $eq: ['$vcMetrics.white.won', true] },
                          ],
                        },
                        {
                          $and: [
                            { $not: ['$_blackIsBot'] },
                            { $eq: ['$vcMetrics.black.won', true] },
                          ],
                        },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              draws: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$vcMetrics.white.won', true] },
                        { $ne: ['$vcMetrics.black.won', true] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $project: { _id: 0, humanWins: 1, aiWins: 1, draws: 1, total: 1 } },
        ])
        .toArray();
      const humanVsAi = hvaRaw[0] || { humanWins: 0, aiWins: 0, draws: 0, total: 0 };

      // --- fastestWins ---
      const fastestWins = await gamesCol
        .aggregate([
          {
            $match: {
              duration: { $exists: true },
              $or: [{ 'vcMetrics.white.won': true }, { 'vcMetrics.black.won': true }],
            },
          },
          { $sort: { duration: 1 } },
          { $limit: 5 },
          {
            $addFields: {
              _winner: {
                $cond: [
                  { $eq: ['$vcMetrics.white.won', true] },
                  '$players.white',
                  '$players.black',
                ],
              },
            },
          },
          { $project: { gameId: 1, winner: '$_winner', duration: 1, _id: 0 } },
        ])
        .toArray();

      // --- recentGames ---
      const recentGames = await gamesCol
        .aggregate([
          { $sort: { endedAt: -1 } },
          { $limit: 10 },
          {
            $project: {
              gameId: 1,
              white: '$players.white',
              black: '$players.black',
              winner: {
                $cond: [
                  { $eq: ['$vcMetrics.white.won', true] },
                  'white',
                  { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, 'black', 'draw'] },
                ],
              },
              winnerName: {
                $cond: [
                  { $eq: ['$vcMetrics.white.won', true] },
                  '$players.white',
                  { $cond: [{ $eq: ['$vcMetrics.black.won', true] }, '$players.black', null] },
                ],
              },
              duration: { $ifNull: ['$duration', null] },
              endedAt: { $ifNull: ['$endedAt', null] },
              _id: 0,
            },
          },
        ])
        .toArray();

      // --- botLeaderboard: ELO + win/loss/draw counts from tournament history ---
      // ELO is computed by replaying all tournament results in chronological order.
      // Initial rating: 1000 for all bots. K-factor: 32.
      // This gives transitivity — a new bot can be compared to others it hasn't
      // directly played via shared opponents (important for custom bot submissions).
      const tournaments = await mongoUtil
        .getDb()
        .db()
        .collection('tournaments')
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
        for (const r of t.results || []) {
          if (!r.white || !r.black || r.winner === null) continue;
          const wElo = getElo(r.white);
          const bElo = getElo(r.black);
          const expectedW = 1 / (1 + Math.pow(10, (bElo - wElo) / 400));
          const expectedB = 1 - expectedW;
          let scoreW, scoreB;
          if (r.winner === 'white') {
            scoreW = 1;
            scoreB = 0;
            getRecord(r.white).wins++;
            getRecord(r.black).losses++;
          } else if (r.winner === 'black') {
            scoreW = 0;
            scoreB = 1;
            getRecord(r.black).wins++;
            getRecord(r.white).losses++;
          } else {
            scoreW = 0.5;
            scoreB = 0.5;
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

      const body = {
        topPlayers,
        vcDistribution,
        humanVsAi,
        fastestWins,
        recentGames,
        botLeaderboard,
      };
      leaderboardCache = { at: Date.now(), body };
      res.json(body);
    } catch (err) {
      console.error('[api/leaderboard] query error:', err.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /admin/tournament/start — run a round-robin bot tournament synchronously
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
    const expected = crypto
      .createHmac('sha256', process.env.TOURNAMENT_SECRET)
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
        return res.status(400).json({
          error: `Invalid difficulty: ${bot && bot.difficulty}. Must be one of: random, minimax, stockfish`,
        });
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
          const result = await runBotVsBotGame(gameId, whiteDiff, blackDiff, {
            matchSettings: { ...DEFAULT_MATCH_SETTINGS },
            ...settings,
          });
          results.push({
            gameId: result.gameId,
            white: whiteDiff,
            black: blackDiff,
            winner: result.winner,
            endReason: result.endReason,
            duration: result.duration,
          });
        } catch (err) {
          console.error(
            `[tournament] runBotVsBotGame failed (${whiteDiff} vs ${blackDiff} game ${g + 1}):`,
            err.message
          );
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
      const docs = await mongoUtil
        .getDb()
        .db()
        .collection('tournaments')
        .find({}, { projection: { results: 0 } })
        .sort({ completedAt: -1 })
        .limit(10)
        .toArray();
      // gameCount is not stored as a top-level field — re-derive from config
      const out = docs.map((doc) => ({
        tournamentId: doc.tournamentId,
        startedAt: doc.startedAt,
        completedAt: doc.completedAt,
        standings: doc.standings,
        gameCount: doc.config
          ? doc.config.bots
            ? doc.config.bots.length * (doc.config.bots.length - 1) * doc.config.gamesPerMatchup
            : 0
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
      const doc = await mongoUtil
        .getDb()
        .db()
        .collection('tournaments')
        .findOne({ tournamentId: id });
      if (!doc) return res.status(404).json({ error: 'Tournament not found' });
      res.json(doc);
    } catch (err) {
      console.error('[api/tournament/:id] query error:', err.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}

module.exports = { registerRoutes };
