# Clausewitzian Chess — CLAUDE.md

## Project
Fog-of-war and friction chess variant (multiplayer, real-time). Original MIT/DARPA research prototype (BSD-3-Clause). Personal fork being modernized: frontend replacement + backend hardening. Game design is solid — don't touch the rules logic.

**GitHub:** jakurucar/Clausewitzian_Chess (private)
**Stack:** Node 20 / Express / Socket.io / MongoDB / frontend TBD

## Goals
1. **Frontend replacement** — redo `public/` entirely. Stack decision deferred (React / Vue / vanilla — ask JK first session).
2. **Backend hardening** — refactor DB credentials to `.env`, upgrade dependencies (Express 5, Socket.io 4, MongoDB driver 6 or Mongoose), fix broken root route.
3. Game logic and Socket.io event contracts stay stable throughout.

## Architecture

### Server (`app.js`, 499 lines)
- Express serves static files from `public/` and `dashboard/`
- All gameplay communication is Socket.io — no REST API
- In-memory state: `lobbyUsers`, `users`, `activeGames` (lost on server restart — known limitation; persistence is **out of scope** until explicitly added to goals)
- MongoDB persists events/moves for replay/analytics but does not recover full game state

### Routes
- `GET /` — serves `public/default.html` (**broken** — actual file is `public/index.html`; quick fix, do early)
- `GET /dashboard/` — serves `dashboard/dashboard.html`, an admin/monitoring view showing active connections and game state; separate from the main game frontend and likely **not** in scope for the frontend replacement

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
- `public/lib/` — vendored jQuery 1.11.1, jQuery UI, WinJS 4.0, chessboard.js, chess.js, **socket.io client 1.2.0** (note: server runs 1.3.5 — already mismatched; upgrading Socket.io during the frontend replacement must upgrade both sides simultaneously or the protocol breaks)

### Database (`database/mongo.js`)
- MongoDB raw driver, no ODM
- Collections: `moves`, `login`, `disconnect`, `gameover`, `errors`, `initiatinggame`
- **Known issue:** credentials hardcoded — refactor to `.env` vars is first-session work; see `.env.example` for required variable names
- Setup instructions in `database/README.md` (written 2019, verify commands still apply to current MongoDB)

## Known Issues / Tech Debt
- `GET /` serves `public/default.html` but actual file is `public/index.html` — **broken on fresh clone**
- DB credentials hardcoded in `database/mongo.js`; `.env.example` documents the vars to extract
- Express 4.10.2, Socket.io 1.3.5 (server) / 1.2.0 (client) — ancient, mismatched
- No tests anywhere
- In-memory game state lost on server restart (out of scope to fix unless added to goals)

## Local Dev Setup
```bash
# Requires Node 20+, MongoDB running locally
npm install
node app.js
# → http://localhost:3000
```
MongoDB user setup: see `database/README.md`.

## Open Decisions
- [ ] Frontend stack: React / Vue / vanilla? Ask JK — do not pick without sign-off
- [ ] Add Mongoose ODM or stay with raw MongoDB driver?
- [ ] Fix root route (`GET /` → `public/default.html` should serve `public/index.html`) — quick win, do first
- [ ] Socket.io upgrade: must upgrade server (1.3.5) and client together — coordinate with frontend work

## Coding Conventions
- Backend stays CommonJS (`require`, not `import`) unless a full server rewrite is in scope; if the new frontend uses ESM/Vite, that's intentional split-module, not a bug
- ESLint + Prettier configured — run `npm run lint` and `npm run format`
- No TypeScript yet — add if/when frontend stack is chosen
- No explanatory comments; only comment non-obvious WHY (hidden constraints, subtle invariants)
- Git: Conventional Commits, human-sounding (see global CLAUDE.md)

## License
BSD-3-Clause (MIT/DARPA, 2019). See `README.md` for full text.
