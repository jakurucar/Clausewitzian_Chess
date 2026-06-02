'use strict';

const { v4: uuidv4 } = require('uuid');
const { activeGames, botGames, users } = require('./state');
const {
    getClausewitzianRules, buildPGN, persistToMongoDB,
    randomBotName, DEFAULT_MATCH_SETTINGS,
} = require('./utils');

function runBotGame(io, gameId, humanSocket) {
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

        const actualFEN = game.board || new CR().fen();

        let evalRules;
        try {
            const { getVisibleFEN } = require('../../dist/game/fog');
            const pieceCapabilities = game.settings && game.settings.pieceCapabilities;
            const visibleFEN = getVisibleFEN(actualFEN, botGame.color, pieceCapabilities);
            evalRules = new CR(visibleFEN);
        } catch (e) {
            console.warn('[bot] getVisibleFEN failed, using full board:', e.message);
            evalRules = new CR(actualFEN);
        }

        let botMove;
        try {
            const { getBotMove } = require('../../dist/ai/index');
            botMove = await getBotMove(gameId, evalRules, botGame.color, botGame.difficulty);
        } catch (e) {
            console.warn('[bot] getBotMove failed:', e.message);
            return;
        }

        if (!game || !activeGames[gameId]) return; // game ended while bot was thinking

        if (botMove === 'pass') {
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

    const { getBotMove } = require('../../dist/ai/index');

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
                const { getVisibleFEN } = require('../../dist/game/fog');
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

module.exports = { runBotGame, runBotVsBotGame };
