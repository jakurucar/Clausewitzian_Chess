# Clausewitzian Chess — CLAUDE.md

## What This Is

A fog-and-friction chess variant — multiplayer, real-time. Originally an MIT/DARPA research prototype (BSD-3-Clause, 2019), used in MIT LL's EduCATE curriculum to teach systems-of-systems reasoning. This is JK's personal fork, rewritten end to end.

**GitHub:** jakurucar/Clausewitzian_Chess (private)
**Stack:** Node 24 · Express 5 · Socket.io 4.x · MongoDB 6.x (raw driver) · React 19 + Vite + Zustand + react-chessboard

## The Four Themes

These are load-bearing concepts, not UI labels. Keep the terms consistent across code, docs, and copy; never drop one or rename one without discussing it.

1. **Fog** — incomplete board information. The term is `fog`, never "fog of war".
2. **Friction** — one random piece class refuses to move each turn.
3. **Victory conditions** — secret, randomly drawn per player, non-zero-sum. Spell it out in user-facing copy; never "fates", never "VC".
4. **Force composition** — budget-based piece placement before play. Also `point budget`, `points used`, `point value`. This one went missing from copy repeatedly — don't let it.

**Voice: social and warm. No military framing, ever.** No callsigns, field reports, doctrine language, operational tone, or headquarters metaphors — and don't offer them as options. JK is deliberately moving the project away from its DARPA-prototype aesthetic. The "Fog · Friction · Fates" trinity was dropped as too reductionist; don't resurrect it or propose a replacement. Approved copy for all nine pages: `docs/copy-handoff.md`.

## Architecture

**Server (`app.js`)** — CommonJS. Express serves static files from `dist/` (the Vite build). All gameplay is Socket.io; there is no REST API. In-memory state (`lobbyUsers`, `users`, `activeGames`) is lost on restart — a known limitation, out of scope. MongoDB persists events and moves for replay and analytics (`games`, `tournaments`, `errors`), credentials in `.env`.

`activeGames[gameId].rules` holds a `ClausewitzianRules` instance per game — server-side authoritative board state, decided 2026-05-31.

**Socket.io event names and payloads are the stable interface.** The library version can change; the application-level API does not.

**Frontend (`src/`)** — React 19 + Vite + Zustand, JSX pages with TypeScript game logic. `dist/lib/clausewitzian-rules.js` is required by `app.js` at runtime, so the client build is a server dependency.

Other load-bearing details: `"pretest": "tsc"` compiles TypeScript before Vitest; `vitest.config.ts` merges in `@vitejs/plugin-react` for JSX in component tests; `jsdom` is needed for DOM-dependent tests; bot games run through `botGames` + `scheduleBotMove`, with tournament bots via `runBotVsBotGame()`; the Fairy-Stockfish binary lives at `tools/fairy-stockfish.exe`.

## Conventions

- Backend is CommonJS (`require`), frontend is ESM/Vite. The split is intentional.
- Game logic (`src/lib/clausewitzian-rules.ts`, `src/game/`) is TypeScript. `app.js` stays JavaScript — decided 2026-05-01; the boundary is JSDoc imports or a light `src/types/` package.
- **Audience is top high-school through junior-year college.** Clear types are good; skip generics and injection patterns that need advanced background to read.
- `npm run lint` and `npm run format` (ESLint + Prettier).
- No explanatory comments. Comment only non-obvious _why_ — hidden constraints, subtle invariants.

## Running Tests

**E2E needs `npm run build:e2e`, not `build:client`.** The e2e build sets `VITE_TEST_MODE=true`, which exposes `window.__gameStore`, `window.__socket`, and `window.__onPieceDrop`. A `build:client` build strips those hooks and the king-capture, game-mechanics, and pgn-replay tests fail _silently_. The build takes about two seconds.

MongoDB runs in Docker as container `mongo7` on port 27017. Check before starting — JK usually leaves it up:

```bash
docker ps --filter name=mongo7 --format "{{.Status}}"   # only start if empty
docker start mongo7
```

The e2e server needs: `NODE_ENV=test TEST_RATE_LIMIT_DISABLE=true TEST_COLOR=inviter VITE_TEST_VC=0 node app.js`

## Current State

**1476/1476 unit tests passing. All planned feature work is complete**, including the accessibility pass added 2026-06-05 (colorblind-safe palette for deuteranopia/protanopia, OpenDyslexic font via `@fontsource`).

Deploy plan — sessions 1–4 done (leaderboard pagination, tech debt sweep, quality pass, and the 26-bug hunt), plus the `app.js` monolith extraction completed 2026-06-02.

| #    | Session                                        | Status                                                                                               |
| ---- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 5    | Security hardening                             | Not started — HMAC and the `TEST_*` guard landed as hotfixes, but the full checklist hasn't been run |
| 6    | JK testing                                     | **In progress**                                                                                      |
| 7    | Bug fixes from JK testing                      | Not started                                                                                          |
| 8    | Infrastructure decision                        | Not started                                                                                          |
| 9–11 | Pre-deploy prep, infra setup, verify + go live | Not started                                                                                          |

Closed decisions: server-side victory-condition assignment is an accepted documented limitation (classroom use, not adversarial); mobile responsiveness and the custom bot tournament are out of scope for this deploy; Sentry is deferred to session 8; recommended hosting is Render ($7/mo) + Atlas M0 (free).

Detailed state, the tech-debt register, the session-4 bug hunt, and the session-14 security audit are in this project's memory store.

## Notes

- `.claude/worktrees/` holds 28 locked agent worktrees from earlier subagent runs (~1.4 GB). **27 of them contain uncommitted work** — new test files, `src/lib/pgn.ts`, `ReplayViewer.jsx`, `lastGameStore.js`, and others. Don't remove them without triaging what's inside first.
- License: BSD-3-Clause (MIT/DARPA, 2019). Full text in `README.md`.
