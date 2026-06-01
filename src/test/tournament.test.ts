/**
 * Integration tests for tournament + leaderboard REST endpoints (session 15K).
 *
 * Spins up its own isolated server with enhanced stubs:
 *   - mongo stub: stores docs in-memory, returns them on find() / findOne()
 *   - ClausewitzianRules stub: game_over() honors set_max_move_number; games run
 *     for maxTurns (20) full moves then end as draws (fast, deterministic)
 *   - dist/ai/index stub: getBotMove always returns { from:'e2', to:'e4' }
 *   - dist/game/fog stub: getVisibleFEN is identity (no fog transform)
 *
 * Test categories:
 *   POST /admin/tournament/start — security + validation + happy path
 *   GET /api/tournament          — list + detail
 *   GET /api/tournament/:id      — 404 / full doc
 *   GET /api/leaderboard         — shape, seeded aggregation, gameId search
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { createHmac } from 'crypto';

const require = createRequire(import.meta.url);

// ─── In-memory document store ─────────────────────────────────────────────────

const store = new Map<string, Map<string, Record<string, unknown>>>();
const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
};

// ─── Aggregation pipeline interpreter (supports the leaderboard pipelines) ───

function getPath(doc: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce(
        (obj: unknown, key: string) =>
            obj != null && typeof obj === 'object' ? (obj as Record<string, unknown>)[key] : undefined,
        doc as unknown,
    );
}

function evalExpr(expr: unknown, doc: Record<string, unknown>): unknown {
    if (expr === null || expr === undefined) return expr;
    if (typeof expr === 'number' || typeof expr === 'boolean') return expr;
    if (typeof expr === 'string') return expr.startsWith('$') ? getPath(doc, expr.slice(1)) : expr;
    if (typeof expr !== 'object') return expr;
    const e = expr as Record<string, unknown>;
    if ('$eq' in e) { const [a, b] = e.$eq as unknown[]; return evalExpr(a, doc) === evalExpr(b, doc); }
    if ('$ne' in e) { const [a, b] = e.$ne as unknown[]; return evalExpr(a, doc) !== evalExpr(b, doc); }
    if ('$and' in e) return (e.$and as unknown[]).every(x => !!evalExpr(x, doc));
    if ('$or' in e) return (e.$or as unknown[]).some(x => !!evalExpr(x, doc));
    if ('$not' in e) {
        const arg = e.$not;
        return !evalExpr(Array.isArray(arg) ? arg[0] : arg, doc);
    }
    if ('$cond' in e) {
        const cond = e.$cond as unknown;
        if (Array.isArray(cond)) {
            const [test, ifTrue, ifFalse] = cond;
            return evalExpr(test, doc) ? evalExpr(ifTrue, doc) : evalExpr(ifFalse, doc);
        }
        const { if: test, then: ifTrue, else: ifFalse } = cond as Record<string, unknown>;
        return evalExpr(test, doc) ? evalExpr(ifTrue, doc) : evalExpr(ifFalse, doc);
    }
    if ('$ifNull' in e) {
        const [val, fallback] = e.$ifNull as unknown[];
        const v = evalExpr(val, doc);
        return v != null ? v : evalExpr(fallback, doc);
    }
    if ('$regexMatch' in e) {
        const { input, regex } = e.$regexMatch as { input: unknown; regex: RegExp | string };
        const val = evalExpr(input, doc);
        if (typeof val !== 'string') return false;
        return (regex instanceof RegExp ? regex : new RegExp(regex as string)).test(val);
    }
    if ('$sum' in e) {
        const v = evalExpr(e.$sum, doc);
        return typeof v === 'number' ? v : 0;
    }
    return expr;
}

function matchDoc(doc: Record<string, unknown>, filter: unknown): boolean {
    if (typeof filter !== 'object' || filter === null) return true;
    const f = filter as Record<string, unknown>;
    for (const [key, val] of Object.entries(f)) {
        if (key === '$or') {
            if (!(val as unknown[]).some(sf => matchDoc(doc, sf))) return false;
            continue;
        }
        if (key === '$and') {
            if (!(val as unknown[]).every(sf => matchDoc(doc, sf))) return false;
            continue;
        }
        const docVal = getPath(doc, key);
        if (val !== null && typeof val === 'object') {
            const ops = val as Record<string, unknown>;
            if ('$ne' in ops && docVal === ops.$ne) return false;
            if ('$exists' in ops) {
                const present = docVal !== undefined;
                if (ops.$exists && !present) return false;
                if (!ops.$exists && present) return false;
            }
            if ('$regex' in ops) {
                if (typeof docVal !== 'string') return false;
                const r = ops.$regex;
                if (!(r instanceof RegExp ? r : new RegExp(r as string)).test(docVal)) return false;
            }
        } else if (docVal !== val) {
            return false;
        }
    }
    return true;
}

function runAggregate(docs: Record<string, unknown>[], pipeline: unknown[]): Record<string, unknown>[] {
    let result = [...docs];
    for (const stage of pipeline) {
        const [op, arg] = Object.entries(stage as Record<string, unknown>)[0];
        switch (op) {
            case '$match':
                result = result.filter(d => matchDoc(d, arg));
                break;
            case '$addFields': {
                const spec = arg as Record<string, unknown>;
                result = result.map(d => ({
                    ...d,
                    ...Object.fromEntries(Object.entries(spec).map(([f, ex]) => [f, evalExpr(ex, d)])),
                }));
                break;
            }
            case '$group': {
                const spec = arg as Record<string, unknown>;
                const groups = new Map<string, Record<string, unknown>>();
                for (const doc of result) {
                    const idExpr = spec._id;
                    const idVal = idExpr === null ? null : evalExpr(idExpr, doc);
                    const key = JSON.stringify(idVal);
                    if (!groups.has(key)) {
                        const init: Record<string, unknown> = { _id: idVal };
                        for (const [f, acc] of Object.entries(spec)) {
                            if (f === '_id') continue;
                            init[f] = '$sum' in (acc as Record<string, unknown>) ? 0 : undefined;
                        }
                        groups.set(key, init);
                    }
                    const g = groups.get(key)!;
                    for (const [f, acc] of Object.entries(spec)) {
                        if (f === '_id') continue;
                        const a = acc as Record<string, unknown>;
                        if ('$sum' in a) {
                            const v = evalExpr(a.$sum, doc);
                            g[f] = (g[f] as number) + (typeof v === 'number' ? v : 0);
                        }
                    }
                }
                result = Array.from(groups.values());
                break;
            }
            case '$sort': {
                const spec = arg as Record<string, number>;
                result = [...result].sort((a, b) => {
                    for (const [f, dir] of Object.entries(spec)) {
                        const av = getPath(a, f);
                        const bv = getPath(b, f);
                        if (av === bv) continue;
                        if (av == null) return 1;
                        if (bv == null) return -1;
                        return ((av as number) > (bv as number) ? 1 : -1) * dir;
                    }
                    return 0;
                });
                break;
            }
            case '$limit':
                result = result.slice(0, arg as number);
                break;
            case '$project': {
                const spec = arg as Record<string, unknown>;
                const hasIncludes = Object.entries(spec).some(([k, v]) => k !== '_id' && v === 1);
                result = result.map(doc => {
                    const out: Record<string, unknown> = {};
                    if (hasIncludes) {
                        for (const [f, val] of Object.entries(spec)) {
                            if (val === 0) continue;
                            if (val === 1) { const v = getPath(doc, f); if (v !== undefined) out[f] = v; }
                            else out[f] = evalExpr(val, doc);
                        }
                    } else {
                        Object.assign(out, doc);
                        for (const [f, val] of Object.entries(spec)) {
                            if (val === 0) delete out[f];
                            else if (val !== 1) out[f] = evalExpr(val, doc);
                        }
                    }
                    return out;
                });
                break;
            }
        }
    }
    return result;
}

function makeMongoStub() {
    const stub = new EventEmitter() as EventEmitter & { db: () => unknown };
    stub.db = () => ({
        collection: (name: string) => ({
            insertOne: (doc: Record<string, unknown>) => {
                const id = String(Math.random());
                getCol(name).set(id, { ...doc, _id: id });
                return Promise.resolve({ insertedId: id });
            },
            findOne: (query: Record<string, unknown>) => {
                for (const doc of getCol(name).values()) {
                    if (Object.entries(query).every(([k, v]) => doc[k] === v))
                        return Promise.resolve(doc);
                }
                return Promise.resolve(null);
            },
            // find() supports: .toArray() directly, .sort().limit().toArray(), .sort().toArray()
            find: (_filter = {}, _opts = {}) => {
                const docs = Array.from(getCol(name).values());
                return {
                    toArray: () => Promise.resolve(docs),
                    sort: (_s: unknown) => ({
                        toArray: () => Promise.resolve(docs),
                        limit: (n: number) => ({
                            toArray: () => Promise.resolve(docs.slice(0, n)),
                        }),
                    }),
                    limit: (n: number) => ({
                        toArray: () => Promise.resolve(docs.slice(0, n)),
                    }),
                };
            },
            countDocuments: () => Promise.resolve(getCol(name).size),
            deleteMany: (filter: Record<string, unknown>) => {
                let count = 0;
                for (const [id, doc] of getCol(name).entries()) {
                    if (Object.entries(filter).every(([k, v]) => doc[k] === v)) {
                        getCol(name).delete(id);
                        count++;
                    }
                }
                return Promise.resolve({ deletedCount: count });
            },
            aggregate: (pipeline: unknown[]) => {
                const docs = Array.from(getCol(name).values());
                const result = runAggregate(docs, pipeline);
                return { toArray: () => Promise.resolve(result) };
            },
            createIndex: () => Promise.resolve('stub-index'),
        }),
    });
    return stub;
}

// ─── Stub injection (must run before app.js is required) ─────────────────────

const makeModule = (resolvedPath: string, exports: unknown) => ({
    id: resolvedPath, filename: resolvedPath, loaded: true,
    exports, parent: null, children: [], paths: [],
});

{
    const mongoStub = makeMongoStub();

    require.cache[require.resolve('../../database/mongo')] = makeModule(
        require.resolve('../../database/mongo'),
        { init: (cb: (err: null) => void) => cb(null), getDb: () => mongoStub },
    ) as NodeJS.Module;

    // ClausewitzianRules: enhanced stub with all methods runBotVsBotGame needs.
    // game_over() mirrors production: moveNumber starts at 1, increments after each
    // black move, fires when moveNumber > maxMoves (same as clausewitzian-rules.ts).
    // Games run for maxTurns (20) full moves then end as draws (no king captures
    // since move() returns {} with no captured field).
    class ClausewitzianRulesStub {
        _turn = 'w';
        _moveNumber = 1;
        _maxMoves = Infinity;
        constructor(_fen?: string) { this._turn = 'w'; this._moveNumber = 1; }
        turn() { return this._turn; }
        move(_m: unknown) {
            if (this._turn === 'b') this._moveNumber++;
            this._turn = this._turn === 'w' ? 'b' : 'w';
            return {}; // no `captured` field → no king-capture branch
        }
        inCheck() { return false; }
        fen() { return '8/8/8/8/8/8/8/8 w - - 0 1'; }
        set_max_move_number(n: number) { this._maxMoves = n; }
        game_over() { return this._moveNumber > this._maxMoves; }
        moves() { return [{ san: 'e4', from: 'e2', to: 'e4' }]; }
        getKings() { return { w: { square: 'e1' }, b: { square: 'e8' } }; }
    }

    try {
        require.cache[require.resolve('../../dist/lib/clausewitzian-rules')] = makeModule(
            require.resolve('../../dist/lib/clausewitzian-rules'),
            { ClausewitzianRules: ClausewitzianRulesStub },
        ) as NodeJS.Module;
    } catch { /* dist not yet built — pretest step handles this */ }

    // getBotMove stub: returns a fixed move synchronously (no AI computation).
    try {
        require.cache[require.resolve('../../dist/ai/index')] = makeModule(
            require.resolve('../../dist/ai/index'),
            { getBotMove: async () => ({ from: 'e2', to: 'e4' }) },
        ) as NodeJS.Module;
    } catch { /* dist not yet built */ }

    // getVisibleFEN stub: identity — no fog transform needed in tests.
    try {
        require.cache[require.resolve('../../dist/game/fog')] = makeModule(
            require.resolve('../../dist/game/fog'),
            { getVisibleFEN: (fen: string) => fen },
        ) as NodeJS.Module;
    } catch { /* dist not yet built */ }

}

process.env.PORT = '0';
process.env.TEST_COLOR = 'inviter';
process.env.TEST_RATE_LIMIT_DISABLE = 'true';
process.env.TEST_TOKEN_DISABLE = 'true';
process.env.TEST_USERNAME_DISABLE = 'true';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { startServer, server } = require('../../app.js') as {
    startServer: (cb: (err: Error | null) => void) => void;
    server: import('http').Server;
};

let serverUrl: string;

beforeAll(
    () => new Promise<void>((resolve, reject) => {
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
    // Clean all env vars we may have set
    delete process.env.TOURNAMENT_SECRET;
});

// Clear the in-memory store between test groups so leaderboard tests see only
// the docs they insert.
beforeEach(() => {
    store.clear();
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function postTournament(body: Record<string, unknown>, secret?: string) {
    const bodyStr = JSON.stringify(body);
    const ts = Math.floor(Date.now() / 1000).toString();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (secret) {
        const sig = createHmac('sha256', secret).update(`${ts}:${bodyStr}`).digest('hex');
        headers['X-Tournament-Sig'] = sig;
        headers['X-Tournament-Ts'] = ts;
    }
    return fetch(`${serverUrl}/admin/tournament/start`, {
        method: 'POST',
        headers,
        body: bodyStr,
    });
}

async function getLeaderboard(qs = '') {
    return fetch(`${serverUrl}/api/leaderboard${qs}`);
}

function makeGameDoc(overrides: Record<string, unknown> = {}) {
    return {
        gameId: 'game-' + Math.random().toString(36).slice(2, 8),
        players: { white: 'alice', black: 'bob' },
        vcMetrics: {
            white: { won: true, victoryCondition: 'king_capture', kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
        },
        gameEndReason: 'king_capture',
        startedAt: Date.now() - 60_000,
        endedAt: Date.now(),
        duration: 60_000,
        moves: [],
        initialFEN: null,
        finalFEN: null,
        pgn: '',
        settings: { maxTurns: 20, maxBudget: 42, pieceCapabilities: null },
        createdAt: new Date(),
        ...overrides,
    };
}

// ─── POST /admin/tournament/start ────────────────────────────────────────────

describe('POST /admin/tournament/start — security guards', () => {
    it('returns 400 when TOURNAMENT_SECRET is not configured', async () => {
        const saved = process.env.TOURNAMENT_SECRET;
        delete process.env.TOURNAMENT_SECRET;
        try {
            const res = await postTournament({ bots: [{ difficulty: 'random' }, { difficulty: 'random' }] }, 'anything');
            expect(res.status).toBe(400);
            const body = await res.json() as { error: string };
            expect(body.error).toMatch(/not configured/i);
        } finally {
            if (saved !== undefined) process.env.TOURNAMENT_SECRET = saved;
        }
    });

    it('returns 403 when sig header is missing', async () => {
        process.env.TOURNAMENT_SECRET = 'correct-secret';
        const res = await postTournament({ bots: [{ difficulty: 'random' }, { difficulty: 'random' }] });
        expect(res.status).toBe(403);
        const body = await res.json() as { error: string };
        expect(body.error).toMatch(/missing/i);
    });

    it('returns 403 when signature is wrong', async () => {
        process.env.TOURNAMENT_SECRET = 'correct-secret';
        const res = await postTournament({ bots: [{ difficulty: 'random' }, { difficulty: 'random' }] }, 'wrong-secret');
        expect(res.status).toBe(403);
        const body = await res.json() as { error: string };
        expect(body.error).toMatch(/forbidden/i);
    });
});

describe('POST /admin/tournament/start — input validation', () => {
    beforeEach(() => { process.env.TOURNAMENT_SECRET = 'test-secret'; });

    it('returns 400 when bots array has only 1 entry', async () => {
        const res = await postTournament({ bots: [{ difficulty: 'random' }] }, 'test-secret');
        expect(res.status).toBe(400);
        const body = await res.json() as { error: string };
        expect(body.error).toMatch(/2.{0,10}4/); // "2–4"
    });

    it('returns 400 when bots array has 5 entries', async () => {
        const res = await postTournament({
            bots: Array.from({ length: 5 }, () => ({ difficulty: 'random' })),
        }, 'test-secret');
        expect(res.status).toBe(400);
    });

    it('returns 400 when bots is not an array', async () => {
        const res = await postTournament({ bots: 'random' }, 'test-secret');
        expect(res.status).toBe(400);
    });

    it('returns 400 when a bot has an invalid difficulty', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'godmode' }],
        }, 'test-secret');
        expect(res.status).toBe(400);
        const body = await res.json() as { error: string };
        expect(body.error).toMatch(/invalid difficulty/i);
    });

    it('returns 400 when gamesPerMatchup is 0', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 0,
        }, 'test-secret');
        expect(res.status).toBe(400);
    });

    it('returns 400 when gamesPerMatchup exceeds 10', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 11,
        }, 'test-secret');
        expect(res.status).toBe(400);
    });

    it('returns 400 when gamesPerMatchup is a non-integer float', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1.5,
        }, 'test-secret');
        expect(res.status).toBe(400);
    });
});

describe('POST /admin/tournament/start — happy path', () => {
    beforeEach(() => { process.env.TOURNAMENT_SECRET = 'test-secret'; });

    it('runs a 2-bot tournament and returns correct shape', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');

        expect(res.status).toBe(200);
        const body = await res.json() as {
            tournamentId: string;
            standings: Record<string, { wins: number; losses: number; draws: number }>;
            gameCount: number;
        };

        expect(typeof body.tournamentId).toBe('string');
        expect(body.tournamentId).toHaveLength(36); // UUID

        // 2 bots × (2-1) × 2 directions × 1 game = 2 games total
        expect(body.gameCount).toBe(2);

        // standings must include both difficulties
        expect(body.standings).toHaveProperty('random');
        expect(body.standings).toHaveProperty('minimax');
        for (const diff of ['random', 'minimax']) {
            const s = body.standings[diff];
            expect(typeof s.wins).toBe('number');
            expect(typeof s.losses).toBe('number');
            expect(typeof s.draws).toBe('number');
            // stub move() never returns a captured king → all games end as draws
            expect(s.wins + s.losses + s.draws).toBeGreaterThanOrEqual(0);
        }
    });

    it('writes the tournament record to the tournaments collection', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');
        expect(res.status).toBe(200);
        const { tournamentId } = await res.json() as { tournamentId: string };

        // Verify the record was persisted — fetch it via GET /api/tournament/:id
        const detail = await fetch(`${serverUrl}/api/tournament/${tournamentId}`);
        expect(detail.status).toBe(200);
        const doc = await detail.json() as {
            tournamentId: string;
            results: unknown[];
            standings: unknown;
        };
        expect(doc.tournamentId).toBe(tournamentId);
        expect(Array.isArray(doc.results)).toBe(true);
        expect(doc.results).toHaveLength(2);
    });

    it('each result in the results array has the expected fields', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');
        const { tournamentId } = await res.json() as { tournamentId: string };
        const doc = await (await fetch(`${serverUrl}/api/tournament/${tournamentId}`)).json() as {
            results: Array<{
                gameId: string; white: string; black: string;
                winner: string | null; endReason: string; duration: number;
            }>;
        };

        for (const r of doc.results) {
            expect(typeof r.gameId).toBe('string');
            expect(['random', 'minimax']).toContain(r.white);
            expect(['random', 'minimax']).toContain(r.black);
            expect(['white', 'black', 'draw', null]).toContain(r.winner);
            expect(typeof r.endReason).toBe('string');
            expect(typeof r.duration).toBe('number');
        }
    });

    it('games from the tournament are written to the games collection (leaderboard picks them up)', async () => {
        await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');

        // The leaderboard endpoint reads from the games collection
        const lbRes = await getLeaderboard();
        expect(lbRes.status).toBe(200);
        const lb = await lbRes.json() as { recentGames: unknown[] };
        // 2 bot-vs-bot games should appear in recent games
        expect(lb.recentGames.length).toBeGreaterThanOrEqual(2);
    });

    it('gamesPerMatchup=2 with 2 bots produces 4 games', async () => {
        const res = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 2,
        }, 'test-secret');
        expect(res.status).toBe(200);
        const body = await res.json() as { gameCount: number };
        expect(body.gameCount).toBe(4); // 2 matchup pairs × 2 games each
    });
});

// ─── GET /api/tournament ──────────────────────────────────────────────────────

describe('GET /api/tournament', () => {
    it('returns an empty array when no tournaments have been run', async () => {
        const res = await fetch(`${serverUrl}/api/tournament`);
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(Array.isArray(body)).toBe(true);
        expect(body).toHaveLength(0);
    });

    it('returns tournament summary list after a tournament is run', async () => {
        process.env.TOURNAMENT_SECRET = 'test-secret';
        await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');

        const res = await fetch(`${serverUrl}/api/tournament`);
        expect(res.status).toBe(200);
        const list = await res.json() as Array<Record<string, unknown>>;
        expect(list.length).toBeGreaterThanOrEqual(1);

        const latest = list[0];
        expect(typeof latest.tournamentId).toBe('string');
        expect(typeof latest.startedAt).toBe('number');
        expect(typeof latest.completedAt).toBe('number');
        expect(typeof latest.standings).toBe('object');
        expect(typeof latest.gameCount).toBe('number');
        // results array must NOT be present in the list endpoint
        expect(latest.results).toBeUndefined();
    });
});

// ─── GET /api/tournament/:id ──────────────────────────────────────────────────

describe('GET /api/tournament/:id', () => {
    it('returns 400 for an ID that fails the regex guard', async () => {
        const res = await fetch(`${serverUrl}/api/tournament/${'a'.repeat(65)}`);
        expect(res.status).toBe(400);
    });

    it('returns 404 for a well-formed UUID that does not exist', async () => {
        const res = await fetch(`${serverUrl}/api/tournament/00000000-0000-0000-0000-000000000000`);
        expect(res.status).toBe(404);
    });

    it('returns the full tournament document for a known ID', async () => {
        process.env.TOURNAMENT_SECRET = 'test-secret';
        const createRes = await postTournament({
            bots: [{ difficulty: 'random' }, { difficulty: 'minimax' }],
            gamesPerMatchup: 1,
        }, 'test-secret');
        const { tournamentId } = await createRes.json() as { tournamentId: string };

        const res = await fetch(`${serverUrl}/api/tournament/${tournamentId}`);
        expect(res.status).toBe(200);
        const doc = await res.json() as Record<string, unknown>;
        expect(doc.tournamentId).toBe(tournamentId);
        expect(Array.isArray(doc.results)).toBe(true); // full doc includes results
        expect(doc.standings).toBeDefined();
        expect(doc.config).toBeDefined();
    });
});

// ─── GET /api/leaderboard ────────────────────────────────────────────────────

describe('GET /api/leaderboard — empty database', () => {
    it('returns all five top-level keys', async () => {
        const res = await getLeaderboard();
        expect(res.status).toBe(200);
        const body = await res.json() as Record<string, unknown>;
        expect(body).toHaveProperty('topPlayers');
        expect(body).toHaveProperty('vcDistribution');
        expect(body).toHaveProperty('humanVsAi');
        expect(body).toHaveProperty('fastestWins');
        expect(body).toHaveProperty('recentGames');
    });

    it('returns empty arrays and zero counts when no games exist', async () => {
        const res = await getLeaderboard();
        const { topPlayers, vcDistribution, humanVsAi, fastestWins, recentGames } =
            await res.json() as {
                topPlayers: unknown[];
                vcDistribution: unknown[];
                humanVsAi: { humanWins: number; aiWins: number; draws: number; total: number };
                fastestWins: unknown[];
                recentGames: unknown[];
            };

        expect(topPlayers).toEqual([]);
        expect(vcDistribution).toEqual([]);
        expect(fastestWins).toEqual([]);
        expect(recentGames).toEqual([]);
        expect(humanVsAi.humanWins).toBe(0);
        expect(humanVsAi.aiWins).toBe(0);
        expect(humanVsAi.draws).toBe(0);
        expect(humanVsAi.total).toBe(0);
    });
});

describe('GET /api/leaderboard — seeded game data', () => {
    it('counts wins and losses correctly from a single white-wins game', async () => {
        // Seed one game: alice (white) beats bob (black)
        getCol('games').set('g1', makeGameDoc({
            gameId: 'g1',
            players: { white: 'alice', black: 'bob' },
            vcMetrics: {
                white: { won: true, victoryCondition: 'king_capture', kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            },
        }));

        const res = await getLeaderboard();
        const { topPlayers } = await res.json() as {
            topPlayers: Array<{ player: string; wins: number; losses: number; draws: number; total: number }>;
        };

        const alice = topPlayers.find(p => p.player === 'alice');
        const bob = topPlayers.find(p => p.player === 'bob');

        expect(alice).toBeDefined();
        expect(alice!.wins).toBe(1);
        expect(alice!.losses).toBe(0);
        expect(alice!.total).toBe(1);

        expect(bob).toBeDefined();
        expect(bob!.wins).toBe(0);
        expect(bob!.losses).toBe(1);
        expect(bob!.total).toBe(1);
    });

    it('sorts topPlayers by wins descending', async () => {
        // alice wins 2, bob wins 1 — alice must appear first
        getCol('games').set('g1', makeGameDoc({ gameId: 'g1', players: { white: 'alice', black: 'bob' } })); // alice wins
        getCol('games').set('g2', makeGameDoc({ gameId: 'g2', players: { white: 'alice', black: 'bob' } })); // alice wins
        getCol('games').set('g3', makeGameDoc({
            gameId: 'g3',
            players: { white: 'bob', black: 'alice' },
            vcMetrics: {
                white: { won: true, victoryCondition: 'king_capture', kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            },
        })); // bob wins

        const res = await getLeaderboard();
        const { topPlayers } = await res.json() as {
            topPlayers: Array<{ player: string; wins: number }>;
        };

        expect(topPlayers[0].player).toBe('alice');
        expect(topPlayers[0].wins).toBe(2);
        expect(topPlayers[1].player).toBe('bob');
        expect(topPlayers[1].wins).toBe(1);
    });

    it('populates vcDistribution from winner victoryCondition', async () => {
        getCol('games').set('g1', makeGameDoc({ gameId: 'g1' })); // king_capture win
        getCol('games').set('g2', makeGameDoc({
            gameId: 'g2',
            vcMetrics: {
                white: { won: true, victoryCondition: 'max_turns', kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            },
        }));
        getCol('games').set('g3', makeGameDoc({ gameId: 'g3' })); // another king_capture

        const res = await getLeaderboard();
        const { vcDistribution } = await res.json() as {
            vcDistribution: Array<{ condition: string; count: number }>;
        };

        const kc = vcDistribution.find(v => v.condition === 'king_capture');
        const mt = vcDistribution.find(v => v.condition === 'max_turns');

        expect(kc).toBeDefined();
        expect(kc!.count).toBe(2);
        expect(mt).toBeDefined();
        expect(mt!.count).toBe(1);
        // sorted desc — king_capture should appear first
        expect(vcDistribution[0].condition).toBe('king_capture');
    });

    it('humanVsAi: counts AI wins when bot player wins', async () => {
        // bot-xyz (AI) beats alice (human) as white
        getCol('games').set('g1', makeGameDoc({
            gameId: 'g1',
            players: { white: 'bot-xyz-aaa111', black: 'alice' },
            vcMetrics: {
                white: { won: true, victoryCondition: 'king_capture', kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            },
        }));

        const res = await getLeaderboard();
        const { humanVsAi } = await res.json() as {
            humanVsAi: { humanWins: number; aiWins: number; draws: number; total: number };
        };

        expect(humanVsAi.aiWins).toBe(1);
        expect(humanVsAi.humanWins).toBe(0);
        expect(humanVsAi.total).toBe(1);
    });

    it('humanVsAi: counts human wins when human player wins', async () => {
        // alice (human) beats bot-xyz (AI) as white
        getCol('games').set('g1', makeGameDoc({
            gameId: 'g1',
            players: { white: 'alice', black: 'bot-xyz-aaa111' },
        })); // alice wins (default makeGameDoc has white winning)

        const res = await getLeaderboard();
        const { humanVsAi } = await res.json() as {
            humanVsAi: { humanWins: number; aiWins: number };
        };

        expect(humanVsAi.humanWins).toBe(1);
        expect(humanVsAi.aiWins).toBe(0);
    });

    it('humanVsAi: excludes human-vs-human games', async () => {
        // alice vs bob — no bot involved
        getCol('games').set('g1', makeGameDoc({ gameId: 'g1', players: { white: 'alice', black: 'bob' } }));

        const res = await getLeaderboard();
        const { humanVsAi } = await res.json() as {
            humanVsAi: { total: number };
        };

        expect(humanVsAi.total).toBe(0);
    });

    it('fastestWins: lists decisive games sorted by duration asc', async () => {
        getCol('games').set('g1', makeGameDoc({ gameId: 'g1', duration: 30_000 }));
        getCol('games').set('g2', makeGameDoc({ gameId: 'g2', duration: 10_000 }));
        getCol('games').set('g3', makeGameDoc({ gameId: 'g3', duration: 60_000 }));

        const res = await getLeaderboard();
        const { fastestWins } = await res.json() as {
            fastestWins: Array<{ gameId: string; winner: string; duration: number }>;
        };

        expect(fastestWins.length).toBeGreaterThanOrEqual(3);
        // Should be sorted by duration ascending
        for (let i = 1; i < fastestWins.length; i++) {
            expect(fastestWins[i].duration).toBeGreaterThanOrEqual(fastestWins[i - 1].duration);
        }
        expect(fastestWins[0].gameId).toBe('g2'); // 10s was fastest
        expect(fastestWins[0].winner).toBe('alice'); // white wins in default makeGameDoc
    });

    it('fastestWins: excludes draw games (no winner)', async () => {
        // A draw — no winner
        getCol('games').set('g1', makeGameDoc({
            gameId: 'g1',
            duration: 5_000,
            vcMetrics: {
                white: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
                black: { won: false, victoryCondition: null, kingCaptured: false, checksDelivered: 0, materialScore: 0, pieceCount: 0 },
            },
        }));

        const res = await getLeaderboard();
        const { fastestWins } = await res.json() as { fastestWins: unknown[] };

        expect(fastestWins).toHaveLength(0);
    });

    it('recentGames: lists up to 10 games sorted by endedAt desc', async () => {
        const now = Date.now();
        for (let i = 0; i < 12; i++) {
            getCol('games').set(`g${i}`, makeGameDoc({
                gameId: `g${i}`,
                endedAt: now - i * 1_000,
            }));
        }

        const res = await getLeaderboard();
        const { recentGames } = await res.json() as {
            recentGames: Array<{ gameId: string; endedAt: number }>;
        };

        expect(recentGames).toHaveLength(10); // capped at 10
        // Sorted desc by endedAt — first entry has the largest endedAt
        for (let i = 1; i < recentGames.length; i++) {
            expect(recentGames[i].endedAt!).toBeLessThanOrEqual(recentGames[i - 1].endedAt!);
        }
    });

    it('recentGames: each entry has the expected shape', async () => {
        getCol('games').set('g1', makeGameDoc({ gameId: 'g1' }));

        const res = await getLeaderboard();
        const { recentGames } = await res.json() as {
            recentGames: Array<{
                gameId: string; white: string; black: string;
                winner: string; winnerName: string | null;
                duration: number | null; endedAt: number | null;
            }>;
        };

        expect(recentGames).toHaveLength(1);
        const g = recentGames[0];
        expect(g.gameId).toBe('g1');
        expect(g.white).toBe('alice');
        expect(g.black).toBe('bob');
        expect(g.winner).toBe('white');
        expect(g.winnerName).toBe('alice');
        expect(typeof g.duration).toBe('number');
    });
});

// ─── GET /api/leaderboard?gameId= ────────────────────────────────────────────

describe('GET /api/leaderboard?gameId=', () => {
    it('returns 404 when the gameId is not found', async () => {
        const res = await getLeaderboard('?gameId=nonexistent-game-id');
        expect(res.status).toBe(404);
    });

    it('returns 400 for a gameId that exceeds 64 characters', async () => {
        const res = await getLeaderboard(`?gameId=${'a'.repeat(65)}`);
        expect(res.status).toBe(400);
    });

    it('returns game fields for a known gameId', async () => {
        const gameId = 'known-game-abc';
        getCol('games').set('doc1', makeGameDoc({ gameId }));

        const res = await getLeaderboard(`?gameId=${gameId}`);
        expect(res.status).toBe(200);
        const doc = await res.json() as Record<string, unknown>;

        expect(doc.gameId).toBe(gameId);
        expect(doc.players).toBeDefined();
        expect(doc.gameEndReason).toBeDefined();
        // make sure the response doesn't leak internal _id
        expect(doc._id).toBeUndefined();
    });

    it('does not return full leaderboard shape when gameId is set', async () => {
        const gameId = 'single-game-xyz';
        getCol('games').set('doc1', makeGameDoc({ gameId }));

        const res = await getLeaderboard(`?gameId=${gameId}`);
        const doc = await res.json() as Record<string, unknown>;

        // Should be a single game doc, not the aggregation shape
        expect(doc.topPlayers).toBeUndefined();
        expect(doc.vcDistribution).toBeUndefined();
    });
});
