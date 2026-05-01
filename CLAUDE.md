# Clausewitzian Chess — CLAUDE.md

## Project
Fog-of-war and friction chess variant (multiplayer, real-time). Original MIT/DARPA research prototype (BSD-3-Clause). Used in MIT's LL EduCATE curriculum to teach systems-of-systems reasoning. Personal fork undergoing a full rewrite: new frontend, new game logic module, modernized backend. Game rules are solid — the implementation is what's changing.

**GitHub:** jakurucar/Clausewitzian_Chess (private)
**Stack:** Node 24 / Express 5 / Socket.io 4.x / MongoDB 6.x (raw driver) / React 19 + Vite + react-chessboard

## Goals
1. **Frontend replacement** — redo `public/` entirely with React 19 + Vite + react-chessboard + Zustand. Stack locked 2026-05-01.
2. **Game logic rewrite (Option C)** — replace the chess.js fork with a clean, TypeScript-first `ClausewitzianRules` module layered on top of upstream chess.js 1.x. Fog, friction, and variant logic become first-class readable modules. Decided 2026-05-01.
3. **Backend modernization** — Express 5, Socket.io 4.x, MongoDB driver 6.x. DB credentials moved to `.env` (done). Root route fixed (done).
4. **Socket.io event contracts stay stable** — event names and payloads are the stable interface throughout. The Socket.io library version changes; the application-level API does not.

## Architecture

### Server (`app.js`)
- Express serves static files from `public/` and `dashboard/`
- All gameplay communication is Socket.io — no REST API
- In-memory state: `lobbyUsers`, `users`, `activeGames` (lost on server restart — known limitation; persistence is **out of scope** until explicitly added to goals)
- MongoDB persists events/moves for replay/analytics but does not recover full game state

### Routes
- `GET /` — serves `public/index.html` (root route fixed in onboarding session)
- `GET /dashboard/` — serves `dashboard/dashboard.html`, an admin/monitoring view; separate from the main game frontend, not in scope for the frontend replacement

### Socket.io Event Map
**Server-side handlers** (what `app.js` listens for via `socket.on(...)`):
`error`, `disconnecting`, `disconnect`, `login`, `lobby`, `invite`, `sendinvite`, `inviteaccepted`, `invitedenied`, `inviterescinded`, `readyup`, `resign`, `tolobby`, `gameover`, `move`, `configupdate`, `adminupdate`, `comparescores`, `sendscores`, `kingcapture`

**Server emissions** (what `app.js` sends to clients via `socket.broadcast.emit(...)` or `io.emit(...)`):
`leavelobby`, `opponentdropped`, `logout`

Note: `configupdate` and `adminupdate` appear to be admin/config surface events — likely tied to the dashboard, not the main game frontend. Verify before implementing in the new frontend.

### Frontend (current — to be replaced)
- `public/index.html` — single HTML file, multiple pages via CSS show/hide
- `public/default.js` — 2,486 lines, all client logic, communicates with server exclusively via Socket.io
- `public/default.css` — 237 lines
- `public/lib/` — vendored jQuery 1.11.1, jQuery UI, WinJS 4.0, chessboard.js, chess.js fork, socket.io client 1.2.0

### chess.js Fork (to be replaced)
- `public/lib/chess.js` — 1,811-line UMD blob, based on chess.js 0.x, with undocumented Clausewitzian modifications
- Custom APIs: `game_over(trigger)`, `set_max_move_number()`, `get_move_number()`, `move("pass")`
- Legal move filter disabled (pseudo-legal moves only — check/checkmate not enforced)
- **This file is being replaced** by a `ClausewitzianRules` module on top of upstream chess.js 1.x. Do not extend or modify the fork — any new game logic goes in the new module.
- See `docs/rebuild-analysis.md` for full rationale and `docs/stack-decision.md` for the proposed module structure.

### Database (`database/mongo.js`)
- MongoDB raw driver, no ODM
- Collections: `moves`, `login`, `disconnect`, `gameover`, `errors`, `initiatinggame`
- Credentials moved to `.env` (done — see `.env.example`)
- Setup instructions in `database/README.md`

## Known Issues / Tech Debt
- Express 4.10.2, Socket.io 1.3.5 (server) / 1.2.0 (client) — upgrading as part of backend modernization
- No tests anywhere — writing tests against the chess.js fork is a required prerequisite before the game logic rewrite begins
- In-memory game state lost on server restart (out of scope unless explicitly added to goals)

## Local Dev Setup
```bash
# Requires Node 20+, MongoDB running locally
npm install
node app.js
# → http://localhost:3000
```
MongoDB user setup: see `database/README.md`.

## Decisions (all closed 2026-05-01)
- **TypeScript on backend:** No. `app.js` stays CommonJS JavaScript. Game logic modules are TypeScript; boundary is JSDoc imports or a lightweight `src/types/` package.
- **Primary audience:** Top high school / freshman–junior college. Clear TypeScript types are fine; avoid generics and injection patterns that need advanced background to read.
- **Scenario 3 extensibility:** Extend by forking. Clean seams, no plugin interface.
- **Mongoose ODM:** Raw driver stays.

## Coding Conventions
- Backend: CommonJS (`require`, not `import`); frontend: ESM/Vite. This split is intentional.
- Game logic module (`src/lib/clausewitzian-rules.ts` and `src/game/`): TypeScript
- ESLint + Prettier configured — run `npm run lint` and `npm run format`
- No explanatory comments; only comment non-obvious WHY (hidden constraints, subtle invariants)
- Git: Conventional Commits, human-sounding (see global CLAUDE.md)

## License
BSD-3-Clause (MIT/DARPA, 2019). See `README.md` for full text.
